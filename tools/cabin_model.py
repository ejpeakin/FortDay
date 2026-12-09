#!/usr/bin/env python3
"""Packs "Log Cabin" by Ciolan-T. Sebastian (Sketchfab, CC BY 4.0) into src/77f_cabin_data.js: every house on the island.

usage: python3 tools/cabin_model.py <log_cabin.glb> <out.js>
needs numpy, Pillow and fast_simplification (pip install fast_simplification)

What it does:
- flattens the scene, turns it square to the axes (it is stored 32.25 degrees round) with the door on the +z gable end
- puts it in a unit frame: the outside of the log walls spans x and z -0.5..0.5, the floor top is y 0, heights in the same unit as x
- groups the parts by look: floor planks, logs, roof planks (each with its texture), a vertex-coloured trim group
  (window and door frames, steel chimney and lanterns, lamps) and the window glass
- thins the round logs and lamps out a little (near look) and a lot (far look)
- adds the snow: a thin cap over each side of the roof, ragged along its lower edge, and a little along the ridge
"""
import base64, io, json, struct, sys
import numpy as np
from PIL import Image
import fast_simplification as fs

src, out = sys.argv[1], sys.argv[2]
b = open(src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); BIN = b[20 + jl + 8:]

def acc(k):
    a = j['accessors'][k]; bv = j['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    dt = np.dtype({5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a['componentType']]); w = n * dt.itemsize
    st = bv.get('byteStride') or w; o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); cnt = a['count']
    raw = np.frombuffer(BIN, np.uint8, count=st * (cnt - 1) + w, offset=o)
    idx = np.arange(cnt)[:, None] * st + np.arange(w)[None, :]
    return raw[idx].copy().view(dt).reshape(cnt, n).astype(np.float64)

def nmat(n):
    if 'matrix' in n: return np.array(n['matrix']).reshape(4, 4).T
    M = np.eye(4)
    if 'scale' in n: M = np.diag(list(n['scale']) + [1]) @ M
    if 'rotation' in n:
        x, y, z, w = n['rotation']; R4 = np.eye(4)
        R4[:3, :3] = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
        M = R4 @ M
    if 'translation' in n: T = np.eye(4); T[:3, 3] = n['translation']; M = T @ M
    return M

parts = []
def walk(i, PM):
    n = j['nodes'][i]; M = PM @ nmat(n)
    if 'mesh' in n:
        for p in j['meshes'][n['mesh']]['primitives']:
            A = p['attributes']; pos = acc(A['POSITION']); nor = acc(A['NORMAL']); uv = acc(A['TEXCOORD_0']) if 'TEXCOORD_0' in A else np.zeros((len(pos), 2))
            F = acc(p['indices']).reshape(-1, 3).astype(int) if 'indices' in p else np.arange(len(pos)).reshape(-1, 3)
            pw = (M @ np.c_[pos, np.ones(len(pos))].T).T[:, :3]; nw = (np.linalg.inv(M[:3, :3]).T @ nor.T).T
            nw /= np.maximum(np.linalg.norm(nw, axis=1, keepdims=True), 1e-9)
            if np.linalg.det(M[:3, :3]) < 0: F = F[:, ::-1]
            parts.append(dict(mat=p.get('material', 0), P=pw, N=nw, U=uv, F=F, name=n.get('name', '')))
    for c in n.get('children', []): walk(c, M)
for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.eye(4))

# square to the axes
a = np.radians(32.25); ca, sa = np.cos(a), np.sin(a)
def rot(V): Q = V.copy(); Q[:, 0] = ca * V[:, 0] - sa * V[:, 2]; Q[:, 2] = sa * V[:, 0] + ca * V[:, 2]; return Q
for p in parts: p['P'] = rot(p['P']); p['N'] = rot(p['N'])
# unit frame from the floor planks (the inside of the walls) plus the wall thickness
fl = np.vstack([p['P'] for p in parts if p['mat'] == 0])
lg = np.vstack([p['P'] for p in parts if p['mat'] == 1])
unit = lg[:, 0].max() - lg[:, 0].min()                   # the logs' full width
WALL = 0.07 * unit                                        # log wall thickness past the floor's edge
ix0, ix1, iz0, iz1 = fl[:, 0].min(), fl[:, 0].max(), fl[:, 2].min(), fl[:, 2].max()
ox0, ox1, oz0, oz1 = ix0 - WALL, ix1 + WALL, iz0 - WALL, iz1 + WALL
SX, SZ = ox1 - ox0, oz1 - oz0; cx, cz = (ox0 + ox1) / 2, (oz0 + oz1) / 2; y0 = fl[:, 1].max()
for p in parts:
    P = p['P']; P[:, 0] = (P[:, 0] - cx) / SX; P[:, 2] = (P[:, 2] - cz) / SZ; P[:, 1] = (P[:, 1] - y0) / SX
    N = p['N']; N[:, 0] /= SX; N[:, 2] /= SZ; N[:, 1] /= SX; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
# door on +z? (the door frame is the dark part nearest a z edge, low down)
allP = np.vstack([p['P'] for p in parts])
print('bounds', allP.min(0).round(3), allP.max(0).round(3))

COL = {2: (0.23, 0.15, 0.09), 4: (0.25, 0.25, 0.27), 6: (0.34, 0.34, 0.36), 7: (1.0, 0.86, 0.5)}   # trim colours: dark oak, steel, polished steel, lamp glow
GROUP = {0: 'floor', 1: 'logs', 3: 'roof', 2: 'trim', 4: 'trim', 6: 'trim', 7: 'trim', 5: 'glass'}

def simplify(P, F, keep):
    """thin a part out to about keep of its triangles; attributes come from the nearest original vertex"""
    if len(F) < 40 or keep >= 1: return np.arange(len(P)), P, F
    tgt = max(12, int(len(F) * keep))
    try: P2, F2 = fs.simplify(P.astype(np.float32), F.astype(np.int32), target_count=tgt, agg=7)
    except Exception: return np.arange(len(P)), P, F
    if len(F2) == 0: return np.arange(len(P)), P, F
    d = ((P2[:, None, :] - P[None, :, :]) ** 2).sum(-1); near = d.argmin(1)
    return near, P2.astype(np.float64), F2

def build(keepfn):
    G = {}
    for p in parts:
        g = GROUP[p['mat']]; keep = keepfn(p)
        if keep <= 0: continue
        near, P, F = simplify(p['P'], p['F'], keep)
        N = p['N'][near]; U = p['U'][near]
        C = np.tile(COL.get(p['mat'], (1, 1, 1)), (len(P), 1))
        L = G.setdefault(g, {'P': [], 'N': [], 'U': [], 'C': [], 'F': [], 'n': 0})
        L['P'].append(P); L['N'].append(N); L['U'].append(U); L['C'].append(C); L['F'].append(F + L['n']); L['n'] += len(P)
    return {k: {a: np.vstack(v[a]) for a in 'PNUCF'} for k, v in G.items()}

def size(p): return np.linalg.norm(p['P'].max(0) - p['P'].min(0))
near_look = build(lambda p: 0.3 if p['mat'] == 1 else 0.15 if p['mat'] == 7 else 0.25 if len(p['F']) > 150 else 1)
# far away: the logs thinned right down, no small bits (lanterns, hinges, the lamp inside), no glass
far_look = build(lambda p: 0 if p['mat'] in (5, 7) or (p['mat'] != 3 and size(p) < 0.12) else 0.08 if p['mat'] == 1 else 0.2 if len(p['F']) > 40 else 1)

# ---- the snow: fit each roof side as a plane from the roof planks' top surface
roof = near_look['roof']['P']
ridge_y = roof[:, 1].max()
def side_plane(sgn):
    Q = roof[(roof[:, 0] * sgn) > 0.02]; xs = np.abs(Q[:, 0])
    bins = np.linspace(xs.min(), xs.max(), 24); top = []
    for k in range(len(bins) - 1):
        m = (xs >= bins[k]) & (xs < bins[k + 1])
        if m.any(): top.append(((bins[k] + bins[k + 1]) / 2, Q[m, 1].max()))
    top = np.array(top); slope, icpt = np.polyfit(top[:, 0], top[:, 1], 1)
    return slope, icpt, xs.max(), Q[:, 2].min(), Q[:, 2].max()
rng = np.random.default_rng(7)
SP, SF = [], []
def snow_side(sgn):
    slope, icpt, xmax, zmin, zmax = side_plane(sgn)
    nz, nx = 28, 8; lift, thick = 0.012, 0.018
    zs = np.linspace(zmin + 0.01, zmax - 0.01, nz)
    reach = xmax * (0.4 + 0.08 * np.sin(np.linspace(0, 9, nz)) + rng.uniform(-0.05, 0.05, nz))   # a little: the top part of the roof, ragged lower edge
    base = len(SP) and sum(len(s) for s in SP)
    top, bot = [], []
    for i, z in enumerate(zs):
        for k in range(nx + 1):
            x = 0.004 + (reach[i] - 0.004) * k / nx; y = slope * x + icpt + lift
            t = thick * (1 - (k / nx) ** 3) + 0.003                                                    # thinner toward the edge
            top.append((sgn * x, y + t, z)); bot.append((sgn * x, y, z))
    V = np.array(top + bot); n = len(top); F = []
    idx = lambda i, k: i * (nx + 1) + k
    for i in range(nz - 1):
        for k in range(nx):
            a_, b_, c_, d_ = idx(i, k), idx(i + 1, k), idx(i + 1, k + 1), idx(i, k + 1)
            F += [(a_, b_, c_), (a_, c_, d_)]
    for i in range(nz - 1):   # the ragged edge
        a_, b_ = idx(i, nx), idx(i + 1, nx); F += [(a_, b_, b_ + n), (a_, b_ + n, a_ + n)]
    F = np.array(F)
    if sgn < 0: F = F[:, ::-1]
    SP.append(V); SF.append(F + base)
snow_side(1); snow_side(-1)
SV = np.vstack(SP); SFa = np.vstack(SF)
# normals for the snow (straight up-ish; it is lit like a soft cap)
SN = np.zeros_like(SV); SN[:, 1] = 1
snow = {'P': SV, 'N': SN, 'U': np.zeros((len(SV), 2)), 'C': np.ones((len(SV), 3)), 'F': SFa}

def pack(G, attrs):
    blob = b''; meta = {}
    for name, g in G.items():
        P, N, U, C, F = g['P'], g['N'], g['U'], g['C'], g['F']
        s = np.abs(P).max() / 32767; o = len(blob)
        ch = np.round(P / s).astype(np.int16).tobytes() + np.round(np.clip(N, -1, 1) * 127).astype(np.int8).tobytes()
        if len(ch) % 2: ch += b'\0'
        um = U.min(0) if len(U) else np.zeros(2); ur = np.maximum(U.max(0) - um, 1e-6)
        if 'U' in attrs[name]: ch += np.round((U - um) / ur * 65535).astype(np.uint16).tobytes()
        if 'C' in attrs[name]:
            ch += np.round(C * 255).astype(np.uint8).tobytes()
            if len(ch) % 2: ch += b'\0'
        ch += F.astype(np.uint16 if len(P) < 65536 else np.uint32).tobytes()
        if len(ch) % 4: ch += b'\0' * (4 - len(ch) % 4)
        meta[name] = {'nv': len(P), 'nf': len(F), 's': s, 'o': o, 'um': um.round(5).tolist(), 'ur': ur.round(5).tolist(), 'a': attrs[name]}
        blob += ch
    return blob, meta

ATTR = {'floor': 'U', 'logs': 'U', 'roof': 'U', 'trim': 'C', 'glass': '', 'snow': ''}
blob = b''; meta = {}
for look, G in (('near', dict(near_look, snow=snow)), ('far', dict(far_look, snow=snow))):
    bl, m = pack(G, ATTR)
    for k in m: m[k]['o'] += len(blob)
    blob += bl; meta[look] = m
    print(look, {k: v['nf'] for k, v in m.items()}, 'tris', sum(v['nf'] for v in m.values()))

# where things are, for the walls you bump into
D = np.vstack([p['P'] for p in parts if p['name'].split('_')[0] in ('Object095', 'Object097', 'Object099', 'Object101')])   # the door frame
LG = np.vstack([p['P'] for p in parts if p['mat'] == 1]); eaves = LG[np.abs(LG[:, 0]) > 0.42, 1].max()   # top of the side walls
meta['door'] = {'x0': round(D[:, 0].min(), 4), 'x1': round(D[:, 0].max(), 4), 'top': round(D[:, 1].max(), 4)}
meta['eaves'] = round(eaves, 4); meta['ridge'] = round(ridge_y, 4)
sl, ic, xm, z0_, z1_ = side_plane(1); meta['roofSide'] = {'slope': round(sl, 4), 'y0': round(ic, 4), 'x': round(xm, 4), 'z0': round(z0_, 4), 'z1': round(z1_, 4)}
meta['base'] = round(allP[:, 1].min(), 4)

texs = []
for mi in (0, 1, 3):
    ti = j['materials'][mi]['pbrMetallicRoughness']['baseColorTexture']['index']; im = j['images'][j['textures'][ti]['source']]
    bv = j['bufferViews'][im['bufferView']]; o = bv.get('byteOffset', 0)
    I = Image.open(io.BytesIO(BIN[o:o + bv['byteLength']])).convert('RGB').resize((256, 256), Image.LANCZOS)
    jb = io.BytesIO(); I.save(jb, 'JPEG', quality=80); texs.append(base64.b64encode(jb.getvalue()).decode())

with open(out, 'w') as f:
    f.write('// "Log Cabin" by Ciolan-T. Sebastian (CC BY 4.0), packed by tools/cabin_model.py: every house on the island (src/34e_cabins.js)\n')
    f.write('const CABIN_MODEL = ' + json.dumps(meta) + ';\n')
    f.write("const CABIN_B64 = '" + base64.b64encode(blob).decode() + "';\n")
    f.write('const CABIN_TEX = ' + json.dumps({'floor': texs[0], 'logs': texs[1], 'roof': texs[2]}) + ';\n')
print(json.dumps({k: meta[k] for k in ('door', 'eaves', 'ridge', 'roofSide', 'base')}), 'bytes', len(blob))
