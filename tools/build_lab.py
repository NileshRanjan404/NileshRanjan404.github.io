"""Models the laboratory and bakes its lighting with Blender (pip install bpy, Python 3.13).

  python tools/build_lab.py OUT [--preview] [--samples N] [--size 2048]

Writes OUT/lab.glb plus the raw light maps OUT/{lab,floor}_{0..5}.npy, one per lighting circuit.
tools/pack_lab.py turns those into the files in assets/lab/.
Coordinates here match the page: x right, y up, z towards the visitor, floor at y = 0, robot at the origin.
"""
import math, random, sys
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.geometry import tessellate_polygon

OUT = sys.argv[1]
PREVIEW = '--preview' in sys.argv
SAMPLES = int(sys.argv[sys.argv.index('--samples') + 1]) if '--samples' in sys.argv else 96
SIZE = int(sys.argv[sys.argv.index('--size') + 1]) if '--size' in sys.argv else 2048
random.seed(4)
W, BACK, FRONT, H = 15.0, -36.0, 15.0, 15.0        # half width, far wall, near wall, height

# name: (colour, roughness, metal)
MAT = {
    'wall': ('#525c69', .75, 0), 'wall2': ('#343c47', .7, 0), 'ceil': ('#222a36', .8, 0),
    'frame': ('#36404e', .5, 1), 'dark': ('#20262f', .5, 1), 'steel': ('#9aa5b3', .32, 1), 'white': ('#cdd5de', .45, 0),
    'yellow': ('#ffc61a', .42, 0), 'black': ('#12151a', .55, 0), 'rubber': ('#17191d', .9, 0), 'wood': ('#8d6b49', .6, 0),
    'soil': ('#a3694a', .97, 0), 'rock': ('#7c4e38', .92, 0), 'red': ('#b8291f', .45, 0), 'blue': ('#2d62a8', .5, 0),
    'copper': ('#c0703a', .35, 1), 'green': ('#2d7b4b', .5, 0), 'card': ('#a88458', .85, 0), 'grey': ('#6d7887', .55, 0),
}
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
def rgba(name):
    h, r, m = MAT[name]
    c = [lin(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)]
    return (*c, r * .5 if m else .5 + r * .5)          # one number holds roughness and "is it metal"

class Part:
    """Collects faces for one draw call."""
    def __init__(self, name):
        self.name, self.bm = name, bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Color')
        self.uv = self.bm.loops.layers.uv.new('UVMap')
    def object(self):
        me = bpy.data.meshes.new(self.name)
        bmesh.ops.triangulate(self.bm, faces=[f for f in self.bm.faces if len(f.verts) > 4])
        self.bm.to_mesh(me)
        o = bpy.data.objects.new(self.name, me)
        bpy.context.collection.objects.link(o)
        return o

lab, floor, lamps, screens, glass = (Part(n) for n in ('lab', 'floor', 'lamps', 'screens', 'glass'))
SWAP = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))    # page axes to Blender axes
stack = [Matrix()]

class at:
    """with at(x, y, z, turn): everything inside is placed there."""
    def __init__(self, x=0, y=0, z=0, turn=0, tilt=0, roll=0, k=1):
        self.m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Y') @ Matrix.Rotation(math.radians(tilt), 4, 'X') @ Matrix.Rotation(math.radians(roll), 4, 'Z') @ Matrix.Scale(k, 4)
    def __enter__(self): stack.append(stack[-1] @ self.m)
    def __exit__(self, *a): stack.pop()

def emit(verts, faces, col, part=lab, smooth=False, uvs=None):
    m = SWAP @ stack[-1]
    vs = [part.bm.verts.new(m @ Vector(v)) for v in verts]
    for i, f in enumerate(faces):
        try: face = part.bm.faces.new([vs[j] for j in f])
        except ValueError: continue
        face.smooth = smooth if isinstance(smooth, bool) else smooth[i]
        for k, l in enumerate(face.loops):
            l[part.col] = col
            if uvs: l[part.uv].uv = uvs[k]

def box(c, s, mat, b=.03, part=lab, col=None):
    """A box with chamfered edges, so that every edge catches light."""
    x, y, z = c; a = [s[0] / 2, s[1] / 2, s[2] / 2]; b = min(b, *(v * .45 for v in a)); col = col or rgba(mat)
    if b <= 0:
        v = [(x + i * a[0], y + j * a[1], z + k * a[2]) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
        return emit(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], col, part)
    v, idx = [], {}
    for i in (-1, 1):
        for j in (-1, 1):
            for k in (-1, 1):
                for ax in range(3):
                    p = [i * (a[0] - (b if ax != 0 else 0)), j * (a[1] - (b if ax != 1 else 0)), k * (a[2] - (b if ax != 2 else 0))]
                    idx[i, j, k, ax] = len(v); v.append((x + p[0], y + p[1], z + p[2]))
    f = []
    def quad(q, n):
        p = [Vector(v[i]) for i in q]
        f.append(q if (p[1] - p[0]).cross(p[2] - p[0]).dot(Vector(n)) > 0 else q[::-1])
    for ax in range(3):
        u, w = [t for t in range(3) if t != ax]
        for s0 in (-1, 1):
            key = lambda p, q: tuple({ax: s0, u: p, w: q}[t] for t in range(3)) + (ax,)
            n = [0, 0, 0]; n[ax] = s0
            quad([idx[key(*pq)] for pq in ((-1, -1), (1, -1), (1, 1), (-1, 1))], n)
            for s1 in (-1, 1):                                     # chamfer between axis ax and u, once each
                for o, r in ((u, w), (w, u)):
                    if o > ax:
                        kk = lambda e, axis: tuple({ax: s0, o: s1, r: e}[t] for t in range(3)) + (axis,)
                        n = [0, 0, 0]; n[ax] = s0; n[o] = s1
                        quad([idx[kk(-1, ax)], idx[kk(1, ax)], idx[kk(1, o)], idx[kk(-1, o)]], n)
    for i in (-1, 1):
        for j in (-1, 1):
            for k in (-1, 1): quad([idx[i, j, k, t] for t in range(3)], (i, j, k))
    emit(v, f, col, part)

def frame_of(p0, p1):
    p0, p1 = Vector(p0), Vector(p1); d = (p1 - p0).normalized()
    s = d.cross(Vector((0, 1, 0)) if abs(d.y) < .95 else Vector((1, 0, 0))).normalized()
    return p0, p1, d, s, s.cross(d)

def lathe(p0, p1, prof, mat, n=20, part=lab, col=None):
    """prof: [(radius, distance along the axis)]; sharp corners stay sharp, round sides are smooth."""
    p0, p1, d, s, u = frame_of(p0, p1); col = col or rgba(mat); v, f, sm = [], [], []
    for (r0, h0), (r1, h1) in zip(prof, prof[1:]):
        b = len(v)
        for r, h in ((r0, h0), (r1, h1)):
            for i in range(n):
                a = 2 * math.pi * i / n; v.append(p0 + d * h + (s * math.cos(a) + u * math.sin(a)) * max(r, 1e-4))
        for i in range(n):
            j = (i + 1) % n; f.append((b + i, b + n + i, b + n + j, b + j)); sm.append(True)
    emit(v, f, col, part, sm)

def cyl(p0, p1, r, mat, n=16, part=lab, r2=None, b=.02, col=None):
    L = (Vector(p1) - Vector(p0)).length; r2 = r if r2 is None else r2; b = min(b, r * .4, r2 * .4, L * .3)
    lathe(p0, p1, [(0, 0), (r - b, 0), (r, b), (r2, L - b), (r2 - b, L), (0, L)], mat, n, part, col)

def tube(pts, r, mat, n=7, steps=6, part=lab, col=None):
    P = [Vector(p) for p in pts]; path = []
    for i in range(len(P) - 1):
        a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for k in range(steps):
            t = k / steps
            path.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    path.append(P[-1]); v, f = [], []
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)])
        _, _, _, s, u = frame_of((0, 0, 0), d)
        v += [p + (s * math.cos(2 * math.pi * k / n) + u * math.sin(2 * math.pi * k / n)) * r for k in range(n)]
    for i in range(len(path) - 1):
        for k in range(n):
            j = (k + 1) % n; f.append((i * n + k, i * n + n + k, i * n + n + j, i * n + j))
    emit(v, f, col or rgba(mat), part, True)

def slab(outline, z0, z1, mat, b=.03):
    """An outline in x, y pulled along z, with chamfered rims. The outline runs anticlockwise."""
    n = len(outline); P = [Vector((x, y)) for x, y in outline]; inner = []
    for i in range(n):
        e0, e1 = (P[i] - P[i - 1]).normalized(), (P[(i + 1) % n] - P[i]).normalized()
        n0, n1 = Vector((-e0.y, e0.x)), Vector((-e1.y, e1.x)); m = (n0 + n1); inner.append(P[i] + m / max(m.length_squared / 2, .3) * b)
    rings = [(inner, z0), (P, z0 + b), (P, z1 - b), (inner, z1)]
    v = [(p.x, p.y, z) for ring, z in rings for p in ring]
    caps = tessellate_polygon([[p.to_3d() for p in inner]]); f = []
    for a, b, c in caps:
        if (inner[b] - inner[a]).cross(inner[c] - inner[a]) < 0: b, c = c, b
        f += [(c, b, a), (3 * n + a, 3 * n + b, 3 * n + c)]
    f += [(r * n + i, r * n + (i + 1) % n, r * n + n + (i + 1) % n, r * n + n + i) for r in range(3) for i in range(n)]
    emit(v, f, rgba(mat))

def beam(p0, p1, h, w, mat, t=.07):
    """A steel I section."""
    p0, p1, d, s, u = frame_of(p0, p1)
    pr = [(-w, -h), (w, -h), (w, -h + t), (t / 2, -h + t), (t / 2, h - t), (w, h - t), (w, h), (-w, h), (-w, h - t), (-t / 2, h - t), (-t / 2, -h + t), (-w, -h + t)]
    v = [e + s * a + u * c for e in (p0, p1) for a, c in pr]; n = len(pr)
    f = [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]
    f += [tuple(range(n)), tuple(range(n, 2 * n))[::-1]]
    emit(v, f, rgba(mat))

GROUP = {'front': 0, 'mid': 1, 'far': 2, 'warm': 3, 'left': 4, 'right': 5}
TINT = {'cool': (.82, .92, 1.0), 'warm': (1.0, .72, .42), 'yellow': (1.0, .66, .06), 'mars': (1.0, .7, .48), 'screen': (.45, .7, 1.0)}
lights = []
def lamp(c, s, tint, group, power=0, down=(0, -1, 0), glow=1.0):
    """A glowing surface, plus an area light for the bake when it has power."""
    col = (*(t * glow for t in TINT[tint]), (GROUP[group] + .5) / 6)
    box(c, s, None, 0, lamps, col)
    if power: light(c, sorted(s)[1:], tint, group, power, down, axis=s)
def light(c, size, tint, group, power, down=(0, -1, 0), axis=None):
    m = SWAP @ stack[-1]; lights.append((m @ Vector(c), (m.to_3x3() @ Vector(down)).normalized(), size, tint, group, power, None if axis is None else (m.to_3x3() @ Vector([1 if t == max(axis) else 0 for t in axis])).normalized()))

def screen(cell, w, h):
    """A picture surface facing +z; cell picks one of 4 x 2 pictures drawn by the page."""
    x, y = cell % 4 / 4, 1 - (cell // 4 + 1) / 2
    emit([(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [(0, 1, 2, 3)], (1, 1, 1, 1), screens, False, [(x, y), (x + .25, y), (x + .25, y + .5), (x, y + .5)])

def monitor(cell, w=1.7, h=1.0, stand=True):
    box((0, 0, -.06), (w + .1, h + .1, .1), 'black', .03); box((0, 0, -.16), (w * .6, h * .6, .14), 'black', .05)
    with at(0, 0, .001): screen(cell, w, h)
    if stand: cyl((0, -h / 2 - .45, -.2), (0, -.1, -.2), .05, 'dark', 10); box((0, -h / 2 - .45, -.12), (.7, .04, .5), 'dark', .02)

# ---------------------------------------------------------------- the building
def building():
    n, m = 20, 34
    emit([(-W, 0, FRONT), (W, 0, FRONT), (W, 0, BACK), (-W, 0, BACK)], [(0, 1, 2, 3)], rgba('grey'), floor, False, [(0, 0), (1, 0), (1, 1), (0, 1)])
    emit([(-W, H, FRONT), (W, H, FRONT), (W, H, BACK), (-W, H, BACK)], [(3, 2, 1, 0)], rgba('ceil'))
    bays = [FRONT - 8.5 * i for i in range(7)]
    for side in (-1, 1):
        with at(side * W, 0, 0, -90 * side):                       # local x runs along the wall, +z into the room
            z = lambda v: v * side
            emit([(z(BACK), 0, 0), (z(FRONT), 0, 0), (z(FRONT), H, 0), (z(BACK), H, 0)], [(0, 1, 2, 3) if side > 0 else (1, 0, 3, 2)], rgba('wall2'))
            for a, b in zip(bays, bays[1:]):
                c, w = z((a + b) / 2), 8.5 - .9
                for y0, y1, mat in ((.35, 3.3, 'wall2'), (3.4, 6.9, 'wall'), (7.0, 10.5, 'wall'), (10.6, 14.4, 'wall2')):
                    for k in range(2):
                        box((c + (k - .5) * w / 2, (y0 + y1) / 2, .09), (w / 2 - .08, y1 - y0, .16), mat, .05)
                box((c, .17, .14), (8.5, .34, .2), 'black', .04)
            for y, r, mat in ((11.6, .16, 'steel'), (12.05, .12, 'copper'), (12.4, .12, 'steel')):
                cyl((z(BACK + .1), y, .55), (z(FRONT - .1), y, .55), r, mat, 10)
            for a in bays[:-1]:
                for d in (2.2, 6.2): box((z(a - d), 12, .45), (.12, 1.3, .5), 'dark', .02)
    for z in bays:                                                 # portal frames
        for s in (-1, 1):
            beam((s * (W - .55), 0, z), (s * (W - .55), H, z), .5, .3, 'frame')
            box((s * (W - .55), .12, z), (1.3, .24, .9), 'dark', .04)
            for y in (3.4, 7, 10.5): box((s * (W - .55), y, z), (1.08, .1, .66), 'frame', .02)
            box((s * (W - 1.12), 1.4, z), (.05, 2.4, .5), 'yellow', .01)
            for i in range(4): box((s * (W - 1.15), .55 + i * .6, z), (.04, .26, .5), 'black', 0)
            if BACK < z < FRONT: lamp((s * (W - 1.1), 7.4, z), (.06, 5.6, .1), 'cool', ('front' if z > -2 else 'mid' if z > -19 else 'far'), 34, (-s, 0, 0), .8)
        beam((-W, 14.4, z), (W, 14.4, z), .34, .24, 'frame'); beam((-W, 12.7, z), (W, 12.7, z), .2, .2, 'frame')
        for i in range(12):
            x0 = -W + 1.2 + i * 2.3; up = i % 2
            cyl((x0, 12.8 if up else 14.3, z), (x0 + 2.3, 14.3 if up else 12.8, z), .08, 'frame', 8, b=.0)
    for x in (-9.5, -3.2, 3.2, 9.5): beam((x, 14.1, FRONT), (x, 14.1, BACK), .2, .14, 'frame')
    # round air duct with joints, and a cable tray
    lathe((10.8, 11.0, FRONT), (10.8, 11.0, BACK), [(.8, 0), (.8, FRONT - BACK)], 'steel', 24)
    for i in range(16): lathe((10.8, 11, FRONT - 1 - i * 3.2), (10.8, 11, FRONT - 1.24 - i * 3.2), [(.8, 0), (.88, 0), (.88, .2), (.8, .2)], 'steel', 24)
    for i in range(8):
        with at(10.8, 9.9, FRONT - 5 - i * 6): box((0, .1, 0), (.7, .35, 1.1), 'dark', .04); [box((0, -.09, -.4 + k * .2), (.6, .03, .05), 'steel', 0) for k in range(5)]
    for x in (-11.6, -10.4): box((x, 10.7, (FRONT + BACK) / 2), (.05, .3, FRONT - BACK), 'steel', 0)
    for i in range(40): box((-11, 10.6, FRONT - .8 - i * 1.27), (1.2, .05, .12), 'steel', 0)
    for i in range(6): tube([(-11.4 + i * .16, 10.72 + .05 * math.sin(k * 2.1 + i), FRONT - k * 6.4) for k in range(9)], .06, ['black', 'black', 'yellow', 'blue', 'black', 'red'][i], 6, 3)
    for i in range(9): cyl((-11.6, 10.8, FRONT - 3 - i * 5.6), (-11.6, 14.1, FRONT - 3 - i * 5.6), .03, 'steel', 6, b=0); cyl((-10.4, 10.8, FRONT - 3 - i * 5.6), (-10.4, 14.1, FRONT - 3 - i * 5.6), .03, 'steel', 6, b=0)
    # near wall, behind the visitor
    with at(0, 0, FRONT, 180):
        emit([(-W, 0, 0), (W, 0, 0), (W, H, 0), (-W, H, 0)], [(0, 1, 2, 3)], rgba('wall2'))
        for i in range(6):
            for y0, y1 in ((.3, 4.6), (4.8, 9.4), (9.6, 14.3)): box((-12.5 + i * 5, (y0 + y1) / 2, .1), (4.8, y1 - y0, .18), 'wall' if y0 > 4 else 'wall2', .05)

def ceiling_lights():
    for x in (-5.6, 5.6):
        for z, g in ((9, 'front'), (0, 'front'), (-9.5, 'mid'), (-17.5, 'mid'), (-25, 'far'), (-31.5, 'far')):
            box((x, 11.24, z), (.62, .22, 5.4), 'dark', .05); lamp((x, 11.11, z), (.42, .06, 5.1), 'cool', g, 210 if g != 'front' else 130)
            for d in (-2, 2): cyl((x, 11.3, z + d), (x, 14, z + d), .02, 'steel', 5, b=0)
    # the ring over the turntable
    n = 72; R = 3.1; col = (*TINT['cool'], (GROUP['front'] + .5) / 6)
    pt = lambda r, y, i: (r * math.cos(2 * math.pi * i / n), y, r * math.sin(2 * math.pi * i / n))
    for rs, part, c in (([(R - .22, 9.0), (R - .22, 9.4), (R + .22, 9.4), (R + .22, 9.0)], lab, rgba('dark')), ([(R + .22, 9.0), (R + .15, 9.0)], lab, rgba('dark')), ([(R - .15, 9.0), (R - .22, 9.0)], lab, rgba('dark')), ([(R + .15, 9.02), (R - .15, 9.02)], lamps, col)):
        v = [pt(r, y, i) for r, y in rs for i in range(n)]
        emit(v, [(k * n + i, k * n + (i + 1) % n, k * n + n + (i + 1) % n, k * n + n + i) for k in range(len(rs) - 1) for i in range(n)], c, part, True)
    for i in range(12): a = 2 * math.pi * i / 12; light((R * math.cos(a), 8.95, R * math.sin(a)), (.5, .5), 'cool', 'front', 62)
    for i in range(4): a = math.pi / 4 + math.pi / 2 * i; cyl((R * math.cos(a), 9.4, R * math.sin(a)), (R * math.cos(a) * .8, 14, R * math.sin(a) * .8), .025, 'steel', 6, b=0)

def door():
    """The arena door at the far end, with the control room above it."""
    z = BACK
    with at(0, 0, z):
        emit([(-W, 0, 0), (W, 0, 0), (W, H, 0), (-W, H, 0)], [(0, 1, 2, 3)], rgba('wall2'))
        for s in (-1, 1):
            for y0, y1 in ((.3, 3.2), (3.35, 6.2), (6.35, 9.3)):
                box((s * 11, (y0 + y1) / 2, .12), (6.9, y1 - y0, .22), 'wall', .06)
            for k in range(3): box((s * 8.6, 1.75 + k * 3.03, .3), (.9, 1.2, .2), 'dark', .06)
            box((s * 6.9, 4.7, .7), (1.2, 9.4, 1.4), 'frame', .1); box((s * 6.9, 4.7, 1.42), (.5, 8.6, .1), 'dark', .04)
            lamp((s * 6.9, 4.7, 1.49), (.12, 8.0, .04), 'yellow', 'warm', 60, (0, 0, 1), 1)
            for y in (1.2, 4.7, 8.2): box((s * 6.9, y, 1.46), (.9, .5, .16), 'steel', .05)
        box((0, 9.6, .7), (15.2, 1.1, 1.5), 'frame', .12); box((0, 9.6, 1.5), (8.5, .7, .1), 'black', .03)
        # two leaves that meet in a stepped seam, built from ribbed plates
        for s in (-1, 1):
            seam = [(0, 0), (0, 2.6), (1.0, 3.6), (1.0, 5.6), (0, 6.6), (0, 9.1)]
            out = [(s * 6.3, 0)] + [(x + s * .04, y) for x, y in seam] + [(s * 6.3, 9.1)]
            area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(out, out[1:] + out[:1]))
            slab(out if area > 0 else out[::-1], .15, .5, 'wall', .07)
            for y in (1.3, 4.6, 7.9):
                x0 = s * (1.75 if y == 4.6 and s > 0 else .75); box(((x0 + s * 5.9) / 2, y, .56), (abs(s * 5.9 - x0), 1.5 if y == 4.6 else 1.9, .16), 'grey', .06)
                for k in range(4):
                    x = x0 + (s * 5.6 - x0) * (k + .5) / 4
                    box((x, y, .67), (.14, 1.1, .1), 'dark', .03)
            cyl((s * 3.4, 4.6, .6), (s * 3.4, 4.6, .92), .95, 'dark', 28); cyl((s * 3.4, 4.6, .9), (s * 3.4, 4.6, 1.02), .62, 'steel', 28)
            for k in range(6): a = k * math.pi / 3; cyl((s * 3.4 + .78 * math.cos(a), 4.6 + .78 * math.sin(a), .9), (s * 3.4 + .78 * math.cos(a), 4.6 + .78 * math.sin(a), .98), .07, 'steel', 8)
            for y in (3.0, 6.2): cyl((s * 4.1, y, .72), (s * 6.2, y, .72), .14, 'steel', 12)
        for i in range(26): box((-6.2 + i * .5, .06, .9), (.25, .02, .8), 'yellow' if i % 2 else 'black', 0)
        # control room
        box((0, 10.45, 1.3), (22, .3, 2.8), 'frame', .08); box((0, 14.35, 1.3), (22, .3, 2.8), 'frame', .08)
        for i in range(9): box((-11 + i * 2.75, 12.4, 2.6), (.16, 3.7, .16), 'dark', .03)
        box((0, 10.75, 2.6), (22, .3, .2), 'dark', .04)
        emit([(-11, 10.9, 2.6), (11, 10.9, 2.6), (11, 14.2, 2.6), (-11, 14.2, 2.6)], [(0, 1, 2, 3)], (1, 1, 1, 1), glass)
        for s in (-1, 1): box((s * 11, 12.4, 1.3), (.2, 3.8, 2.8), 'frame', .05)
        for i in range(4):
            x = -7.8 + i * 5.2; lamp((x, 14.1, 1.3), (3.2, .08, .4), 'warm', 'warm', 60)
            box((x, 11.3, 1.4), (3.4, .9, 1.0), 'dark', .06)
            for k in (-1, 1):
                with at(x + k * .85, 12.35, 1.2, 180 - k * 8): box((0, 0, 0), (1.5, .9, .08), 'black', .03)
        # walkway and rail under the glass, with stairs on the right
        box((0, 10.2, 3.5), (24, .12, 1.7), 'dark', .02)
        for i in range(13): cyl((-12 + i * 2, 10.2, 4.3), (-12 + i * 2, 11.4, 4.3), .04, 'yellow', 7, b=0)
        for y in (10.85, 11.4): cyl((-12, y, 4.3), (12, y, 4.3), .045, 'yellow', 7, b=0)
        for i in range(17):
            y = 10.2 - i * .6; zz = 4.5 + i * .62; box((12.9, y, zz), (1.7, .07, .6), 'steel', .02)
        for s in (-1, 1): beam((12.9 + s * .9, 10.2, 4.2), (12.9 + s * .9, 0, 14.7), .2, .06, 'frame'); cyl((12.9 + s * .9, 11.4, 4.3), (12.9 + s * .9, 1.1, 14.9), .045, 'yellow', 7, b=0)
        for i in range(9): [cyl((12.9 + s * .9, 10.1 - i * 1.22, 4.4 + i * 1.26), (12.9 + s * .9, 11.3 - i * 1.22, 4.4 + i * 1.26), .035, 'yellow', 6, b=0) for s in (-1, 1)]

def crane():
    for s in (-1, 1): beam((s * 13.2, 12.1, FRONT), (s * 13.2, 12.1, BACK + 5), .22, .2, 'dark')
    for z in (-13.0, -14.2): beam((-13.2, 12.15, z), (13.2, 12.15, z), .34, .16, 'yellow')
    for s in (-1, 1): box((s * 13, 12.3, -13.6), (.7, .7, 2.6), 'dark', .06)
    with at(4.4, 12.0, -13.6):
        box((0, .5, 0), (1.5, .6, 1.7), 'dark', .06); cyl((-.8, .3, 0), (.8, .3, 0), .32, 'steel', 18); box((.95, .3, 0), (.5, .6, .7), 'yellow', .05)
        for x in (-.12, .12): cyl((x, .1, 0), (x, -3.2, 0), .018, 'black', 5, b=0)
        box((0, -3.4, 0), (.5, .6, .3), 'yellow', .06); tube([(0, -3.7, 0), (0, -4.0, 0), (.24, -4.2, 0), (.1, -4.5, 0), (-.18, -4.4, 0), (-.22, -4.25, 0)], .06, 'steel', 8)

# ---------------------------------------------------------------- furniture and exhibits
def bench(w=6.2, d=2.2, h=2.45):
    box((0, h, 0), (w, .14, d), 'wood', .03); box((0, h - .14, 0), (w - .1, .14, d - .1), 'dark', .03)
    for x in (-w / 2 + .15, w / 2 - .15):
        for z in (-d / 2 + .15, d / 2 - .15): box((x, h / 2 - .1, z), (.16, h - .2, .16), 'frame', .02); box((x, .03, z), (.3, .06, .3), 'black', .01)
        box((x, .5, 0), (.1, .1, d - .3), 'frame', .02)
    box((0, .5, -d / 2 + .15), (w - .3, .1, .1), 'frame', .02)

def drawers(w=1.5, h=2.1, d=1.7, n=5, mat='red'):
    box((0, h / 2 + .08, 0), (w, h, d), mat, .05); box((0, .06, 0), (w - .1, .12, d - .1), 'black', .02)
    for i in range(n):
        y = .2 + (h - .16) * (i + .5) / n; box((0, y, d / 2 + .02), (w - .14, (h - .16) / n - .05, .05), mat, .02); box((0, y + .1, d / 2 + .08), (w * .6, .04, .05), 'steel', .01)

def crate(s, mat='card'):
    box((0, s[1] / 2, 0), s, mat, .03); box((0, s[1] / 2, 0), (s[0] + .01, .02, s[2] + .01), 'black', 0)
    if mat != 'card':
        box((0, s[1] - .05, 0), (s[0] + .06, .1, s[2] + .06), 'black', .02)
        for z in (-1, 1): box((0, s[1] * .55, z * (s[2] / 2 + .02)), (s[0] * .3, .1, .05), 'black', .01)

def bench_electronics():
    bench(7.4)
    with at(-1.5, 3.75, -.6, 8): monitor(0, 2.0, 1.2)
    with at(.75, 3.75, -.6, -8): monitor(1, 2.0, 1.2)
    box((-.5, 2.56, .35), (1.3, .06, .45), 'black', .02); box((.55, 2.55, .35), (.2, .06, .3), 'black', .02)
    with at(2.7, 2.52, -.5):                                       # bench supply and scope
        box((0, .4, 0), (1.3, .8, .9), 'grey', .05); [cyl((.25 + i * .22, .2, .45), (.25 + i * .22, .2, .52), .07, 'black', 12) for i in range(2)]
        with at(-.2, .45, .46): screen(2, .7, .5)
    for i in range(5): box((-3.2 + i * .12, 2.6 + .05, .5), (.08, .16, .5), ['blue', 'green', 'red', 'black', 'green'][i], .01)
    for i in range(3): box((-2.7 + i * .5, 2.54, .75), (.38, .03, .28), 'green', .005); box((-2.7 + i * .5, 2.57, .75), (.1, .04, .1), 'black', .005)
    tube([(3.3, 2.5, -.8), (3.3, 3.8, -.8), (3.0, 4.6, -.6), (2.4, 4.9, -.2)], .045, 'yellow', 8); cyl((2.4, 4.92, -.2), (2.25, 4.68, -.05), .12, 'yellow', 16, r2=.34); lamp((2.24, 4.66, -.04), (.3, .03, .3), 'warm', 'warm', 26)
    # pegboard with tools
    box((0, 5.6, -1.0), (7.2, 2.3, .08), 'wall', .02); box((0, 4.42, -.95), (7.2, .08, .2), 'steel', .02)
    for i in range(9):
        x = -3.1 + i * .42; L = .5 + .12 * (i % 4); cyl((x, 6.4, -.9), (x, 6.4 - L, -.9), .025, 'steel', 6, b=0); cyl((x, 6.4 - L, -.9), (x, 6.0 - L, -.9), .055, ['red', 'yellow', 'blue'][i % 3], 8)
    for i in range(6): x = 1.0 + i * .4; box((x, 5.95, -.9), (.09, .9 - i * .08, .04), 'steel', .01); cyl((x, 6.4, -.92), (x, 6.4, -.86), .13, 'steel', 10); cyl((x, 5.5 + i * .04, -.92), (x, 5.5 + i * .04, -.86), .11, 'steel', 10)
    for i in range(6): box((-2.8 + i * .55, 4.65, -.75), (.5, .36, .45), 'blue' if i % 2 else 'yellow', .03)
    lamp((0, 6.95, -.8), (6.4, .06, .14), 'warm', 'warm', 110, (0, -1, .5)); box((0, 7.02, -.8), (6.6, .1, .24), 'dark', .02)
    with at(-2.6, 0, .1): drawers(1.5, 2.1, 1.6, 5, 'yellow')
    with at(1.2, 0, 1.9, 20): stool()

def stool():
    cyl((0, 1.55, 0), (0, 1.72, 0), .42, 'black', 20, b=.05); cyl((0, .3, 0), (0, 1.55, 0), .06, 'steel', 10)
    for i in range(5): a = i * 2 * math.pi / 5; box_a = (.5 * math.cos(a), .2, .5 * math.sin(a)); cyl((0, .32, 0), box_a, .05, 'dark', 7, b=0); cyl((box_a[0], .0, box_a[2]), (box_a[0], .16, box_a[2]), .08, 'rubber', 10)

def shelves(w=5.5, h=6.2, d=1.7, seed=1):
    r = random.Random(seed)
    for x in (-w / 2, w / 2):
        for z in (-d / 2, d / 2): box((x, h / 2, z), (.12, h, .12), 'blue', .015)
        for i in range(5): cyl((x, .4 + i * 1.15, -d / 2), (x, 1.5 + i * 1.15, d / 2) if i % 2 else (x, 1.5 + i * 1.15, -d / 2 + .01), .025, 'steel', 5, b=0)
    for y in (.35, 2.3, 4.2, 6.0):
        for z in (-d / 2, d / 2): box((0, y, z), (w, .16, .08), 'yellow', .015)
        box((0, y + .09, 0), (w - .05, .05, d), 'steel', .01)
        x = -w / 2 + .3
        while y < 6 and x < w / 2 - .8:
            bw = r.uniform(.7, 1.35); bh = r.uniform(.6, 1.45); mat = r.choice(['card', 'card', 'grey', 'black', 'blue', 'white'])
            if x + bw > w / 2 - .15: break
            with at(x + bw / 2, y + .12, r.uniform(-.1, .1), r.uniform(-6, 6)): crate((bw, bh, d * .7), mat)
            x += bw + r.uniform(.08, .35)

def mars():
    """TerraROVER's sandbox: Martian ground in a steel tray."""
    w, d = 8.4, 7.0; n, m = 56, 46; h0 = .75
    def height(x, z):
        p = Vector((x * .42 + 3, z * .42, 1.7)); e = min(1, (w / 2 - abs(x)) / 1.0, (d / 2 - abs(z)) / 1.0)
        ridge = 1.5 * math.exp(-((x + 2.2) ** 2 / 3.2 + (z + 2.4) ** 2 / 1.6))
        crater = math.hypot(x - 2.1, z - 1.2); c = -.3 * math.exp(-(crater / .8) ** 2) + .22 * math.exp(-((crater - 1.15) / .28) ** 2)
        return h0 + max(0, e) ** .6 * (.38 * noise.noise(p) + .13 * noise.noise(p * 3.1) + .05 * noise.noise(p * 8) + ridge + c + .12)
    v = [(-w / 2 + w * i / n, height(-w / 2 + w * i / n, -d / 2 + d * j / m), -d / 2 + d * j / m) for j in range(m + 1) for i in range(n + 1)]
    emit(v, [(j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1) for j in range(m) for i in range(n)], rgba('soil'), lab, True)
    for s in (-1, 1):
        box((0, .48, s * (d / 2 + .08)), (w + .35, .96, .18), 'frame', .04); box((s * (w / 2 + .08), .48, 0), (.18, .96, d), 'frame', .04)
        lamp((0, .2, s * (d / 2 + .185)), (w, .05, .02), 'yellow', 'left', 0)
    for i in range(9): box((-w / 2 + (i + .5) * w / 9, .48, d / 2 + .19), (.08, .8, .06), 'dark', .02)
    r = random.Random(7)
    for i in range(46):
        x, z = r.uniform(-w / 2 + .4, w / 2 - .4), r.uniform(-d / 2 + .4, d / 2 - .4); s = r.uniform(.05, .2) if i > 7 else r.uniform(.28, .55)
        if math.hypot(x + .2, z - .5) < 1.6: continue
        rock(x, height(x, z) + s * .3, z, s, r)
    with at(-.2, height(-.2, .5) + .04, .5, 32): six_wheeler()
    for x in (-3.4, 3.4):                                          # lamp stands
        cyl((x, 0, -d / 2 - .5), (x, 6.2, -d / 2 - .5), .07, 'dark', 8); box((x, 6.3, -d / 2 - .3), (1.1, .5, .3), 'black', .05)
        with at(x, 6.3, -d / 2 - .13): lamp((0, 0, 0), (.95, .36, .04), 'mars', 'left', 190, (-x * .1, -1, .75))

def rock(x, y, z, s, r):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2 if s > .15 else 1, radius=1); o = Vector((r.random() * 50, 0, 0)); k = (r.uniform(.8, 1.3), r.uniform(.6, .9), r.uniform(.8, 1.3))
    v = [(x + p.co.x * s * k[0] * q, y + p.co.y * s * k[1] * q, z + p.co.z * s * k[2] * q) for p in bm.verts for q in [1 + .5 * noise.noise(p.co * 1.3 + o)]]
    emit(v, [tuple(t.index for t in f.verts) for f in bm.faces], rgba('rock')); bm.free()

def six_wheeler():
    for s in (-1, 1):
        for x in (-1.0, 0, 1.0):
            lathe((x, .3, s * .72), (x, .3, s * 1.02), [(0, 0), (.2, 0), (.27, .02), (.3, .05), (.3, .25), (.27, .28), (.2, .3), (0, .3)], 'dark', 18)
            for k in range(12): a = k * math.pi / 6; box((x + .3 * math.cos(a), .3 + .3 * math.sin(a), s * .87), (.05, .05, .22), 'steel', 0)
        tube([(1.0, .3, s * .66), (.8, .72, s * .6), (.1, .82, s * .56)], .045, 'steel', 7, 4); tube([(-1.0, .3, s * .66), (-.5, .6, s * .6), (0, .3, s * .66)], .045, 'steel', 7, 4); tube([(-.5, .6, s * .6), (.1, .82, s * .56)], .045, 'steel', 7, 2)
    box((0, .92, 0), (1.7, .36, 1.05), 'white', .07); box((-.1, 1.13, 0), (1.3, .05, 1.0), 'blue', .01); [box((-.7 + i * .24, 1.165, 0), (.01, .01, .98), 'steel', 0) for i in range(6)]
    cyl((.65, 1.1, .2), (.65, 1.95, .2), .045, 'steel', 8); box((.72, 2.02, .2), (.24, .2, .56), 'white', .04); [cyl((.84, 2.02, .06 + k * .28), (.88, 2.02, .06 + k * .28), .06, 'black', 12) for k in range(2)]

def arm():
    """Industrial arm on a pedestal: the reach and inverse kinematics exhibit."""
    box((0, .12, 0), (3.4, .24, 3.4), 'dark', .06); [cyl((sx * 1.45, .24, sz * 1.45), (sx * 1.45, .34, sz * 1.45), .09, 'steel', 8) for sx in (-1, 1) for sz in (-1, 1)]
    lathe((0, .24, 0), (0, 2, 0), [(0, 0), (1.0, 0), (1.05, .06), (1.05, .5), (.82, .72), (.78, 1.0), (.86, 1.06), (.86, 1.24), (.7, 1.3), (0, 1.3)], 'yellow', 32)
    with at(0, 1.5, 0, 205):
        for s in (-1, 1): slab([(-.55, 0), (.75, 0), (.62, 1.0), (.3, 1.3), (-.1, 1.25), (-.45, .8)], *( (.42, .7) if s > 0 else (-.7, -.42)), 'yellow', .05)
        box((-.75, .55, 0), (.6, .75, .7), 'black', .08)
        s0, e0, w0 = (.25, .85, 0), (-.55, 3.75, 0), (2.05, 4.55, 0)
        cyl((s0[0], s0[1], -.8), (s0[0], s0[1], .8), .5, 'dark', 28, b=.05)
        def link(a, b, ra, rb, z0, z1, mat):
            A, B = Vector(a[:2]), Vector(b[:2]); d = (B - A).normalized(); n = Vector((-d.y, d.x)); t = math.atan2(d.y, d.x); pts = []
            for k in range(9): q = t + math.pi / 2 + math.pi * k / 8; pts.append(A + Vector((math.cos(q), math.sin(q))) * ra)
            for k in range(9): q = t - math.pi / 2 + math.pi * k / 8; pts.append(B + Vector((math.cos(q), math.sin(q))) * rb)
            slab([tuple(p) for p in pts], z0, z1, mat, .07)
        link(s0, e0, .5, .4, -.34, .34, 'yellow'); link((.21, 1.0, 0), (-.5, 3.55, 0), .24, .18, -.42, .42, 'dark')
        cyl((e0[0], e0[1], -.62), (e0[0], e0[1], .62), .4, 'dark', 26, b=.05); box((-.95, 3.72, 0), (.75, .66, .66), 'black', .09)
        link(e0, (.55, 4.1, 0), .42, .34, -.36, .36, 'yellow')
        lathe((.5, 4.08, 0), w0, [(0, 0), (.3, 0), (.33, .05), (.24, 1.2), (.27, 1.26), (.27, 1.5), (.2, 1.56), (0, 1.56)], 'yellow', 22)
        cyl((w0[0], w0[1], -.3), (w0[0], w0[1], .3), .23, 'dark', 20); cyl(w0, (2.4, 4.0, 0), .17, 'yellow', 16); cyl((2.4, 4.0, 0), (2.47, 3.89, 0), .22, 'steel', 18)
        with at(2.47, 3.89, 0, 0, 0, 32):
            box((0, -.12, 0), (.5, .22, .3), 'black', .04); [box((s * .17, -.4, 0), (.08, .42, .2), 'steel', .02) for s in (-1, 1)]
        tube([(-.9, .8, .3), (-1.3, 2.2, .45), (-1.35, 3.6, .4), (-.6, 4.5, .3), (.3, 4.6, .2), (1.5, 4.8, .15)], .06, 'black', 8)
    for x in (-2.6, 2.6):                                          # guard posts
        for z in (-2.6, 2.6): box((x, 1.5, z), (.14, 3, .14), 'yellow', .02); box((x, .04, z), (.5, .08, .5), 'dark', .02)
    for y in (1.2, 2.4, 2.95): box((2.6, y, 0), (.05, .06, 5.1), 'steel', 0)
    light((-.5, 9.6, 1.5), (1.4, 1.4), 'cool', 'right', 230)
    cyl((-.5, 9.9, 1.5), (-.5, 9.65, 1.5), .5, 'dark', 20, r2=.72); lamp((-.5, 9.63, 1.5), (.9, .03, .9), 'cool', 'right'); cyl((-.5, 9.9, 1.5), (-.5, 14, 1.5), .03, 'steel', 6, b=0)

def arcade(cell):
    out = [(-1.05, 0), (1.05, 0), (1.05, 2.2), (1.3, 2.55), (.62, 2.95), (.3, 4.5), (.85, 4.75), (.85, 5.5), (-1.05, 5.5)]
    with at(0, 0, 0, -90):
        for z in (-1, 1): slab(out, *((.78, .92) if z > 0 else (-.92, -.78)), 'black', .03)
        inn = [(-.98, .1), (.95, .1), (.95, 2.18), (1.2, 2.5), (.55, 2.86), (.18, 4.52), (.72, 4.82), (.72, 5.4), (-.98, 5.4)]; slab(inn, -.78, .78, 'blue', .02)
        with at(.93, 2.71, 0, 90, -62): box((0, 0, 0), (1.5, .6, .08), 'dark', .02); cyl((-.42, .02, .04), (-.42, .02, .3), .03, 'steel', 7, b=0); cyl((-.42, .02, .28), (-.42, .02, .42), .08, 'red', 12); [cyl((.1 + k * .24, .02, .04), (.1 + k * .24, .02, .1), .08, ['yellow', 'red', 'white'][k], 12) for k in range(3)]
        with at(.4, 3.68, 0, 90, -13): box((0, 0, 0), (1.5, 1.45, .06), 'black', .03)
        with at(.445, 3.69, 0, 90, -13): screen(cell, 1.3, 1.24)
        with at(.74, 5.11, 0, 90): box((0, 0, 0), (1.5, .5, .04), 'black', .01)
        with at(.77, 5.11, 0, 90): screen(cell + 1, 1.44, .46)
        box((.97, 1.2, 0), (.05, 1.1, .8), 'dark', .03); [box((1.0, 1.35, z), (.03, .3, .16), 'red', .01) for z in (-.2, .2)]
        light((1.0, 3.6, 0), (1.2, 1.2), 'screen', 'left', 34, (1, -.1, 0))

def hopper():
    """A one-legged simulated runner on a treadmill: the Eureka-lite exhibit."""
    box((0, .25, 0), (5.2, .5, 1.9), 'dark', .06); box((0, .53, 0), (4.8, .06, 1.35), 'rubber', .01); [cyl((s * 2.4, .4, -.7), (s * 2.4, .4, .7), .17, 'steel', 16) for s in (-1, 1)]
    for s in (-1, 1): box((0, .55, s * .82), (5.0, .14, .14), 'yellow', .02)
    j = [(.3, .72), (-.35, .78), (.2, 1.75), (-.25, 2.85), (-.05, 4.0)]
    lathe((.45, .7, 0), (-.5, .78, 0), [(0, 0), (.1, .02), (.14, .12), (.14, .8), (.1, .93), (0, .95)], 'yellow', 14)
    for (a, b, r) in ((j[1], j[2], .11), (j[2], j[3], .14), (j[3], j[4], .19)):
        A, B = Vector((*a, 0)), Vector((*b, 0)); L = (B - A).length; lathe(A, B, [(0, -r), (r * .7, -r * .7), (r, 0), (r, L), (r * .7, L + r * .7), (0, L + r)], 'white' if r > .12 else 'steel', 16)
    for p in j[1:4]: cyl((p[0], p[1], -.24), (p[0], p[1], .24), .17, 'dark', 18)
    box((-2.2, 2.6, -.9), (.16, 5.2, .16), 'frame', .02); box((-1.1, 5.0, -.9), (2.4, .14, .14), 'frame', .02); tube([(-.05, 4.9, -.85), (-.05, 4.6, -.4), (-.05, 4.1, 0)], .03, 'black', 6)
    with at(1.9, 3.6, -1.15, -6): monitor(6, 1.9, 1.15, False); box((0, -1.7, -.2), (.12, 3, .12), 'frame', .02)
    light((0, 8.5, 1.5), (1.2, 1.2), 'cool', 'right', 210, (0, -1, -.15)); cyl((0, 8.9, 1.5), (0, 8.6, 1.5), .4, 'dark', 18, r2=.6); lamp((0, 8.58, 1.5), (.75, .03, .75), 'cool', 'right'); cyl((0, 8.9, 1.5), (0, 14, 1.5), .03, 'steel', 6, b=0)

def hydrant():
    lathe((0, 0, 0), (0, 3, 0), [(0, 0), (.55, 0), (.55, .12), (.36, .16), (.34, 1.35), (.46, 1.4), (.46, 1.52), (.36, 1.56), (.32, 1.78), (.16, 1.95), (.1, 1.97), (.1, 2.1), (0, 2.1)], 'red', 24)
    for s in (-1, 1): cyl((0, 1.0, 0), (s * .55, 1.0, 0), .16, 'red', 14); cyl((s * .5, 1.0, 0), (s * .62, 1.0, 0), .2, 'white', 8)
    cyl((0, .9, 0), (0, .9, .52), .2, 'red', 16); cyl((0, .9, .48), (0, .9, .62), .26, 'white', 8)

def detector():
    """Camera looking at the hydrant that the object-seeking robot found in simulation."""
    box((0, .1, 0), (4.6, .2, 3.4), 'dark', .05); lamp((0, .12, 1.715), (4.2, .04, .02), 'yellow', 'right')
    with at(-1.1, .2, 0): hydrant()
    with at(1.5, .2, .3):
        for i in range(3): a = i * 2 * math.pi / 3 + .4; cyl((0, 2.3, 0), (.75 * math.cos(a), 0, .75 * math.sin(a)), .04, 'dark', 7, b=0)
        with at(0, 2.5, 0, -82, 10): box((0, 0, 0), (.62, .42, .85), 'black', .05); cyl((0, 0, .4), (0, 0, .72), .17, 'dark', 18); cyl((0, 0, .7), (0, 0, .74), .14, 'blue', 18)
    with at(.2, 4.2, -1.5): monitor(7, 2.5, 1.5, False); [box((s * 1.0, -2.1, -.15), (.12, 3.8, .12), 'frame', .02) for s in (-1, 1)]

def rack():
    box((0, 2.7, 0), (1.7, 5.4, 1.8), 'black', .05)
    for i in range(11):
        y = .55 + i * .43; box((0, y, .9), (1.5, .36, .06), 'dark', .02); [box((-.6 + k * .09, y, .935), (.05, .2, .01), 'black', 0) for k in range(7)]
        for k in range(3): lamp((.35 + k * .13, y + .06, .94), (.05, .05, .01), 'screen' if (i + k) % 3 else 'yellow', 'far', 0, glow=1.2)

def cone(k=1):
    box((0, .04, 0), (.75, .08, .75), 'black', .02); lathe((0, .08, 0), (0, 2, 0), [(.29, 0), (.21, .4)], 'yellow', 18); lathe((0, .08, 0), (0, 2, 0), [(.211, .4), (.16, .65)], 'white', 18); lathe((0, .08, 0), (0, 2, 0), [(.161, .65), (.07, 1.1), (0, 1.12)], 'yellow', 18)

def pallet(n=2, seed=3):
    r = random.Random(seed)
    for i in range(5): box((-1.2 + i * .6, .42, 0), (.46, .06, 2.4), 'wood', .01)
    for z in (-1, 0, 1): box((0, .24, z), (2.9, .3, .3), 'wood', .01); box((0, .05, z), (2.9, .06, .3), 'wood', .01)
    for j in range(n):
        for i in range(2):
            with at(-.68 + i * 1.36, .45 + j * 1.05, r.uniform(-.1, .1), r.uniform(-5, 5)): crate((1.25, 1.0, 2.0 - j * .4), 'grey' if (i + j) % 2 else 'card')

def console():
    """Two standing panels that flank the turntable."""
    slab([(-.45, 0), (.45, 0), (.3, .12), (.12, 1.9), (-.12, 1.9), (-.3, .12)], -.16, .16, 'dark', .04)
    with at(0, 2.25, .08, 0, -24): box((0, 0, -.05), (1.5, .95, .09), 'black', .03); screen(3, 1.38, .83)

building(); ceiling_lights(); door(); crane()
with at(-13.2, 0, -7.5, 90): bench_electronics()
with at(-13.6, 0, 1.2, 90): shelves(5.2, 6.2, 1.6, 2)
with at(-8.9, 0, -17.6, 14): mars()
for i, (x, z, t) in enumerate(((-10.6, -28.6, 48), (-12.4, -26.4, 58))):
    with at(x, 0, z, t): arcade(4)
with at(8.7, 0, -14.2, -12): arm()
with at(8.2, 0, -28.4, -26): hopper()
with at(12.0, 0, -4.2, -62): detector()
with at(13.6, 0, 2.6, -90): shelves(5.5, 6.2, 1.6, 5)
with at(13.7, 0, 7.6, -90): rack()
with at(13.7, 0, 9.5, -90): rack()
with at(-13.3, 0, 7.2, 90): drawers(2.4, 2.8, 1.7, 6, 'red')
with at(-13.3, 0, 10.0, 90): drawers(2.4, 2.8, 1.7, 6, 'red')
with at(6, 0, 13.2, 180): bench(6)
with at(-5.5, 0, 12.6, 176): pallet(2, 4)
with at(-13, 0, -33.2, 12): pallet(3, 5)
with at(3.1, 0, -33.0, 8): pallet(1, 6)
for x, z in ((-4.6, -10.4), (4.9, -20.6), (-3.8, -24.8), (5.1, -9.2)):
    with at(x, 0, z, x * 20): cone()
with at(5.4, 0, -2.4, -48): console()
light((0, 8, -30), (6, 1), 'cool', 'far', 240, (0, -.5, -1))         # washes the door
light((9.6, 9.5, -1.6), (1.4, 1.4), 'cool', 'right', 210, (.25, -1, -.3)); cyl((9.6, 9.8, -1.6), (9.6, 9.55, -1.6), .5, 'dark', 20, r2=.72); cyl((9.6, 9.8, -1.6), (9.6, 14, -1.6), .03, 'steel', 6, b=0); lamp((9.6, 9.53, -1.6), (.9, .03, .9), 'cool', 'right')
light((-7.4, 9.5, -23.6), (1.4, 1.4), 'cool', 'left', 190, (-.4, -1, -.4)); cyl((-7.4, 9.8, -23.6), (-7.4, 9.55, -23.6), .5, 'dark', 20, r2=.72); cyl((-7.4, 9.8, -23.6), (-7.4, 14, -23.6), .03, 'steel', 6, b=0); lamp((-7.4, 9.53, -23.6), (.9, .03, .9), 'cool', 'left')

# ---------------------------------------------------------------- Blender scene, unwrap and bake
for c in list(bpy.data.objects): bpy.data.objects.remove(c)
scene = bpy.context.scene
objs = {p.name: p.object() for p in (lab, floor, lamps, screens, glass)}
print({k: len(o.data.polygons) for k, o in objs.items()}, flush=True)
bm = bmesh.new(); bm.from_mesh(objs['lab'].data); bad = 0
bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges); bm.to_mesh(objs['lab'].data)

mat = bpy.data.materials.new('lab'); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear()
out, dif, att, tex = (nt.nodes.new(t) for t in ('ShaderNodeOutputMaterial', 'ShaderNodeBsdfDiffuse', 'ShaderNodeVertexColor', 'ShaderNodeTexImage'))
att.layer_name = 'Color'; nt.links.new(att.outputs[0], dif.inputs[0]); nt.links.new(dif.outputs[0], out.inputs[0]); nt.nodes.active = tex
objs['lab'].data.materials.append(mat); fm = mat.copy(); objs['floor'].data.materials.append(fm)
ftex = next(n for n in fm.node_tree.nodes if n.type == 'TEX_IMAGE'); fm.node_tree.nodes.active = ftex
for o in ('lamps', 'screens', 'glass'): objs[o].visible_shadow = objs[o].visible_diffuse = objs[o].visible_glossy = objs[o].visible_transmission = False

def add_lights(group):
    made = []
    for p, d, size, tint, g, power, axis in lights:
        if GROUP[g] != group and group is not None: continue
        L = bpy.data.lights.new('l', 'AREA'); L.shape = 'RECTANGLE'; L.energy = power; L.color = TINT[tint] if group is None or group >= 3 else (1, 1, 1)
        L.size, L.size_y = max(size[1], .05), max(size[0], .05)
        o = bpy.data.objects.new('l', L); scene.collection.objects.link(o)
        z = -d; x = axis if axis is not None and abs(axis.dot(z)) < .5 else z.orthogonal().normalized(); x = (x - z * x.dot(z)).normalized(); y = z.cross(x)
        o.matrix_world = Matrix.Translation(p + d * .04) @ Matrix((x, y, z)).transposed().to_4x4(); made.append(o)
    return made

scene.render.engine = 'CYCLES'; cy = scene.cycles; cy.device = 'CPU'; cy.max_bounces = 5; cy.diffuse_bounces = 5; cy.use_adaptive_sampling = True
world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True; world.node_tree.nodes['Background'].inputs[1].default_value = 0

if PREVIEW:
    add_lights(None); cy.samples = 24; cy.use_denoising = True
    scene.view_settings.view_transform = 'AgX'; scene.render.resolution_x, scene.render.resolution_y = 1280, 720
    objs['glass'].hide_render = True
    pick = int(sys.argv[sys.argv.index('--camera') + 1]) if '--camera' in sys.argv else None
    for i, (f, t, fov) in enumerate((((2.5, 1.7, 8.6), (0, 1.6, 0), 42), ((-4, 5, 9), (4, 2, -14), 60), ((6, 4, -4), (-9, 1.8, -17), 50), ((-3, 3.4, -5), (9, 2.6, -15), 50))):
        if pick not in (None, i): continue
        cam = bpy.data.cameras.new('c'); cam.lens_unit = 'FOV'; cam.angle = math.radians(fov); co = bpy.data.objects.new('c', cam); scene.collection.objects.link(co)
        P = SWAP @ Vector(f); co.location = P; co.rotation_euler = ((SWAP @ Vector(t)) - P).to_track_quat('-Z', 'Y').to_euler(); scene.camera = co
        scene.render.image_settings.file_format = 'JPEG'; scene.render.filepath = f'{OUT}/preview{i}.jpg'; bpy.ops.render.render(write_still=True)
    sys.exit()

def only(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
only(objs['lab']); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0, scale_to_bounds=False)
bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=.0009, shape_method='AABB')
bpy.ops.object.mode_set(mode='OBJECT'); print('unwrapped', flush=True)
for name in ('lamps', 'screens', 'glass'):
    m = bpy.data.materials.new(name); objs[name].data.materials.append(m)
bpy.ops.export_scene.gltf(filepath=f'{OUT}/lab.glb', export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_materials='PLACEHOLDER', export_lights=False)
print('exported', flush=True)

scene.render.bake.use_pass_direct = scene.render.bake.use_pass_indirect = True; scene.render.bake.use_pass_color = False; scene.render.bake.margin = 6
cy.samples = SAMPLES
for g in range(6):
    made = add_lights(g)
    for name, node, size in (('lab', tex, (SIZE, SIZE)), ('floor', ftex, (SIZE * 3 // 8, SIZE * 5 // 8))):
        img = bpy.data.images.new(f'{name}{g}', *size, float_buffer=True, is_data=True); node.image = img
        only(objs[name]); bpy.ops.object.bake(type='DIFFUSE'); a = np.empty(size[0] * size[1] * 4, np.float32); img.pixels.foreach_get(a)
        np.save(f'{OUT}/{name}_{g}.npy', a.reshape(size[1], size[0], 4)[:, :, :3]); bpy.data.images.remove(img)
    for o in made: bpy.data.objects.remove(o)
    print('baked', g, flush=True)
