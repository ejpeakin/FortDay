#!/usr/bin/env python3
"""Packs "Candy Cane" by Juliana Mills (Sketchfab, CC BY 4.0) into src/77g_candycane_data.js: the Candy Cane Crusher harvest tool.

usage: python3 tools/candycane_model.py <candy_cane.glb> <out.js>

Laid out in harvest-tool space: the shaft runs along +z from the grip (z 0 a little above the bottom end) to the
hook, which curls over toward +y; about 1.05 m long. Base colour texture as a 256 px JPEG.
Packed: int16 positions, int8 normals, uint16 texture coordinates, uint16 indices.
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
    return raw[np.arange(a['count'])[:, None] * st + np.arange(w)[None, :]].copy().view(dt).reshape(-1, n).astype(np.float64)
p = j['meshes'][0]['primitives'][0]
P = acc(p['attributes']['POSITION']); N = acc(p['attributes']['NORMAL']); U = acc(p['attributes']['TEXCOORD_0']); F = acc(p['indices']).reshape(-1, 3).astype(int)
# the two scene rotations cancel: the cane stands along y, its hook bends along x
ys = P[:, 1]; lo, hi = ys.min(), ys.max(); L = hi - lo
top = P[ys > hi - 0.2 * L]; bot = P[ys < lo + 0.3 * L]
hook_up = np.ptp(top[:, 0]) > np.ptp(bot[:, 0])            # the hook is the wide end
shaft_x = np.median(bot[:, 0]) if hook_up else np.median(top[:, 0])
sgn = 1 if hook_up else -1
hook_dir = np.sign(np.mean(top[:, 0] if hook_up else bot[:, 0]) - shaft_x) or 1
S = 1.05 / L
# tool space: z along the shaft (toward the hook), y the way the hook bends, x across
Q = np.stack([P[:, 2] * S, (P[:, 0] - shaft_x) * hook_dir * S, ((P[:, 1] - lo) if hook_up else (hi - P[:, 1])) * S - 0.12], 1)
Nn = np.stack([N[:, 2], N[:, 0] * hook_dir, N[:, 1] * sgn], 1); Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9)
if (hook_dir * sgn) < 0: F = F[:, ::-1]                  # a mirror flips the winding
s = np.abs(Q).max() / 32767
blob = np.round(Q / s).astype(np.int16).tobytes() + np.round(Nn * 127).astype(np.int8).tobytes()
if len(blob) % 2: blob += b'\0'
blob += np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16).tobytes() + F.astype(np.uint16).tobytes()
ti = j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']; im = j['images'][j['textures'][ti]['source']]
bv = j['bufferViews'][im['bufferView']]; o = bv.get('byteOffset', 0)
I = Image.open(io.BytesIO(BIN[o:o + bv['byteLength']])).convert('RGB').resize((256, 256), Image.LANCZOS); jb = io.BytesIO(); I.save(jb, 'JPEG', quality=85)
with open(out, 'w') as f:
    f.write('// "Candy Cane" by Juliana Mills (CC BY 4.0), packed by tools/candycane_model.py: the Candy Cane Crusher (src/34f_candycane.js)\n')
    f.write('const CANDYCANE_MODEL = ' + json.dumps({'nv': len(Q), 'nf': len(F), 's': s}) + ';\n')
    f.write("const CANDYCANE_B64 = '" + base64.b64encode(blob).decode() + "';\n")
    f.write("const CANDYCANE_TEX = '" + base64.b64encode(jb.getvalue()).decode() + "';\n")
print('verts', len(Q), 'tris', len(F), 'size', np.ptp(Q, 0).round(3), 'min', Q.min(0).round(3), 'hook_up', hook_up, 'dir', hook_dir)
