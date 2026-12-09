#!/usr/bin/env python3
"""Turn the uploaded Christmas stocking (a GLB) into the Christmas Stocking back bling (src/34b_stocking.js).

The model: "Christmas Stocking" by Duznot, https://sketchfab.com/3d-models/christmas-stocking-b42b0ebf61cc436e88f8cfdebc3b463e
licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: stood upright, resized, texture made smaller.
The credit is shown at the bottom of Settings.

It keeps the mesh as it is (positions, normals, texture coordinates, triangles), turns it so it hangs upright with its
opening at the top, scales it to 1 metre tall, and packs it as base64 (int16 positions, int8 normals, uint16 texture
coordinates, uint16 corners) with its colour picture as a small JPEG.

usage: python3 tools/stocking_model.py <christmas_stocking.glb> <out.js>
"""
import base64, io, json, struct, sys
import numpy as np
from PIL import Image

src, out = sys.argv[1:3]
b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); BIN = 20 + n + 8
CT = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; o = BIN + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    k = NC[a['type']]; dt = np.dtype(CT[a['componentType']]); stride = bv.get('byteStride', k * dt.itemsize)
    raw = np.frombuffer(b, np.uint8, count=stride * (a['count'] - 1) + k * dt.itemsize, offset=o)
    return np.stack([np.frombuffer(raw[r * stride: r * stride + k * dt.itemsize].tobytes(), dt) for r in range(a['count'])]).astype(float) if stride != k * dt.itemsize else np.frombuffer(b, dt, count=a['count'] * k, offset=o).reshape(-1, k).astype(float)

p = j['meshes'][0]['primitives'][0]
P, N, U, F = acc(p['attributes']['POSITION']), acc(p['attributes']['NORMAL']), acc(p['attributes']['TEXCOORD_0']), acc(p['indices']).astype(np.int64).reshape(-1, 3)
# the file stands it along +z: turn it upright (z becomes up), then 1 metre tall, centred, top at y = 0.5
rot = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
P, N = rot(P), rot(N)
P -= (P.min(0) + P.max(0)) / 2; P /= np.ptp(P[:, 1])
img = j['images'][j['textures'][j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]
bv = j['bufferViews'][img['bufferView']]; pic = Image.open(io.BytesIO(b[BIN + bv.get('byteOffset', 0): BIN + bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGB').resize((256, 256), Image.LANCZOS)
buf = io.BytesIO(); pic.save(buf, 'JPEG', quality=82, optimize=True)
s = float(np.abs(P).max()) / 32000; assert U.min() >= -1e-6 and U.max() <= 1 + 1e-6 and len(P) < 65536
blob = np.round(P / s).astype(np.int16).tobytes() + np.clip(np.round(N * 127), -127, 127).astype(np.int8).tobytes()
if len(blob) % 2: blob += b'\0'
blob += np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16).tobytes() + F.astype(np.uint16).tobytes()
js = ('// The Christmas Stocking back bling: "Christmas Stocking" by Duznot (sketchfab.com), CC BY 4.0, credited in Settings.\n'
      '// Made by tools/stocking_model.py. Don\'t edit by hand. STOCKING_MODEL: vertex and triangle counts, position scale;\n'
      '// STOCKING_B64: int16 positions, int8 normals, uint16 texture coordinates, uint16 corners; STOCKING_TEX: its colours (JPEG).\n'
      f'const STOCKING_MODEL = {json.dumps(dict(nv=len(P), nf=len(F), s=s))};\n'
      f"const STOCKING_B64 = '{base64.b64encode(blob).decode()}';\n"
      f"const STOCKING_TEX = '{base64.b64encode(buf.getvalue()).decode()}';\n")
open(out, 'w').write(js); print('verts', len(P), 'tris', len(F), 'bytes', len(js), 'size', np.ptp(P, 0).round(3))
