"""Builds assets/models/robot.glb from the CAD files of the ball-following robot.

    python tools/build_robot_model.py <path to obstacle-avoidance-target-following> <out.glb>

Needs: ezdxf numpy trimesh shapely mapbox_earcut zstandard fast-simplification

Sources, all from that repo's cad/ folder:
  laser_cut/*.dxf     the two chassis plates and the lidar plate, extruded
  3d_print/*.stl      steering knuckles, links, tie rod and motor clamps
  full_robot.f3z      wheel (tyre and rim) and steering servo, read from the display meshes
                      that Fusion 360 stores in the archive

Output frame: x forward, y up, z to the robot's right, 1 unit = 10 cm,
origin on the ground under the centre of the rear axle.

Then shrink it:  npx @gltf-transform/cli meshopt robot.glb assets/models/robot.glb
"""
import io
import math
import struct
import sys
import zipfile

import ezdxf
import numpy as np
import trimesh
import zstandard
from shapely.geometry import Point, Polygon

REAR_AXLE_Y = -6.95      # cm, in the assembly's frame (x right, y forward, z up)
GROUND_Z = -0.07


# ---------------- Fusion archive ----------------
def zip_entry(blob, info):
    """Fusion compresses with zstandard (method 93), which zipfile cannot read."""
    n, e = struct.unpack('<HH', blob[info.header_offset + 26:info.header_offset + 30])
    start = info.header_offset + 30 + n + e
    data = blob[start:start + info.compress_size]
    return zstandard.ZstdDecompressor().decompressobj().decompress(data) if info.compress_type == 93 else data


def f3d_meshes(blob):
    """Display meshes of a component: a list of bodies, each a list of (vertices, triangles) per face."""
    z = zipfile.ZipFile(io.BytesIO(blob))
    files = {i.filename.split('/')[-1]: i for i in z.infolist() if '/DefaultScene/' in i.filename and not i.is_dir()}
    world, mesh = zip_entry(blob, files['world']), zip_entry(blob, files['Fusion_mesh_000'])
    utf = lambda s: struct.pack('<I', len(s)) + s.encode('utf-16le')
    marks, bodies = [], []
    for name in ('Faces', 'Face'):
        p = world.find(utf(name))
        while p >= 0:
            marks.append((p, name))
            p = world.find(utf(name), p + 1)
    for p, name in sorted(marks):
        if name == 'Faces':
            bodies.append([])
            continue
        off, n_pos, n_nrm, n_uv, n_idx = struct.unpack_from('<5I', world, p + 4 + 8 + 57)
        nv = n_pos // 3
        if not bodies or n_pos != n_nrm or not 0 < n_pos < 10 ** 6 or n_uv not in (0, nv * 2) or n_idx > 10 ** 6:
            continue
        stride = 8 if n_uv else 6
        if off + nv * stride * 4 + n_idx * 4 > len(mesh):
            continue
        v = np.frombuffer(mesh, '<f4', nv * stride, off).reshape(-1, stride)
        i = np.frombuffer(mesh, '<u4', n_idx, off + nv * stride * 4)
        if n_idx and i.max() == nv - 1:
            bodies[-1].append((v[:, :3].astype(float), i.reshape(-1, 3)))
    return [b for b in bodies if b]


def join(faces):
    return trimesh.util.concatenate([trimesh.Trimesh(v, i, process=False) for v, i in faces])


# ---------------- helpers ----------------
def plate(path, z0, thick, flip):
    m = ezdxf.readfile(path).modelspace()
    ring = []
    for a, b in zip(*(lambda p: (p, p[1:] + p[:1]))([(q[0], q[1], q[4]) for q in m.query('LWPOLYLINE').first.get_points()])):
        ring.append(a[:2])
        if abs(a[2]) > 1e-6:                      # a rounded corner: bulge = tan(angle / 4)
            ang = 4 * math.atan(a[2])
            chord = math.dist(a[:2], b[:2])
            r = chord / 2 / math.sin(ang / 2)
            mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            d = r * math.cos(ang / 2)
            c = (mid[0] - (b[1] - a[1]) / chord * d, mid[1] + (b[0] - a[0]) / chord * d)
            t0 = math.atan2(a[1] - c[1], a[0] - c[0])
            ring += [(c[0] + r * math.cos(t0 + ang * k / 5), c[1] + r * math.sin(t0 + ang * k / 5)) for k in range(1, 5)]
    poly = Polygon(ring)
    for c in m.query('CIRCLE'):
        poly = poly.difference(Point(c.dxf.center.x, c.dxf.center.y).buffer(c.dxf.radius, 4))
    mesh = trimesh.creation.extrude_polygon(poly, thick)
    v = mesh.vertices / 10
    if flip:                                      # the drawings have the front at -y
        v = v * [-1, -1, 1]
    mesh.vertices = v + [0, 0, z0]
    return mesh


def stl(path, faces=None):
    m = trimesh.load(path)
    m.merge_vertices()
    if faces and len(m.faces) > faces:
        m = m.simplify_quadric_decimation(face_count=faces)
    m.apply_scale(0.1)
    return m


def to_robot(m, pivot=(0, 0, 0)):
    """Assembly frame (cm) -> robot frame (10 cm units), with the pivot moved to the origin."""
    v = np.asarray(m.vertices) - pivot
    m = trimesh.Trimesh(v[:, [1, 2, 0]] / 10, m.faces, process=False)
    return m


def main(repo, out):
    cad = repo.rstrip('/') + '/cad/'
    scene = trimesh.Scene()
    base = np.array([0, REAR_AXLE_Y, GROUND_Z])

    def add(name, mesh, pivot=None):
        """pivot None: placed in the robot frame. Otherwise the mesh is centred on the pivot."""
        m = to_robot(mesh, base if pivot is None else pivot)
        m = trimesh.Trimesh(m.vertices[m.faces].reshape(-1, 3), np.arange(len(m.faces) * 3).reshape(-1, 3), process=False)
        m.merge_vertices()
        m = trimesh.graph.smooth_shade(m, angle=math.radians(32))
        m.visual = trimesh.visual.TextureVisuals(material=trimesh.visual.material.PBRMaterial(name=name))
        scene.add_geometry(m, node_name=name, geom_name=name)
        print(f'{name:16} {len(m.faces):6} triangles', (m.bounds * 10).round(1).tolist())

    # laser cut acrylic: outlines and holes from the drawings, shown 5 mm thick
    add('plate_base', plate(cad + 'laser_cut/chassis_base.dxf', 0.0, 5, True))
    add('plate_mid', plate(cad + 'laser_cut/chassis_mid.dxf', 6.11, 5, True))
    add('plate_lidar', plate(cad + 'laser_cut/lidar_top.dxf', 11.11, 5, True))

    # printed parts that already sit in the assembly's frame
    clamp = stl(cad + '3d_print/c_clamp.stl', 900)
    add('clamp_left', clamp)
    right = clamp.copy()
    right.vertices = right.vertices * [-1, 1, 1]
    right.invert()
    add('clamp_right', right)
    add('tie_rod', stl(cad + '3d_print/tie_rod_link.stl'))
    add('servo_link', stl(cad + '3d_print/servo_link.stl', 600))
    add('extra_link', stl(cad + '3d_print/extra_link.stl', 500))

    # knuckles: exported in their own frames, so centred on the steering pivot here
    add('knuckle_left', stl(cad + '3d_print/wheel_joint_left.stl', 2200), (-3.1, 22.4, 2.34))
    add('knuckle_right', stl(cad + '3d_print/wheel_joint_right.stl', 2200), (55.45, 7.8, -0.17))

    # wheel and servo from the Fusion archive
    z = zipfile.ZipFile(cad + 'full_robot.f3z')
    parts = {i.filename: z.read(i) for i in z.infolist() if i.filename.endswith('.f3d')}
    find = lambda key: next(v for k, v in parts.items() if k.startswith(key))
    tyre, rest = f3d_meshes(find('eee3c76d'))[:2]
    axle = (49.9, 7.79, 0.245)
    add('wheel_tyre', join(tyre), axle)
    add('wheel_rim', join([f for f in rest if f[0][:, 0].max() < 51.75 and np.ptp(f[0][:, 1]) > 0.5]), axle)
    add('servo_body', join(f3d_meshes(find('2f10ae85'))[0]), (0, 0, 0))
    scene.export(out)


if __name__ == '__main__':
    main(*sys.argv[1:3])
