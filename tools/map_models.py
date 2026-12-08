#!/usr/bin/env python3
"""Turn the uploaded oak and rocks into the island's trees and rocks (src/77c_mapmodels_data.js).

Inputs
  oak:   a JSON dump of the low-poly oak (Leaf_Oak.fbx: a trunk, branches and leaf cards, in centimetres), made in a
         browser with three.js's FBXLoader (tools/fbx_dump.html), with its leaf picture (a branch with see-through
         edges, PNG) and its bark picture (JPEG)
  rocks: a JSON dump of the rock FBX files (positions + colour sampled from each rock's own texture)

What it does
  - stands the oak on the ground at the origin and scales it to a game-sized height (metres)
  - leaf cards: each card shows the branch picture the right way up, and the cards high in the crown use a copy of the
    picture with a light dusting of snow on the top edges of the leaves. Their light comes from the middle of the crown
    outwards, so the crown is lit softly like one big bush.
  - the leaf picture (and its snowy copy) and the bark picture are packed in as PNG / JPEG
  - simplifies every rock by merging nearby points (vertex clustering) and keeps its texture colours, plus light snow
  - packs every model as base64: positions int16, normals int8, colours uint8, texture coordinates uint16, indices uint16

usage: python3 tools/map_models.py <oak.json> <leaf.png> <bark.jpg> <rocks.json> <out.js>
"""
import base64, io, json, math, sys
import numpy as np
from PIL import Image, ImageFilter

oak_path, leaf_path, bark_path, rocks_path, out_path = sys.argv[1:6]
RNG = np.random.default_rng(7)
SNOW = np.array([0.96, 0.97, 1.0])
OAK_H = 11.0          # metres, before each tree's own random size (0.8 to 1.2 times)
LEAF_TINT = np.array([0.86, 1.0, 0.78])   # the leaf picture is a little yellow: a touch greener

def face_normals(P, F):
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    l = np.linalg.norm(n, axis=1, keepdims=True); return n / np.maximum(l, 1e-12), l[:, 0] / 2

def cluster(P, C, F, cell):
    """merge every point inside the same grid cell into one: a quick, robust way to simplify a closed shape"""
    key = np.floor(P / cell).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    n = inv.max() + 1; cnt = np.bincount(inv, minlength=n)[:, None]
    NP = np.zeros((n, 3)); np.add.at(NP, inv, P); NP /= cnt
    NC = np.zeros((n, 3)); np.add.at(NC, inv, C); NC /= cnt
    NF = inv[F]; ok = (NF[:, 0] != NF[:, 1]) & (NF[:, 1] != NF[:, 2]) & (NF[:, 0] != NF[:, 2]); NF = NF[ok]
    NF = np.unique(np.sort(NF, axis=1), axis=0, return_index=True)[1]; NF = inv[F][ok][np.sort(NF)]
    used = np.unique(NF); remap = -np.ones(n, np.int64); remap[used] = np.arange(len(used))
    return NP[used], NC[used], remap[NF]

def simplify_to(P, C, F, target):
    lo, hi = 1e-4, np.ptp(P, axis=0).max()
    best = None
    for _ in range(22):   # find the cell size that lands near the triangle budget
        mid = math.sqrt(lo * hi); r = cluster(P, C, F, mid)
        if len(r[2]) > target: lo = mid
        else: hi = mid; best = r
    return best if best is not None else cluster(P, C, F, hi)

def snow_on(P, F, C, amount, noise_k=0.5, lo=0.45, hi=0.85, both_sides=False):
    """whiten the corners of faces that look up: light snow"""
    n, _ = face_normals(P, F); ny = np.abs(n[:, 1]) if both_sides else n[:, 1]
    t = np.clip((ny - lo) / (hi - lo), 0, 1) * amount
    t *= (1 - noise_k) + noise_k * RNG.random(len(F))
    w = np.zeros(len(P)); np.maximum.at(w, F.reshape(-1), np.repeat(t, 3))
    return C * (1 - w[:, None]) + SNOW * w[:, None]

def vert_normals(P, F):
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, F[:, k], n)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)

# ---------------------------------------------------------------- the oak
def leaf_atlas(path):
    """the branch picture (256 x 512) and, beside it, a copy with light snow on the top edges of the leaves: 512 x 512"""
    im = Image.open(path).convert('RGBA').resize((256, 512), Image.LANCZOS); a = np.asarray(im, float) / 255
    solid = a[..., 3] > 0.5
    above = np.zeros_like(solid); above[5:] = ~solid[:-5]          # the pixel a little above is open sky: a top edge
    edge = solid & above
    m = np.asarray(Image.fromarray((edge * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.5)), float) / 255
    m = np.clip(m * 2.2, 0, 1) * solid * (0.85 + 0.15 * RNG.random(solid.shape))
    snowy = a.copy(); snowy[..., :3] = a[..., :3] * (1 - m[..., None]) + SNOW * m[..., None]
    out = np.concatenate([a, snowy], 1)
    img = Image.fromarray(np.clip(out * 255 + 0.5, 0, 255).astype(np.uint8), 'RGBA')
    buf = io.BytesIO(); img.quantize(256, method=Image.FASTOCTREE).save(buf, 'PNG', optimize=True)
    return base64.b64encode(buf.getvalue()).decode()

def bark_pic(path):
    img = Image.open(path).convert('RGB').resize((128, 128), Image.LANCZOS)
    buf = io.BytesIO(); img.save(buf, 'JPEG', quality=80, optimize=True); return base64.b64encode(buf.getvalue()).decode()

def build_oak(d):
    parts = {}
    for k in ('leaf', 'bark'):
        parts[k] = [(np.array(m['pos'], float).reshape(-1, 3) / 100, np.array(m['nor'], float).reshape(-1, 3), np.array(m['uv'], float).reshape(-1, 2)) for m in d[k]]
    allP = np.concatenate([p for k in parts for p, _, _ in parts[k]])
    trunk = np.concatenate([p for p, _, _ in parts['bark']]); foot = trunk[trunk[:, 1] < trunk[:, 1].min() + 0.3]
    off = np.array([foot[:, 0].mean(), allP[:, 1].min(), foot[:, 2].mean()]); k = OAK_H / (allP[:, 1].max() - allP[:, 1].min())
    # bark: as it is, a little lighter or darker in places
    bp = np.concatenate([(p - off) * k for p, _, _ in parts['bark']]); bn = np.concatenate([n for _, n, _ in parts['bark']])
    bu = np.concatenate([u for _, _, u in parts['bark']]) * [1, 3]      # the bark picture repeats up the trunk
    bc = np.tile([0.9, 0.86, 0.82], (len(bp), 1)) * (0.88 + 0.2 * RNG.random((len(bp), 1)))
    # leaves: every card the right way up, snow on the upper ones, light from the middle of the crown outwards
    lp, lu, lc = [], [], []
    leaf_all = np.concatenate([(p - off) * k for p, _, _ in parts['leaf']]); top = leaf_all[:, 1].max(); bot = leaf_all[:, 1].min()
    for p, n, u in parts['leaf']:
        p = (p - off) * k; u = u.copy()
        # which way is "up" in the picture on this card? if it points down in the world, mirror the picture
        A = np.stack([u[1] - u[0], u[2] - u[0]], 1); E = np.stack([p[1] - p[0], p[2] - p[0]], 1)
        try: dPdv = E @ np.linalg.inv(A)[:, 1]
        except np.linalg.LinAlgError: dPdv = np.array([0, 1, 0])
        if dPdv[1] < 0: u[:, 1] = 1 - u[:, 1]
        h = (p[:, 1].mean() - bot) / (top - bot)
        snowy = h > 0.2 and RNG.random() < 0.85
        u[:, 0] = u[:, 0] / 2 + (0.5 if snowy else 0)
        u[:, 0] = np.clip(u[:, 0], 0.002, 0.998)
        shade = 0.84 + 0.14 * RNG.random() + 0.14 * (h - 0.5)
        lp.append(p); lu.append(u); lc.append(np.tile(np.clip(LEAF_TINT * shade, 0, 1), (len(p), 1)))
    lp = np.concatenate(lp); ctr = lp.mean(0); ext = np.maximum(np.ptp(lp, axis=0) / 2, 1e-3)
    d_ = (lp - ctr) / ext; d_[:, 1] += 0.45; ln = d_ / np.linalg.norm(d_, axis=1, keepdims=True)
    lf = np.arange(len(lp)).reshape(-1, 3); bf = np.arange(len(bp)).reshape(-1, 3)
    r = float(max(0.3, np.ptp(foot[:, 0]) * k / 2))
    return [('leaf', lp, ln, np.concatenate(lc), np.concatenate(lu), lf), ('bark', bp, bn, bc, bu, bf)], dict(h=float(lp[:, 1].max()), r=r)

# ---------------------------------------------------------------- rocks
def build_rock(m, target):
    P = np.array(m['pos'], float).reshape(-1, 3); C = np.array(m['col'], float).reshape(-1, 3) / 255
    F = np.array(m['idx'], np.int64).reshape(-1, 3) if m.get('idx') else np.arange(len(P)).reshape(-1, 3)
    # weld the corners first (the file has every triangle's corners separate)
    key = np.round(P / (np.ptp(P, axis=0).max() * 1e-5)).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    n = inv.max() + 1; cnt = np.bincount(inv, minlength=n)[:, None]
    WP = np.zeros((n, 3)); np.add.at(WP, inv, P); WP /= cnt; WC = np.zeros((n, 3)); np.add.at(WC, inv, C); WC /= cnt
    P, C, F = simplify_to(WP, WC, inv[F], target)
    # a few triangles fold over when the rock is simplified and show as dark flecks: turn them to face out again
    fn, _ = face_normals(P, F); vn = vert_normals(P, F)
    bad = (fn * vn[F].mean(1)).sum(1) < 0; F[bad] = F[bad][:, ::-1]
    # centre it, widest side radius 1, a quarter of its height under the ground
    P[:, 0] -= (P[:, 0].min() + P[:, 0].max()) / 2; P[:, 2] -= (P[:, 2].min() + P[:, 2].max()) / 2
    P /= max(np.abs(P[:, 0]).max(), np.abs(P[:, 2]).max()); h = np.ptp(P[:, 1]); P[:, 1] -= P[:, 1].min() + 0.25 * h
    C = snow_on(P, F, C, 0.7, noise_k=0.5, lo=0.72, hi=0.95)   # a light dusting on the flattest tops
    return P, vert_normals(P, F), C, F, dict(h=float(P[:, 1].max()))

# ---------------------------------------------------------------- pack
models = []
oak_parts, oak_meta = build_oak(json.load(open(oak_path)))
for part, P, N, C, U, F in oak_parts: models.append(('tree', 'oak_' + part, P, N, C, U, F, dict(oak_meta, part=part)))
R = json.load(open(rocks_path))
for group in ('boulder', 'moss'):
    for m in R[group]:
        P, N, C, F, meta = build_rock(m, 900 if group == 'boulder' else 520); models.append(('rock', m['name'], P, N, C, np.zeros((len(P), 2)), F, meta))

blob = bytearray(); head = []
def pad(k):
    while len(blob) % k: blob.append(0)
for kind, name, P, N, C, U, F, meta in models:
    s = float(np.abs(P).max()) / 32000; assert len(P) < 65536 and U.min() >= 0 and U.max() <= 3.0
    head.append(dict(kind=kind, name=name, nv=len(P), nf=len(F), s=s, off=len(blob), **meta))
    blob += np.round(P / s).astype(np.int16).tobytes()
    blob += np.clip(np.round(N * 127), -127, 127).astype(np.int8).tobytes()
    blob += np.clip(np.round(C * 255), 0, 255).astype(np.uint8).tobytes(); pad(2)
    blob += np.clip(np.round(U / 3 * 65535), 0, 65535).astype(np.uint16).tobytes()      # texture coordinates 0..3
    blob += F.astype(np.uint16).tobytes(); pad(4)
    print(f'{kind:5s} {name:28s} verts {len(P):5d} tris {len(F):5d} h {meta["h"]:.2f}')
b64 = base64.b64encode(bytes(blob)).decode()
js = ('// Trees and rocks for the island, made by tools/map_models.py from the uploaded oak and rocks. Don\'t edit by hand.\n'
      '// MAP_MODELS: one entry per model (kind, name, vertex/triangle counts, position scale, byte offset, height; the oak is\n'
      '// two entries, its leaves and its bark); MAP_MODELS_B64: for each, int16 positions, int8 normals, uint8 colours,\n'
      '// uint16 texture coordinates (0..3), uint16 triangle corners. MAP_OAK_LEAF: the leaf picture beside a snowy copy (PNG);\n'
      '// MAP_OAK_BARK: the bark picture (JPEG).\n'
      f'const MAP_MODELS = {json.dumps(head, separators=(",", ":"))};\n'
      f"const MAP_MODELS_B64 = '{b64}';\n"
      f"const MAP_OAK_LEAF = '{leaf_atlas(leaf_path)}';\n"
      f"const MAP_OAK_BARK = '{bark_pic(bark_path)}';\n")
open(out_path, 'w').write(js)
print('wrote', out_path, len(js), 'bytes')
