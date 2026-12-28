"""Turns the output of build_lab.py into the files the page loads.

  python tools/pack_lab.py IN assets/lab        (needs numpy, pillow, oidn, tbb)
  npx @gltf-transform/cli meshopt IN/lab.glb assets/lab/lab.glb --level high

Each picture holds three lighting circuits, one per colour channel, stored as the square root of the light.
Circuits 0-2 (front, middle and far ceiling lights) go to *_a, circuits 3-5 (warm lamps, left and right exhibits) to *_b.
"""
import ctypes, glob, json, os, sys
import numpy as np
from PIL import Image

for so in glob.glob(os.path.join(sys.prefix, 'lib/libtbb.so.12')): ctypes.CDLL(so, ctypes.RTLD_GLOBAL)
import oidn

def denoise(img):
    dev = oidn.NewDevice(); oidn.CommitDevice(dev); f = oidn.NewFilter(dev, 'RTLightmap')
    img = np.ascontiguousarray(img, np.float32); out = np.zeros_like(img)
    oidn.SetSharedFilterImage(f, 'color', img, oidn.FORMAT_FLOAT3, img.shape[1], img.shape[0])
    oidn.SetSharedFilterImage(f, 'output', out, oidn.FORMAT_FLOAT3, img.shape[1], img.shape[0])
    oidn.CommitFilter(f); oidn.ExecuteFilter(f); print('  ', oidn.GetDeviceError(dev)); oidn.ReleaseFilter(f); oidn.ReleaseDevice(dev)
    return out

src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True); scale = {}
for name, q in (('lab', 82), ('floor', 88)):
    maps = [denoise(np.load(f'{src}/{name}_{g}.npy')).mean(2) for g in range(6)]
    for k, part in enumerate('ab'):
        chans = []
        for g in range(3):
            m = maps[k * 3 + g]; top = float(np.percentile(m[m > 1e-5], 99.7)); scale[f'{name}{k * 3 + g}'] = round(top, 4)
            chans.append(np.sqrt(np.clip(m / top, 0, 1)))
        Image.fromarray((np.stack(chans, 2)[::-1] * 255 + .5).astype(np.uint8)).save(f'{dst}/{name}_{part}.webp', quality=q, method=6)
json.dump(scale, open(f'{dst}/light.json', 'w')); print(scale)
