#!/usr/bin/env python3
"""Turn the uploaded pine tree (pine_tree.glb: "Pine_Tree" by JAdams on Sketchfab, CC BY 4.0) into the island's pine
(src/77i_pine_data.js).

What it does
  - reads every branch and the trunk with their node transforms, stands the tree on the ground at the origin and
    scales it to a game-sized height (metres)
  - branch cards: each branch is thinned to about half its triangles with meshoptimizer (the corners left are original
    ones, so the picture stays in place), so a pine costs about as much to draw as two oaks. They keep the needle picture with its see-through edges (brightened to sit with the island's oak),
    and the cards high in the tree use a copy of the picture with a dusting of snow. Their light comes from the trunk
    outwards and a little up, so the tree is lit softly like one cone of needles.
  - trunk: its own shape, wearing the oak's bark picture (already in the game), a little redder
  - packs it like src/77c_mapmodels_data.js: positions int16, normals int8, colours uint8, texture coordinates uint16
    (0..3), indices uint16; the needle picture and its snowy copy side by side as one PNG

usage: PYTHONPATH=<folder with numpy, meshoptimizer, PIL> python3 tools/pine_model.py <pine_tree.glb> <out.js>
"""
import base64, io, json, struct, sys
import numpy as np
import meshoptimizer as mo
from PIL import Image, ImageFilter

glb_path, out_path = sys.argv[1:3]
RNG = np.random.default_rng(11)
SNOW = np.array([0.95, 0.97, 1.0])
PINE_H = 13.0     # metres, before each tree's own random size (0.8 to 1.2 times)
TEX = 512         # the needle picture's size in the game

# ---------------------------------------------------------------- read the glb
b = open(glb_path, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]; G = json.loads(b[20:20 + jl]); BIN = 20 + jl + 8
CT = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

def acc(i):
    a = G['accessors'][i]; bv = G['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    off = BIN + bv.get('byteOffset', 0) + a.get('byteOffset', 0); stride = bv.get('byteStride', 0) or dt.itemsize * n
    raw = np.frombuffer(b, np.uint8, count=stride * (a['count'] - 1) + dt.itemsize * n, offset=off)
    return np.lib.stride_tricks.as_strided(raw, (a['count'], n * dt.itemsize), (stride, 1)).copy().view(dt).reshape(a['count'], n)

def local(n):
    if 'matrix' in n: return np.array(n['matrix'], float).reshape(4, 4).T
    M = np.eye(4)
    if 'scale' in n: M = np.diag(list(n['scale']) + [1]) @ M
    if 'rotation' in n:
        x, y, z, w = n['rotation']
        R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
        R4 = np.eye(4); R4[:3, :3] = R; M = R4 @ M
    if 'translation' in n: T = np.eye(4); T[:3, 3] = n['translation']; M = T @ M
    return M

parts = {0: [], 1: []}     # material 0: branch cards, 1: trunk
def walk(i, P):
    n = G['nodes'][i]; M = P @ local(n)
    if 'mesh' in n:
        for p in G['meshes'][n['mesh']]['primitives']:
            pos = acc(p['attributes']['POSITION']).astype(float); nor = acc(p['attributes']['NORMAL']).astype(float); uv = acc(p['attributes']['TEXCOORD_0']).astype(float)
            idx = acc(p['indices']).reshape(-1, 3).astype(np.int64)
            pos = pos @ M[:3, :3].T + M[:3, 3]; N3 = np.linalg.inv(M[:3, :3]).T; nor = nor @ N3.T; nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
            if np.linalg.det(M[:3, :3]) < 0: idx = idx[:, ::-1]
            parts[p['material']].append((pos, nor, uv, idx))
    for c in n.get('children', []): walk(c, M)
for r in G['scenes'][G.get('scene', 0)]['nodes']: walk(r, np.eye(4))

def merge(L):
    P, N, U, F, o = [], [], [], [], 0
    for p, n, u, f in L: P.append(p); N.append(n); U.append(u); F.append(f + o); o += len(p)
    return np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(F)

allP = np.concatenate([p for k in parts for p, _, _, _ in parts[k]])
tP = np.concatenate([p for p, _, _, _ in parts[1]]); y0 = allP[:, 1].min()
foot = tP[tP[:, 1] < tP[:, 1].min() + 0.05 * np.ptp(tP[:, 1])]
off = np.array([foot[:, 0].mean(), y0, foot[:, 2].mean()]); k = PINE_H / np.ptp(allP[:, 1])

# ---------------------------------------------------------------- branch cards
lp, ln, lu, lc, lf, o = [], [], [], [], [], 0
top = (allP[:, 1].max() - y0) * k
CARD_KEEP = 0.5
for p, n, u, f in parts[0]:
    p = (p - off) * k; u = u.copy()
    dst = np.zeros(f.size, np.uint32)
    c = mo.simplify(dst, f.astype(np.uint32).reshape(-1), p.astype(np.float32), target_index_count=max(3, int(f.size * CARD_KEEP) // 3 * 3), target_error=0.08)
    f = dst[:c].reshape(-1, 3).astype(np.int64)
    used = np.unique(f); remap = -np.ones(len(p), np.int64); remap[used] = np.arange(len(used)); p, u, f = p[used], u[used], remap[f]
    h = p[:, 1].mean() / top
    snowy = h > 0.22 and RNG.random() < 0.8
    u[:, 1] = 1 - u[:, 1]                                    # (glTF pictures start at the top, the game's at the bottom)
    u[:, 0] = np.clip(u[:, 0], 0.002, 0.998) / 2 + (0.5 if snowy else 0)
    shade = 0.86 + 0.12 * RNG.random() + 0.12 * (h - 0.5)
    lp.append(p); lu.append(u); lc.append(np.tile(np.clip([shade, shade, shade], 0, 1), (len(p), 1))); lf.append(f + o); o += len(p)
lp = np.concatenate(lp); lu = np.concatenate(lu); lc = np.concatenate(lc); lf = np.concatenate(lf)
d = lp.copy(); d[:, 1] = 0; d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-3); d[:, 1] = 0.7
ln_ = d / np.linalg.norm(d, axis=1, keepdims=True)

# ---------------------------------------------------------------- trunk
bp, bn, bu, bf = merge(parts[1]); bp = (bp - off) * k
bu = bu.copy(); bu[:, 1] = 1 - bu[:, 1]
bu -= np.floor(bu.min(0)); bu = np.clip(bu * [1, 2], 0, 3)
bc = np.tile([0.86, 0.72, 0.62], (len(bp), 1)) * (0.88 + 0.2 * RNG.random((len(bp), 1)))
r = float(max(0.3, np.ptp(foot[:, 0]) * k / 2))

# ---------------------------------------------------------------- the needle picture and its snowy copy
def needle_atlas():
    bv = G['bufferViews'][G['images'][G['textures'][0]['source']]['bufferView']]
    im = Image.open(io.BytesIO(b[BIN + bv.get('byteOffset', 0):BIN + bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGBA').resize((TEX, TEX), Image.LANCZOS)
    a = np.asarray(im, float) / 255; solid = a[..., 3] > 0.47
    rgb = a[..., :3]; rgb = np.clip(rgb * [1.75, 2.25, 2.15] + [0.0, 0.03, 0.02], 0, 1)      # as bright as the oak's leaves, a cooler green
    tw = slice(0, TEX * 9 // 64); rgb[tw] = np.clip(a[tw, :, :3] * [2.3, 2.0, 1.7], 0, 1)       # (the twig along the top stays brown)
    a = np.concatenate([rgb, a[..., 3:]], 2)
    # snow: soft patches on the needles, thicker where the needles bunch
    noise = Image.fromarray((RNG.random((TEX, TEX)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4))
    nz = np.asarray(noise, float) / 255; nz = (nz - nz.mean()) / (nz.std() + 1e-9)
    dens = np.asarray(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4)), float) / 255
    m = np.clip((nz * 0.6 + dens * 0.9 - 0.95) * 1.6, 0, 0.9) * solid * (0.75 + 0.25 * RNG.random(solid.shape))
    snowy = a.copy(); snowy[..., :3] = a[..., :3] * (1 - m[..., None]) + SNOW * m[..., None]
    out = np.concatenate([a, snowy], 1)
    img = Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8), 'RGBA')
    buf = io.BytesIO(); img.quantize(256, method=Image.FASTOCTREE).save(buf, 'PNG', optimize=True)
    return base64.b64encode(buf.getvalue()).decode()

# ---------------------------------------------------------------- pack
models = [('leaf', lp, ln_, lc, lu, lf), ('bark', bp, bn, bc, bu, bf)]
meta = dict(h=float(lp[:, 1].max()), r=r)
blob = bytearray(); head = []
def pad(n):
    while len(blob) % n: blob.append(0)
for part, P, N, C, U, F in models:
    s = float(np.abs(P).max()) / 32000; assert len(P) < 65536 and U.min() >= 0 and U.max() <= 3.0, (U.min(), U.max())
    head.append(dict(kind='tree', name='pine_' + part, part=part, nv=len(P), nf=len(F), s=s, off=len(blob), **meta))
    blob += np.round(P / s).astype(np.int16).tobytes()
    blob += np.clip(np.round(N * 127), -127, 127).astype(np.int8).tobytes()
    blob += np.clip(np.round(C * 255), 0, 255).astype(np.uint8).tobytes(); pad(2)
    blob += np.clip(np.round(U / 3 * 65535), 0, 65535).astype(np.uint16).tobytes()
    blob += F.astype(np.uint16).tobytes(); pad(4)
    print(f'{part:5s} verts {len(P):5d} tris {len(F):5d} h {meta["h"]:.2f} r {r:.2f} size {np.ptp(P, axis=0).round(2)}')
js = ('// The island\'s pine, made by tools/pine_model.py from the uploaded pine_tree.glb ("Pine_Tree" by JAdams, CC BY 4.0).\n'
      '// Don\'t edit by hand. PINE_MODELS: its branch cards and its trunk (vertex/triangle counts, position scale, byte offset,\n'
      '// height, trunk radius), packed in PINE_B64 the same way as MAP_MODELS_B64. PINE_NEEDLES: the needle picture beside a\n'
      '// snowy copy (PNG). The trunk wears the oak\'s bark picture.\n'
      f'const PINE_MODELS = {json.dumps(head, separators=(",", ":"))};\n'
      f"const PINE_B64 = '{base64.b64encode(bytes(blob)).decode()}';\n"
      f"const PINE_NEEDLES = '{needle_atlas()}';\n")
open(out_path, 'w').write(js)
print('wrote', out_path, len(js), 'bytes')
