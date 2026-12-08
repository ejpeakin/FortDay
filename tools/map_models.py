#!/usr/bin/env python3
"""Turn the uploaded tree pack and rocks into small, coloured models for the island (src/77c_mapmodels_data.js).

Inputs
  trees: an OBJ holding several trees side by side, one object per tree, each with one texture whose top half is
         leaves and bottom half is bark (v counted from the top) (the 22 trees pack: trees9.obj)
  rocks: a JSON dump of the rock FBX files made by tools/fbx_to_json.html (positions + colour sampled from each
         rock's own texture), because FBX can't be read here without extra libraries

What it does
  - splits the trees apart, stands each on the ground at the origin and scales it to a game-sized height
  - keeps the trunk and branches (simplified, brown)
  - groups the leaf cards into a few clumps and makes each a soft round ball of leaves where the cards were, green
    (one autumn tree), with a light cap of snow on top
  - simplifies every rock by merging nearby points (vertex clustering) and keeps its texture colours, plus light snow
  - packs everything as base64: positions int16, normals int8, colours uint8, indices uint16

usage: python3 tools/map_models.py <trees9.obj> <rocks.json> <out.js>
"""
import base64, json, math, struct, sys
import numpy as np

obj_path, rocks_path, out_path = sys.argv[1:4]
RNG = np.random.default_rng(7)

# ---------------------------------------------------------------- trees
TREES = {   # object in the OBJ -> how it looks in the game (height in metres, leaf colour, how many clumps of leaves)
    'Bottom_T': dict(h=13.0, leaf=0x3d7a3a, k=8),
    'Bark___1': dict(h=12.0, leaf=0x4a8a3c, k=8),
    'Mossy_Tr': dict(h=10.0, leaf=0x5a9a42, k=8),
    'Bark___0': dict(h=9.0, leaf=0x4f9040, k=8),
    'Walnut_L': dict(h=7.5, leaf=0xc97a2e, k=8),
    'Bark___S': dict(h=9.5, leaf=0x2f6a3a, k=8),
    'Sonnerat': dict(h=6.5, leaf=0x6a8a3a, k=8),
}
BARK = np.array([0x5e, 0x42, 0x2c], float) / 255
SNOW = np.array([0.96, 0.97, 1.0])

def hexc(h): return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], float) / 255

def read_obj(path):
    V, T, objs, cur = [], [], {}, None
    for line in open(path):
        c = line[:2]
        if c == 'v ': V.append(line.split()[1:4])
        elif c == 'vt': T.append(line.split()[1:3])
        elif c == 'o ': cur = line.split()[1]; objs[cur] = []
        elif c == 'f ':
            pts = [p.split('/') for p in line.split()[1:]]
            vi = [int(p[0]) - 1 for p in pts]; ti = [int(p[1]) - 1 if len(p) > 1 and p[1] else -1 for p in pts]
            for k in range(1, len(vi) - 1): objs[cur].append((vi[0], vi[k], vi[k + 1], ti[0], ti[k], ti[k + 1]))
    return np.array(V, float), np.array(T, float) if T else np.zeros((1, 2)), {k: np.array(v, np.int64) for k, v in objs.items()}

def components(F):
    """faces that share a corner belong to the same piece (a leaf card, a branch...)"""
    par = {}
    def f(x):
        r = x
        while par.get(r, r) != r: r = par[r]
        while par.get(x, x) != r: par[x], x = r, par.get(x, x)
        return r
    for a, b, c in F:
        ra = f(a); par[f(b)] = ra; par[f(c)] = ra
    return np.array([f(a) for a, b, c in F])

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

def icosphere():
    """a round ball of 80 triangles"""
    t = (1 + 5 ** 0.5) / 2
    P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
    F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
         [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
    P = [list(np.array(p) / np.linalg.norm(p)) for p in P]; mid = {}
    def m(a, b):
        k = (min(a, b), max(a, b))
        if k not in mid: q = np.array(P[a]) + np.array(P[b]); P.append(list(q / np.linalg.norm(q))); mid[k] = len(P) - 1
        return mid[k]
    G = []
    for a, b, c in F:
        ab, bc, ca = m(a, b), m(b, c), m(c, a); G += [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]
    return np.array(P), np.array(G)
BALL_P, BALL_F = icosphere()

def kmeans(X, w, k, iters=25):
    C = X[RNG.choice(len(X), k, replace=False, p=w / w.sum())]
    for _ in range(iters):
        lab = np.argmin(((X[:, None] - C[None]) ** 2).sum(2), 1)
        for j in range(k):
            if (lab == j).any(): C[j] = np.average(X[lab == j], axis=0, weights=w[lab == j])
    return C, lab

def build_tree(V, T, faces, cfg, name):
    F, TF = faces[:, :3], faces[:, 3:]
    leaf = T[TF, 1].mean(1) < 0.5                     # the texture's first half (v below 0.5, counted from the top) is leaves, the rest bark
    used = np.unique(F); remap = -np.ones(len(V), np.int64); remap[used] = np.arange(len(used))
    P = V[used].copy(); F = remap[F]
    # stand it at the origin: centre of the trunk's foot, lowest point at 0, then scale to the game height
    bark_pts = P[np.unique(F[~leaf])]
    foot = bark_pts[bark_pts[:, 1] < bark_pts[:, 1].min() + 0.06 * np.ptp(P[:, 1])]
    P[:, 0] -= foot[:, 0].mean(); P[:, 2] -= foot[:, 2].mean(); P[:, 1] -= P[:, 1].min()
    P *= cfg['h'] / P[:, 1].max()
    out = []
    # bark: the tree's own trunk and branches, simplified, brown
    bp, bc, bf = simplify_to(P, np.tile(BARK, (len(P), 1)), F[~leaf], 180)
    out.append((bp, bc * (0.85 + 0.3 * RNG.random((len(bc), 1))), bf))
    # leaves: the tree's leaf cards are grouped into a few clumps, and each clump becomes a soft round ball of leaves where
    # the cards were, as wide and tall as they spread. Light snow sits on the top of each ball.
    LF = F[leaf]; ctr = P[LF].mean(1); _, area = face_normals(P, LF)
    cen, lab = kmeans(ctr, area + 1e-9, cfg['k'])
    top = ctr[:, 1].max(); base_c = hexc(cfg['leaf'])
    for j in range(cfg['k']):
        pts = ctr[lab == j]
        if len(pts) < 3: continue
        rad = np.clip(np.sqrt(np.average((pts - cen[j]) ** 2, axis=0, weights=area[lab == j] + 1e-9)) * 1.9, 0.45, None)
        rad[1] = max(rad[1], 0.6 * min(rad[0], rad[2]))
        jit = 1 + 0.22 * (RNG.random(len(BALL_P)) - 0.5)                 # a little lumpy, not a perfect ball
        p = cen[j] + BALL_P * jit[:, None] * rad
        n = BALL_P / rad; n /= np.linalg.norm(n, axis=1, keepdims=True)
        shade = 0.82 + 0.18 * RNG.random() + 0.22 * (cen[j][1] / top - 0.6)  # lighter toward the top of the crown
        col = np.clip(base_c * shade * (0.9 + 0.2 * RNG.random((len(p), 1))), 0, 1)
        snow = np.clip((n[:, 1] - 0.3) / 0.22, 0, 1) * (0.8 + 0.2 * RNG.random(len(p)))   # a cap of snow on the top of the clump
        col = col * (1 - snow[:, None]) + SNOW * snow[:, None]
        out.append((p, col, BALL_F.copy()))
    base = 0; Ps, Cs, Fs = [], [], []
    for (a, c, f) in out: Ps.append(a); Cs.append(c); Fs.append(f + base); base += len(a)
    P2, F2 = np.concatenate(Ps), np.concatenate(Fs)
    meta = dict(h=float(P2[:, 1].max()), r=float(max(0.3, np.ptp(bark_pts[:, 0]) * cfg['h'] / np.ptp(V[used][:, 1]) * 0.35)))
    return P2, vert_normals(P2, F2), np.concatenate(Cs), F2, meta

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
V, T, objs = read_obj(obj_path)
for name, cfg in TREES.items():
    P, N, C, F, meta = build_tree(V, T, objs[name], cfg, name); models.append(('tree', name, P, N, C, F, meta))
R = json.load(open(rocks_path))
for group in ('boulder', 'moss'):
    for m in R[group]:
        P, N, C, F, meta = build_rock(m, 900 if group == 'boulder' else 520); models.append(('rock', m['name'], P, N, C, F, meta))

blob = bytearray(); head = []
def pad(k):
    while len(blob) % k: blob.append(0)
for kind, name, P, N, C, F, meta in models:
    s = float(np.abs(P).max()) / 32000; assert len(P) < 65536
    head.append(dict(kind=kind, name=name, nv=len(P), nf=len(F), s=s, off=len(blob), **meta))
    blob += np.round(P / s).astype(np.int16).tobytes()
    blob += np.clip(np.round(N * 127), -127, 127).astype(np.int8).tobytes()
    blob += np.clip(np.round(C * 255), 0, 255).astype(np.uint8).tobytes(); pad(2)
    blob += F.astype(np.uint16).tobytes(); pad(4)
    print(f'{kind:5s} {name:28s} verts {len(P):5d} tris {len(F):5d} h {meta["h"]:.2f}')
b64 = base64.b64encode(bytes(blob)).decode()
js = ('// Trees and rocks for the island, made by tools/map_models.py from the uploaded tree pack and rocks. Don\'t edit by hand.\n'
      '// MAP_MODELS: one entry per model (kind, name, vertex/triangle counts, position scale, byte offset, height);\n'
      '// MAP_MODELS_B64: for each, int16 positions, int8 normals, uint8 colours, uint16 triangle corners.\n'
      f'const MAP_MODELS = {json.dumps(head, separators=(",", ":"))};\n'
      f"const MAP_MODELS_B64 = '{b64}';\n")
open(out_path, 'w').write(js)
print('wrote', out_path, len(js), 'bytes')
