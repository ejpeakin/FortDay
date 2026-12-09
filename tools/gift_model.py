#!/usr/bin/env python3
"""Packs "Gift Box" by MaX3Dd (Sketchfab, CC BY 4.0) into src/77e_gift_data.js for the Christmas chests.

usage: python3 tools/gift_model.py <gift_box.glb> <out.js>

The model is one piece, so it is cut at the lid's bottom edge into a box and a lid (triangles that cross
the cut are split). It is stood up (y up), centred, and scaled so the box is about chest sized.
The lid is stored relative to its hinge (the back top edge of the box), like the other chests.
Packed: int16 positions, int8 normals, uint16 texture coordinates, uint16 indices; base colour texture as a 512 px JPEG.
"""
import base64, io, json, struct, sys
import numpy as np
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
b = open(src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); BIN = b[20 + jl + 8:]

def acc(k):
    a = j['accessors'][k]; bv = j['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    dt = np.dtype({5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]); w = n * dt.itemsize
    st = bv.get('byteStride') or w; o = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    raw = np.frombuffer(BIN, np.uint8, count=st * (a['count'] - 1) + w, offset=o)
    return np.stack([raw[i * st:i * st + w].view(dt) for i in range(a['count'])]).reshape(-1, n).astype(np.float64)

p = j['meshes'][0]['primitives'][0]
P = acc(p['attributes']['POSITION']); N = acc(p['attributes']['NORMAL']); U = acc(p['attributes']['TEXCOORD_0'])
F = acc(p['indices']).reshape(-1, 3).astype(int)
# model space is z up: stand it up (x, y, z) -> (x, z, -y)
P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1); N = np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1)
CUT = 11.7   # the lid's bottom edge

verts = [list(P[i]) + list(N[i]) + list(U[i]) for i in range(len(P))]
def lerp_v(a, c):
    va, vc = verts[a], verts[c]; t = (CUT - va[1]) / (vc[1] - va[1])
    v = [va[k] + (vc[k] - va[k]) * t for k in range(8)]; v[1] = CUT; verts.append(v); return len(verts) - 1
parts = {'base': [], 'lid': []}
cache = {}
def cutv(a, c):
    k = (min(a, c), max(a, c))
    if k not in cache: cache[k] = lerp_v(a, c)
    return cache[k]
for tri in F:
    up = [verts[i][1] > CUT for i in tri]
    if all(up): parts['lid'].append(list(tri)); continue
    if not any(up): parts['base'].append(list(tri)); continue
    # split: rotate so the odd one out is first
    odd = [i for i in range(3) if up[i] != (sum(up) >= 2)][0]
    a, c1, c2 = tri[odd], tri[(odd + 1) % 3], tri[(odd + 2) % 3]
    m1, m2 = cutv(a, c1), cutv(a, c2)
    lone, pair = ('lid', 'base') if up[odd] else ('base', 'lid')
    parts[lone].append([a, m1, m2]); parts[pair].append([m1, c1, c2]); parts[pair].append([m1, c2, m2])

V = np.array(verts)
lo, hi = V[:, :3].min(0), V[:, :3].max(0); cx, cz = (lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2
S = 0.05
V[:, 0] = (V[:, 0] - cx) * S; V[:, 1] = (V[:, 1] - lo[1]) * S; V[:, 2] = (V[:, 2] - cz) * S
H = (CUT - lo[1]) * S; D = (hi[2] - lo[2]) * S; Wd = (hi[0] - lo[0]) * S
meta = {'h': round(H, 4), 'd': round(D, 4), 'w': round(Wd, 4)}
blob = b''
for name in ('base', 'lid'):
    T = np.array(parts[name]); used = np.unique(T); remap = -np.ones(len(V), int); remap[used] = np.arange(len(used))
    Q = V[used].copy(); T = remap[T]
    if name == 'lid': Q[:, 1] -= H; Q[:, 2] += D / 2    # hinge space: the back top edge of the box
    pq = np.abs(Q[:, :3]).max(); s = pq / 32767
    nn = Q[:, 3:6] / np.maximum(np.linalg.norm(Q[:, 3:6], axis=1, keepdims=True), 1e-9)
    chunk = np.round(Q[:, :3] / s).astype(np.int16).tobytes() + np.round(nn * 127).astype(np.int8).tobytes()
    if len(chunk) % 2: chunk += b'\0'
    chunk += np.round(np.clip(Q[:, 6:8], 0, 1) * 65535).astype(np.uint16).tobytes() + T.astype(np.uint16).tobytes()
    if len(chunk) % 4: chunk += b'\0' * (4 - len(chunk) % 4)
    meta[name] = {'nv': len(Q), 'nf': len(T), 's': s, 'o': len(blob)}; blob += chunk

im = j['images'][j['textures'][j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]
bv = j['bufferViews'][im['bufferView']]; o = bv.get('byteOffset', 0)
img = Image.open(io.BytesIO(BIN[o:o + bv['byteLength']])).convert('RGB').resize((512, 512), Image.LANCZOS)
jb = io.BytesIO(); img.save(jb, 'JPEG', quality=84)
with open(out, 'w') as f:
    f.write('// "Gift Box" by MaX3Dd (CC BY 4.0), packed by tools/gift_model.py: the Christmas chests (src/34d_giftchest.js)\n')
    f.write('const GIFT_MODEL = ' + json.dumps(meta) + ';\n')
    f.write("const GIFT_B64 = '" + base64.b64encode(blob).decode() + "';\n")
    f.write("const GIFT_TEX = '" + base64.b64encode(jb.getvalue()).decode() + "';\n")
print(meta, 'bytes', len(blob), 'tex', len(jb.getvalue()))
