#!/usr/bin/env python3
"""Makes the Sky Coach's bus (assets/skybus.glb) from the uploaded coach bus (bus.obj, made in Wings 3D, no colours).

usage: python3 tools/skybus_model.py <bus.obj> <out.glb>

The model has one blank material, so this paints it face by face from where each face sits and which way it points:
Sky Coach blue body with a cream stripe where a face sits under the windows, a dark blue skirt, dark windows all round (the windscreen and
the back window too), a white roof with grey hatches, black tyres with silver hubs, dark mirrors, warm headlights and
red tail lights. It is turned to face +z (the way the bus flies), scaled to 11 m long and centred on the old bus's place
under the airship (src/85_match.js, SkyBus). Every face keeps its own flat normal, for the game's low-poly look.
"""
import json, struct, sys
import numpy as np

src, out = sys.argv[1], sys.argv[2]
V = []; F = []
for ln in open(src):
    if ln.startswith('v '): V.append([float(x) for x in ln.split()[1:4]])
    elif ln.startswith('f '): F.append([int(t.split('/')[0]) - 1 for t in ln.split()[1:]])
V = np.array(V)
WHEELS = [(-2.463, 0.393), (2.163, 0.393)]; WR = 0.393   # (wheel centres along the bus and their height, from the file)
hexc = lambda h: [(h >> 16 & 255), (h >> 8 & 255), (h & 255)]
BLUE, STRIPE, SKIRT, GLASS, ROOF, HATCH, TYRE, HUB, MIRROR, HEAD, TAIL, UNDER = (hexc(h) for h in (
    0x2a6fe0, 0xfff1d6, 0x163a8a, 0x1d2a3a, 0xf4f6fb, 0xc9d0dc, 0x18181c, 0xc8ccd4, 0x22222a, 0xfff3c4, 0xff3040, 0x1a1d24))

def paint(c, n):
    x, y, z = c; ax = abs(z)
    for wx, wy in WHEELS:
        d = np.hypot(x - wx, y - wy)
        if ax > 0.75 and d < WR + 0.04: return HUB if d < 0.2 and ax > 0.95 else TYRE
    if x > 4.0 and ax > 1.15: return MIRROR
    if n[1] < -0.7: return UNDER
    if x > 3.7 and n[0] > 0.4 and 0.95 < y < 2.12: return GLASS
    if x < -3.7 and n[0] < -0.4 and 1.25 < y < 2.06: return GLASS
    if abs(n[2]) > 0.6 and 1.22 < y < 2.06 and -3.85 < x < 3.85: return GLASS
    if x > 3.9 and n[0] > 0.5 and 0.3 < y < 0.62 and ax > 0.7: return HEAD
    if x < -3.85 and n[0] < -0.5 and 0.35 < y < 0.9 and ax > 0.85: return TAIL
    if y > 2.2: return HATCH
    if y > 2.1: return ROOF
    if 0.94 <= y < 1.22: return STRIPE
    if y < 0.45: return SKIRT
    return BLUE

L = V[:, 0].max() - V[:, 0].min(); K = 11.0 / L; XM = (V[:, 0].max() + V[:, 0].min()) / 2
def place(p): return [-p[2] * K, p[1] * K - 1.55, (p[0] - XM) * K]   # (front +x -> +z, 11 m long, wheels' bottom at -1.55)
pos, nor, col = [], [], []
for f in F:
    for k in range(1, len(f) - 1):
        tri = [V[f[0]], V[f[k]], V[f[k + 1]]]
        n = np.cross(tri[1] - tri[0], tri[2] - tri[0]); ln = np.linalg.norm(n)
        if ln < 1e-12: continue
        n /= ln; c = paint(np.mean(tri, 0), n); gn = [-n[2], n[1], n[0]]
        for p in tri: pos.append(place(p)); nor.append(gn); col.append(c)
pos = np.array(pos, np.float32); nor = np.array(nor, np.float32); col = np.array(col, np.uint8)
print('triangles', len(pos) // 3, 'size', (pos.max(0) - pos.min(0)).round(2))

blob = bytearray(); views = []; accs = []
def acc(arr, ctype, typ, norm=False, mm=False):
    while len(blob) % 4: blob.append(0)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': arr.nbytes, 'target': 34962}); blob.extend(arr.tobytes())
    a = {'bufferView': len(views) - 1, 'componentType': ctype, 'count': len(arr), 'type': typ}
    if norm: a['normalized'] = True
    if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    accs.append(a); return len(accs) - 1
col4 = np.concatenate([col, np.full((len(col), 1), 255, np.uint8)], 1)   # (4 bytes a corner keeps the data lined up)
attrs = {'POSITION': acc(pos, 5126, 'VEC3', mm=True), 'NORMAL': acc(nor, 5126, 'VEC3'), 'COLOR_0': acc(col4, 5121, 'VEC4', norm=True)}
g = {'asset': {'version': '2.0', 'generator': 'FortDay tools/skybus_model.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': 'skybus', 'mesh': 0}],
     'meshes': [{'name': 'skybus', 'primitives': [{'attributes': attrs}]}], 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': 0}]}
while len(blob) % 4: blob.append(0)
g['buffers'][0]['byteLength'] = len(blob)
js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
open(out, 'wb').write(glb); print('wrote', out, len(glb), 'bytes')
