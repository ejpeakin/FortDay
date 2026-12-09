#!/usr/bin/env python3
"""Packs the Gift Hour models into src/77h_gifthour_data.js (used by src/34g_gifthour.js):
  - Santa's sleigh (the uploaded "SLITTA BABBO.obj"): coloured per part (red body, gold trim and runners,
    dark red velvet seat), 4.6 m long, runners on y = 0, the front facing +x.
  - "Reindeer 3D" by soufiane oujihi (Sketchfab, CC BY 4.0): its colour texture as a 512 px JPEG, 1.6 m tall.
  - "Interesting Coin" by Jihambru (Sketchfab, CC BY 4.0): a gold coin 1 unit across, facing +z.

usage: PYTHONPATH=<folder with numpy, meshoptimizer, PIL> python3 tools/gifthour_model.py <sleigh.obj> <reindeer.glb> <coin.glb> <out.js>

Every mesh is thinned with meshoptimizer (the triangles left use original corners) and packed as int16 positions,
int8 normals, then uint16 texture coordinates or uint8 colours when it has them, then uint16 indices.
"""
import base64, io, json, struct, sys
import numpy as np
import meshoptimizer as mo
from PIL import Image

obj_path, deer_path, coin_path, out = sys.argv[1:5]

def simplify(P, F, tris):
    idx = F.reshape(-1).astype(np.uint32); dst = np.zeros_like(idx)
    n = mo.simplify(dst, idx, P.astype(np.float32), target_index_count=min(len(idx), tris * 3), target_error=0.05)
    used, remap = np.unique(dst[:n], return_inverse=True)
    return used, remap.reshape(-1, 3)

def pack(P, N, F, UV=None, C=None):
    """-> (meta, bytes): int16 pos, int8 normal, [uint16 uv | uint8 rgb], uint16 index"""
    s = float(np.abs(P).max()) / 32767 or 1
    b = bytearray()
    b += np.round(P / s).astype(np.int16).tobytes()
    Nn = N / np.maximum(1e-9, np.linalg.norm(N, axis=1, keepdims=True))
    b += np.round(Nn * 127).astype(np.int8).tobytes()
    if len(b) % 2: b += b'\0'
    meta = {'nv': len(P), 'nf': len(F), 's': s}
    if UV is not None: b += np.round(np.clip(UV, 0, 1) * 65535).astype(np.uint16).tobytes(); meta['uv'] = 1
    if C is not None:
        b += np.round(np.clip(C, 0, 1) * 255).astype(np.uint8).tobytes(); meta['col'] = 1
        if len(b) % 2: b += b'\0'
    b += F.astype(np.uint16).tobytes()
    while len(b) % 4: b += b'\0'
    return meta, bytes(b)

# ---------------------------------------------------------------- the sleigh
RED, GOLD, VELVET, BRASS = (0.72, 0.06, 0.08), (0.93, 0.70, 0.22), (0.42, 0.03, 0.07), (0.62, 0.45, 0.16)
def sleigh_colour(name):
    if name == 'SOFA': return VELVET
    if name.startswith('Loft.1_1') or name.startswith('Loft.1_3'): return GOLD        # the runners
    if name.startswith('Loft.') or name.startswith('Tappo_1_') or name.startswith('Tappo_2_'):
        return RED if name in ('Tappo_1_7', 'Tappo_2_7') else BRASS                    # the struts (and the body's side caps)
    if name.startswith('Stondatura'): return GOLD                                      # trim round the sides and the seat
    if name in ('Tappo_1', 'Tappo_2'): return VELVET                                    # the seat's ends
    return RED                                                                          # the body (Loft, Estrusione, Tappo)
V, VN, verts, keys, faces = [], [], [], {}, []
cur = None
for line in open(obj_path, errors='ignore'):
    t = line.split()
    if not t: continue
    if t[0] == 'v': V.append([float(x) for x in t[1:4]])
    elif t[0] == 'vn': VN.append([float(x) for x in t[1:4]])
    elif t[0] == 'o': cur = t[1]
    elif t[0] == 'f':
        col = sleigh_colour(cur); ids = []
        for c in t[1:]:
            p = c.split('/'); vi = int(p[0]); ni = int(p[2]) if len(p) > 2 and p[2] else 0
            vi = vi - 1 if vi > 0 else len(V) + vi; ni = (ni - 1 if ni > 0 else len(VN) + ni) if ni else -1
            k = (vi, ni, col)
            if k not in keys: keys[k] = len(verts); verts.append(k)
            ids.append(keys[k])
        for i in range(1, len(ids) - 1): faces.append((ids[0], ids[i], ids[i + 1]))
V = np.array(V); VN = np.array(VN)
P = V[[k[0] for k in verts]]
N = np.array([VN[k[1]] if k[1] >= 0 else (0, 1, 0) for k in verts]); C = np.array([k[2] for k in verts])
F = np.array(faces)
used, F = simplify(P, F, 9000); P, N, C = P[used], N[used], C[used]
lo, hi = P.min(0), P.max(0); k = 4.6 / (hi[0] - lo[0])
P = (P - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) * k
sleigh = pack(P, N, F, C=C)
print('sleigh', len(P), 'verts', len(F), 'tris, size', (P.max(0) - P.min(0)).round(2))

# ---------------------------------------------------------------- glb helpers
def glb(path):
    b = open(path, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; return json.loads(b[20:20 + jl]), b[20 + jl + 8:]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def read(j, BIN, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', dt.itemsize * n)
    raw = np.frombuffer(BIN, np.uint8, count=st * (a['count'] - 1) + dt.itemsize * n, offset=off)
    return np.ascontiguousarray(np.lib.stride_tricks.as_strided(raw, (a['count'], dt.itemsize * n), (st, 1))).view(dt).reshape(a['count'], n).astype(np.float64)
def world(j):
    """mesh index -> 4x4 world matrix"""
    out = {}
    def walk(i, M):
        n = j['nodes'][i]; L = np.array(n['matrix']).reshape(4, 4).T if 'matrix' in n else np.eye(4)
        if 'scale' in n: L = L @ np.diag(n['scale'] + [1])
        W = M @ L
        if 'mesh' in n: out[n['mesh']] = W
        for c in n.get('children', []): walk(c, W)
    for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.eye(4))
    return out
def meshdata(j, BIN, mi, W):
    p = j['meshes'][mi]['primitives'][0]; a = p['attributes']
    P = read(j, BIN, a['POSITION']); N = read(j, BIN, a['NORMAL']); F = read(j, BIN, p['indices']).reshape(-1, 3).astype(np.int64)
    UV = read(j, BIN, a['TEXCOORD_0']) if 'TEXCOORD_0' in a else None
    P = P @ W[:3, :3].T + W[:3, 3]; N = N @ W[:3, :3].T
    return P, N, F, UV

# ---------------------------------------------------------------- the reindeer
j, BIN = glb(deer_path); W = world(j)
P, N, F, UV = meshdata(j, BIN, 0, W[0])
used, F = simplify(P, F, 6000); P, N, UV = P[used], N[used], UV[used]
lo, hi = P.min(0), P.max(0); k = 1.6 / (hi[1] - lo[1])
P = (P - [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]) * k
deer = pack(P, N, F, UV=UV)
print('reindeer', len(P), 'verts', len(F), 'tris, size', (P.max(0) - P.min(0)).round(2))
ti = j['materials'][0]['extensions']['KHR_materials_pbrSpecularGlossiness']['diffuseTexture']['index']
im = j['images'][j['textures'][ti]['source']]; v = j['bufferViews'][im['bufferView']]
img = Image.open(io.BytesIO(BIN[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB').resize((512, 512), Image.LANCZOS)
jb = io.BytesIO(); img.save(jb, 'JPEG', quality=84); deer_tex = base64.b64encode(jb.getvalue()).decode()

# ---------------------------------------------------------------- the coin
j, BIN = glb(coin_path); W = world(j)
Ps, Ns, Fs = [], [], []; base = 0
for mi in range(len(j['meshes'])):
    P, N, F, _ = meshdata(j, BIN, mi, W[mi])
    # its triangles don't share corners: join corners at the same place first, or nothing can be thinned
    _, first, inv = np.unique(np.round(P, 5), axis=0, return_index=True, return_inverse=True)
    P, F = P[first], inv.reshape(-1)[F]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    used, F = simplify(P, F, 900); P = P[used]
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P)
    for c in range(3): np.add.at(N, F[:, c], fn)
    Ps.append(P); Ns.append(N); Fs.append(F + base); base += len(P)
P, N, F = np.concatenate(Ps), np.concatenate(Ns), np.concatenate(Fs)
lo, hi = P.min(0), P.max(0); c = (lo + hi) / 2; ext = hi - lo
thin = int(np.argmin(ext))   # turn it so it faces +z
order = [i for i in range(3) if i != thin] + [thin]
P = (P - c)[:, order]; N = N[:, order]
P /= max(np.ptp(P[:, 0]), np.ptp(P[:, 1]))
coin = pack(P, N, F)
print('coin', len(P), 'verts', len(F), 'tris, size', (P.max(0) - P.min(0)).round(3))

blob = b''; meta = {}
for name, (m, b) in (('sleigh', sleigh), ('deer', deer), ('coin', coin)):
    m['o'] = len(blob); meta[name] = m; blob += b
js = ('// Gift Hour models, packed by tools/gifthour_model.py: Santa\'s sleigh, "Reindeer 3D" by soufiane oujihi (CC BY 4.0) and\n'
      '// "Interesting Coin" by Jihambru (CC BY 4.0), both credited in Settings. Used by src/34g_gifthour.js.\n'
      'const GIFTHOUR_MODEL = ' + json.dumps(meta) + ';\n'
      "const GIFTHOUR_B64 = '" + base64.b64encode(blob).decode() + "';\n"
      "const GIFTHOUR_DEER_TEX = '" + deer_tex + "';\n")
open(out, 'w').write(js)
print('wrote', out, len(js), 'bytes')
