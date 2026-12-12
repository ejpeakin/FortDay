#!/usr/bin/env python3
"""Makes Redline's detailed body (assets/redline.glb), the dev skin, from the uploaded "Realistic Male Character - Survivor"
(alveszzf93 on Sketchfab, Sketchfab Standard licence) as the user re-exported it, rigged and with its own animations.

usage: PYTHONPATH=<folder with numpy> python3 tools/redline_model.py <survivor.glb> <out.glb> [--all-clips] [--body <man.glb>] [--pants <cargo_pants.glb>] [--shoe <shoe.glb>]

The model is a bare base body (skin and black shorts) with a Mixamo skeleton. This paints a black bodysuit over all of
it in a new texture, worked out from where each texel sits on the body (nothing of the old texture is kept, so the
shorts underneath never show through: one smooth skintight suit from the neck to the ankles): red zig-zag lines down
both sides of the body, along the top of each arm and down the outside of each leg, a red lightning bolt on the chest,
red cuffs at the wrists, a black mask
over the whole head with a red visor across the eyes, and high-top sneakers on the feet (red uppers, black toe and heel,
white laces and soles). The eyes are dropped (the mask covers them).

It keeps the skeleton (bone names without the "mixamorig" prefix) and the animations he moves with in the game
(src/79h_redline.js): walking, jogging in eight directions, sprinting, jumping and landing, standing (the first pose of
"Yes", held), the pistol idle and his death. Tracks that never change are dropped, and so are bone moves other than the hips' (Mixamo bones only turn);
the jogs, walks and sprint have the hips' forward and sideways drift taken out so they run on the spot. How fast each
of them travels (from how far a planted foot slides back) goes in the file's extras, so the game can match his stride.

With --body the survivor gives only its skeleton and animations: the body is another model ("Man Rigged" by Casco, CC BY
4.0), rigged here onto that skeleton, with its own skin texture and no suit (see its section below).
With --pants and --shoe he also wears bright orange cargo pants ("Cargo Pants" by Alexandru Jardan, CC BY 4.0) and black
sneakers ("Shoe" by adityajaiswal9968, CC BY 4.0) fitted to his body, each a mesh of its own on his skeleton (see their
sections below). The shoes need fast_simplification (pip) and the lines below run without -I so PYTHONPATH counts:
  PYTHONPATH=<numpy, Pillow, fast_simplification> python3 -P tools/redline_model.py survivor.glb assets/redline.glb --body man_rigged.glb --pants cargo_pants.glb --shoe shoe.glb
"""
import json, struct, sys, io
import numpy as np
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
ALL = '--all-clips' in sys.argv
b = open(src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); BIN = b[20 + jl + 8:]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def read(i, j=j, BIN=BIN):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0); stride = v.get('byteStride', dt.itemsize * n)
    raw = np.frombuffer(BIN, dtype=np.uint8, count=stride * (a['count'] - 1) + dt.itemsize * n, offset=off)
    rows = np.lib.stride_tricks.as_strided(raw, shape=(a['count'], dt.itemsize * n), strides=(stride, 1))
    x = np.ascontiguousarray(rows).view(dt).reshape(a['count'], n)
    if a.get('normalized') and dt != np.float32: x = x.astype(np.float32) / np.iinfo(dt).max
    return x

# ---------------------------------------------------------------- the body mesh and its skeleton
body_node = next(n for n in j['nodes'] if 'skin' in n and j['meshes'][n['mesh']]['primitives'][0]['attributes'].get('TEXCOORD_1') is not None)
pr = j['meshes'][body_node['mesh']]['primitives'][0]; skin = j['skins'][body_node['skin']]
P = read(pr['attributes']['POSITION']).astype(np.float64); N = read(pr['attributes']['NORMAL']).astype(np.float64)
UV = read(pr['attributes']['TEXCOORD_0']).astype(np.float64)
JO = read(pr['attributes']['JOINTS_0']).astype(np.int64); WE = read(pr['attributes']['WEIGHTS_0']).astype(np.float64)
IDX = read(pr['indices']).reshape(-1, 3).astype(np.int64)
joints = skin['joints']; IBM = read(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
clean = lambda s: s.replace('mixamorig:', '').replace('mixamorig', '')
names = [clean(j['nodes'][k]['name']) for k in joints]
JP = {nm: np.linalg.inv(M)[:3, 3] for nm, M in zip(names, IBM)}   # where each joint sits on the body (model units, ~1 tall)
print('verts', len(P), 'tris', len(IDX), 'joints', len(joints))

# ---------------------------------------------------------------- another body (--body <glb>)
# "Man Rigged" by Casco (Sketchfab, CC BY 4.0): a bare-chested man in black briefs, standing in a T-pose, with hair and
# eyes as separate pieces. Its own rig is a single bone with no weights, so it is rigged here on the survivor's skeleton
# (whose animations he keeps): the survivor is posed with his arms out the same way, then pulled onto the new body bit by
# bit (each step moves every point towards the nearest point of the new body, smoothed over his whole surface, so the
# body slides into place without tearing). Every joint moves with the flesh around it, and every corner of the new body
# takes the skin weights of the closest parts of the posed, fitted survivor. The new body keeps its own skin texture;
# no suit is painted (he wears only the cargo pants and sneakers below).
BODY = sys.argv[sys.argv.index('--body') + 1] if '--body' in sys.argv else None
NEWT = {}; HIPS_K = 1.0
if BODY:
    def _qm(q):
        x, y, z, w = q
        return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    def _loc(n):
        if 'matrix' in n: return np.array(n['matrix'], np.float64).reshape(4, 4).T
        M = np.eye(4); M[:3, :3] = _qm(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1])); M[:3, 3] = n.get('translation', [0, 0, 0]); return M
    bb_ = open(BODY, 'rb').read(); bjl = struct.unpack('<I', bb_[12:16])[0]; bj = json.loads(bb_[20:20 + bjl]); BBIN = bb_[20 + bjl + 8:]
    bpar = {}
    for i, n in enumerate(bj['nodes']):
        for c in n.get('children', []): bpar[c] = i
    NP_, NN_, NU_, NI_ = [], [], [], []
    for i, n in enumerate(bj['nodes']):
        if 'mesh' not in n: continue
        W = _loc(n); k = i
        while k in bpar: k = bpar[k]; W = _loc(bj['nodes'][k]) @ W
        for prm in bj['meshes'][n['mesh']]['primitives']:
            a = prm['attributes']; p0 = read(a['POSITION'], bj, BBIN).astype(np.float64); n0 = read(a['NORMAL'], bj, BBIN).astype(np.float64)
            n1 = n0 @ np.linalg.inv(W[:3, :3]); n1 /= np.maximum(np.linalg.norm(n1, axis=1, keepdims=True), 1e-12)
            NI_.append(read(prm['indices'], bj, BBIN).reshape(-1, 3).astype(np.int64) + sum(len(x) for x in NP_))
            NP_.append(p0 @ W[:3, :3].T + W[:3, 3]); NN_.append(n1); NU_.append(read(a['TEXCOORD_0'], bj, BBIN).astype(np.float64))
    BP = np.concatenate(NP_); BNm = np.concatenate(NN_); BU = np.concatenate(NU_); BI = np.concatenate(NI_)
    # his size: as tall as the survivor, standing on the ground, centred
    sc = (P[:, 1].max() - P[:, 1].min()) / (BP[:, 1].max() - BP[:, 1].min())
    BP = (BP - np.array([0, BP[:, 1].min(), 0])) * sc; BP[:, 0] -= (BP[:, 0].max() + BP[:, 0].min()) / 2
    # one texture for all of him: the part of the packed texture his pieces use (left three quarters of the lower half)
    umax = 0.75 if BU[:, 0].max() > 0.5 else 0.5
    ti = bj['textures'][0]['source']; tv_ = bj['bufferViews'][bj['images'][ti]['bufferView']]
    BIMG = Image.open(io.BytesIO(bytes(BBIN[tv_.get('byteOffset', 0):][:tv_['byteLength']]))).convert('RGB')
    w0, h0 = BIMG.size; BIMG = BIMG.crop((0, h0 // 2, int(w0 * umax), h0)).resize((int(1024 * umax / 0.5), 1024), Image.LANCZOS)
    BU = np.stack([BU[:, 0] / umax, (BU[:, 1] - 0.5) / 0.5], 1)
    # the survivor's skeleton as it was bound
    jix = {k: i for i, k in enumerate(joints)}; npar_ = {}
    for i, n in enumerate(j['nodes']):
        for c in n.get('children', []): npar_[c] = i
    JPAR = [jix.get(npar_.get(k), -1) for k in joints]
    WB = np.linalg.inv(IBM)                                            # each joint's place and turn, bound
    ni = {n: i for i, n in enumerate(names)}
    kids = [[] for _ in joints]
    for i, p in enumerate(JPAR):
        if p >= 0: kids[p].append(i)
    def below(i):
        out_ = [i]
        for s0 in out_: out_.extend(kids[s0])
        return out_
    def rot_to(a, b):
        a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b
        if np.linalg.norm(v) < 1e-9: return np.eye(3)
        K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
    # pose the survivor with his arms out like the new body: each arm turned at the shoulder to point along the new arm
    WT = WB.copy()
    for sd, LR in ((1, 'Left'), (-1, 'Right')):
        ia, ih = ni[LR + 'Arm'], ni[LR + 'Hand']; pa = WB[ia][:3, 3]
        sh = BP[:, 1] > 0.6
        sl = lambda x: BP[sh & (np.abs(BP[:, 0] - sd * x) < 0.008)].mean(0)
        x0 = abs(pa[0]) + 0.08; d1 = sl(x0 + 0.15) - sl(x0)
        R = rot_to(WB[ih][:3, 3] - pa, d1); M = np.eye(4); M[:3, :3] = R; M[:3, 3] = pa - R @ pa
        for d in below(ia): WT[d] = M @ WB[d]
    SK = WT @ IBM                                                      # (the move of each bone, for his skin)
    Ph = np.c_[P, np.ones(len(P))]; PT = np.zeros_like(P); NT = np.zeros_like(P)
    for k in range(4):
        Mk = SK[JO[:, k]]; PT += WE[:, k, None] * np.einsum('nij,nj->ni', Mk[:, :3, :], Ph); NT += WE[:, k, None] * np.einsum('nij,nj->ni', Mk[:, :3, :3], N)
    NT /= np.maximum(np.linalg.norm(NT, axis=1, keepdims=True), 1e-12)
    # pull him onto the new body, step by step, smoothly
    _, SG = np.unique(np.round(P / 1e-5).astype(np.int64), axis=0, return_inverse=True); SG = SG.ravel(); ng = SG.max() + 1
    E = np.concatenate([IDX[:, [0, 1]], IDX[:, [1, 2]], IDX[:, [2, 0]]]); E = np.unique(np.sort(SG[E], 1), axis=0)
    deg = np.bincount(E.ravel(), minlength=ng).astype(np.float64)
    def smooth(Dg, it):
        for _ in range(it):
            acc = np.zeros_like(Dg); np.add.at(acc, E[:, 0], Dg[E[:, 1]]); np.add.at(acc, E[:, 1], Dg[E[:, 0]])
            Dg = 0.5 * Dg + 0.5 * acc / np.maximum(deg, 1)[:, None]
        return Dg
    def near1(A, B, NA=None, NB=None, k=1):
        ii = np.zeros((len(A), k), np.int64); dd = np.zeros((len(A), k))
        bb2 = (B * B).sum(1)
        for s0 in range(0, len(A), 512):
            a_ = A[s0:s0 + 512]; d2 = (a_ * a_).sum(1)[:, None] - 2 * a_ @ B.T + bb2[None]
            if NA is not None: d2 = d2 + 0.004 * (1 - NA[s0:s0 + 512] @ NB.T)   # (facing the other way counts as further)
            o = np.argpartition(d2, k - 1, 1)[:, :k] if k > 1 else d2.argmin(1)[:, None]
            ii[s0:s0 + 512] = o; dd[s0:s0 + 512] = np.maximum(np.take_along_axis(d2, o, 1), 0)
        return ii, dd
    D = np.zeros((ng, 3)); gP = np.zeros((ng, 3)); np.add.at(gP, SG, PT); gP /= np.bincount(SG)[:, None]
    gN = np.zeros((ng, 3)); np.add.at(gN, SG, NT); gN /= np.maximum(np.linalg.norm(gN, axis=1, keepdims=True), 1e-12)
    for it, sm in enumerate((200, 120, 80, 50, 30, 20, 12, 8, 5, 3)):
        X = gP + D; ii, dd = near1(X, BP, gN, BNm); r = BP[ii[:, 0]] - X
        # (and the other way: each point of the new body pulls its closest survivor point, so thin parts are reached too)
        jj, _d = near1(BP, X, BNm, gN); r2 = np.zeros((ng, 3)); c2 = np.zeros(ng)
        np.add.at(r2, jj[:, 0], BP - X[jj[:, 0]]); np.add.at(c2, jj[:, 0], 1)
        r = np.where(c2[:, None] > 0, 0.5 * r + 0.5 * r2 / np.maximum(c2, 1)[:, None], r)
        D = D + smooth(r, sm)
    X = gP + D; ii, dd = near1(X, BP, gN, BNm)
    print('new body: corners', len(BP), 'fitted, median gap', round(float(np.sqrt(np.median(dd))), 4), '90%', round(float(np.sqrt(np.percentile(dd, 90))), 4))
    XV = X[SG]; DV = D[SG]
    # each joint moves with the flesh it carries (or with its parent, if it carries none)
    JN = WT[:, :3, 3].copy(); wsum = np.zeros((len(P), len(joints)))
    for k in range(4): np.add.at(wsum, (np.arange(len(P)), JO[:, k]), WE[:, k])
    for i in range(len(joints)):   # (parents first, as the joints are listed)
        g = wsum[:, i] ** 2 * np.exp(-((PT - WT[i][:3, 3]) ** 2).sum(1) / 0.08 ** 2)
        if g.sum() > 1e-3: JN[i] = WT[i][:3, 3] + (g @ DV) / g.sum()
        elif JPAR[i] >= 0: JN[i] = WT[i][:3, 3] + (JN[JPAR[i]] - WT[JPAR[i]][:3, 3])
    # skin weights for the new body: its four closest survivor corners (fitted), nearer counting more
    ii, dd = near1(BP, XV, BNm, NT, 4); wv = 1 / (np.sqrt(dd) + 0.002)
    acc = np.zeros((len(BP), len(joints)))
    for c in range(4):
        for k in range(4): np.add.at(acc, (np.arange(len(BP)), JO[ii[:, c], k]), WE[ii[:, c], k] * wv[:, c])
    NJ = np.argsort(-acc, 1)[:, :4]; NW = np.take_along_axis(acc, NJ, 1); NW /= np.maximum(NW.sum(1, keepdims=True), 1e-12)
    # his new skeleton: the survivor's turns (arms out), at the new joints; each bone's place on its parent from that
    WN = WT.copy(); WN[:, :3, 3] = JN
    for i, k in enumerate(joints):
        p = JPAR[i]; Lm = (np.linalg.inv(WN[p]) @ WN[i]) if p >= 0 else WN[i]
        NEWT[k] = Lm[:3, 3].tolist()
    HIPS_K = float(JN[ni['Hips']][1] / WB[ni['Hips']][1, 3])   # (his clips' hip height, scaled to his own legs)
    print('new body: hips', JN[ni['Hips']].round(3), 'was', WB[ni['Hips']][:3, 3].round(3), 'clip hips x', round(HIPS_K, 3))
    P, N, UV, JO, WE, IDX = BP, BNm, BU, NJ, NW, BI
    IBM = np.linalg.inv(WN); JP = {nm: JN[i] for i, nm in enumerate(names)}
    buf = io.BytesIO(); BIMG.save(buf, 'JPEG', quality=88); TEX = buf.getvalue(); BIMG.save(out + '.tex.png')
    print('new body: texture bytes', len(TEX))


if not BODY:   # (the survivor's own body, in the painted suit)
    # ---------------------------------------------------------------- one smooth suit over the hips
    # The base body wears briefs: a thin two-sided sheet (an outer and an inner layer a millimetre or two apart, with no skin
    # under them) joined to the body at the waist and the leg openings by tiny folded lips, with small cracks between the
    # layers. Light caught the lips' creases through the suit as an outline of underwear, and the background showed through
    # the cracks as thin light lines. The shape is left as it is (it is only a few millimetres) but the light no longer sees
    # it: over the hips each corner faces the way the outside surface around it faces on average (every triangle within
    # 2.5 cm, by its size and nearness, so the tiny lips hardly count; the briefs' inner layer, the one with more of the
    # briefs just outside it, is left out). Elsewhere below the neck the copies of each split corner share one direction,
    # so the suit runs smooth (the head keeps its creases: they give the mask its face). The suit's inside faces are drawn
    # too, so the cracks show black.
    def ray_hits(orig, dirn, tris, tmax):   # does each ray (orig + t*dirn, 0.0001 < t < tmax) hit any of the triangles?
        hit = np.zeros(len(orig), bool); A0, B0, C0 = tris[:, 0], tris[:, 1], tris[:, 2]; e1, e2 = B0 - A0, C0 - A0
        for s0 in range(0, len(orig), 256):
            o, d = orig[s0:s0 + 256, None, :], dirn[s0:s0 + 256, None, :]
            pv = np.cross(d, e2[None]); det = (e1[None] * pv).sum(-1); ok = np.abs(det) > 1e-12; inv = 1 / np.where(ok, det, 1)
            tv = o - A0[None]; u = (tv * pv).sum(-1) * inv; qv = np.cross(tv, e1[None]); v = (d * qv).sum(-1) * inv; t = (e2[None] * qv).sum(-1) * inv
            hit[s0:s0 + 256] = (ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 1e-4) & (t < tmax)).any(1)
        return hit
    _tv = j['bufferViews'][j['images'][j['textures'][j['materials'][pr['material']]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]['bufferView']]
    _rgb = np.asarray(Image.open(io.BytesIO(bytes(BIN[_tv.get('byteOffset', 0):][:_tv['byteLength']]))).convert('RGB').resize((1024, 1024), Image.BILINEAR), np.float64) / 255.0
    _c = _rgb[(UV[:, 1] * 1023).clip(0, 1023).astype(int), (UV[:, 0] * 1023).clip(0, 1023).astype(int)]
    _dark = (_c.mean(1) < 0.26) & (_c.max(1) - _c.min(1) < 0.1)             # the briefs (dark grey) rather than skin
    _armw = sum(WE[:, k] * np.array(['Arm' in n or 'Hand' in n for n in names])[JO[:, k]] for k in range(4))
    _hip = (((P[:, 1] - 0.39) / 0.03).clip(0, 1) * ((0.64 - P[:, 1]) / 0.03).clip(0, 1) * ((0.23 - np.abs(P[:, 0])) / 0.03).clip(0, 1)) * (_armw < 0.05)
    _hip = _hip * _hip * (3 - 2 * _hip)                                      # 1 over the hips, fading out over 3 cm
    _tn = N[IDX].mean(1); _tn /= np.maximum(np.linalg.norm(_tn, axis=1, keepdims=True), 1e-9); _tc = P[IDX].mean(1)
    _bT = (_hip[IDX].max(1) > 0) & (_dark[IDX].sum(1) >= 2); _cand = np.nonzero(_bT)[0]
    _inner = np.zeros(len(IDX), bool); _inner[_cand] = ray_hits(_tc[_cand], _tn[_cand], P[IDX[_bT]], 0.006)
    _fa = np.cross(P[IDX[:, 1]] - P[IDX[:, 0]], P[IDX[:, 2]] - P[IDX[:, 0]])   # (size times facing, as the winding says)
    _fa *= np.sign((_fa * _tn).sum(1, keepdims=True) + 1e-30)                  # (turned to agree with the normals)
    _use = np.nonzero(((np.abs(_tc[:, 0]) < 0.28) & (_tc[:, 1] > 0.34) & (_tc[:, 1] < 0.69)) & ~_inner)[0]
    _sm = N.copy(); _hv = np.nonzero(_hip > 0)[0]
    for s0 in range(0, len(_hv), 512):
        vv = _hv[s0:s0 + 512]; d2 = ((P[vv, None, :] - _tc[None, _use, :]) ** 2).sum(-1)
        wt = np.where(d2 < 0.025 ** 2, np.exp(-d2 / 0.01 ** 2), 0)
        _sm[vv] = wt @ _fa[_use]
    _sm /= np.maximum(np.linalg.norm(_sm, axis=1, keepdims=True), 1e-12)
    _, G = np.unique(np.round(P / 1e-5).astype(np.int64), axis=0, return_inverse=True); G = G.ravel()
    _sum = np.zeros((G.max() + 1, 3)); np.add.at(_sum, G, N); _avg = _sum[G]
    _avg /= np.maximum(np.linalg.norm(_avg, axis=1, keepdims=True), 1e-9)
    _avg = _avg * (1 - _hip[:, None]) + _sm * _hip[:, None]
    _w = ((0.84 - P[:, 1]) / 0.02).clip(0, 1)[:, None]   # (fading out over 2 cm at the neck)
    N = N * (1 - _w) + _avg * _w; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    print('hips: briefs inner layer', int(_inner.sum()), 'triangles; corners shaded smooth', len(_hv))

    # ---------------------------------------------------------------- where every texel sits on the body
    RES = 1024
    posmap = np.zeros((RES, RES, 3)); normap = np.zeros((RES, RES, 3)); grp = np.zeros((RES, RES), np.int8); filled = np.zeros((RES, RES), bool)
    # which part each corner belongs to, from its skin weights: 0 body, 1 hand, 2 foot, 3 head, 4 arm, 5 leg
    def group_of(nm):
        if 'Hand' in nm: return 1
        if 'Foot' in nm or 'Toe' in nm: return 2
        if nm in ('Head', 'HeadTop_End', 'Neck'): return 3
        if nm.endswith('Arm') or 'ForeArm' in nm: return 4
        if 'Leg' in nm: return 5
        return 0
    JG = np.array([group_of(nm) for nm in names])
    gw = np.zeros((len(P), 6))
    for k in range(4): np.add.at(gw, (np.arange(len(P)), JG[JO[:, k]]), WE[:, k])
    UVp = UV * RES - 0.5
    for t in IDX:
        a, bb, c = UVp[t]
        x0, x1 = int(np.floor(min(a[0], bb[0], c[0]))) - 1, int(np.ceil(max(a[0], bb[0], c[0]))) + 1
        y0, y1 = int(np.floor(min(a[1], bb[1], c[1]))) - 1, int(np.ceil(max(a[1], bb[1], c[1]))) + 1
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, RES - 1), min(y1, RES - 1)
        if x1 < x0 or y1 < y0: continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        d = (bb[1] - c[1]) * (a[0] - c[0]) + (c[0] - bb[0]) * (a[1] - c[1])
        if abs(d) < 1e-12: continue
        l1 = ((bb[1] - c[1]) * (xs - c[0]) + (c[0] - bb[0]) * (ys - c[1])) / d
        l2 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
        l3 = 1 - l1 - l2
        m = (l1 >= -0.02) & (l2 >= -0.02) & (l3 >= -0.02)
        if not m.any(): continue
        L = np.stack([l1[m], l2[m], l3[m]], 1).clip(0, 1); L /= L.sum(1, keepdims=True)
        yy, xx = ys[m], xs[m]
        posmap[yy, xx] = L @ P[t]; normap[yy, xx] = L @ N[t]
        grp[yy, xx] = np.argmax(L @ gw[t], 1); filled[yy, xx] = True
    print('texels on the body', filled.sum())

    # ---------------------------------------------------------------- the suit
    X, Y, Z = posmap[..., 0], posmap[..., 1], posmap[..., 2]
    NY, NZ = normap[..., 1], normap[..., 2]
    col = np.zeros((RES, RES, 3)); col[:] = (0.085, 0.085, 0.10)   # suit black (a touch blue)
    RED, RED_HI, WHITE, BLACK = np.array((0.86, 0.06, 0.12)), np.array((1.0, 0.42, 0.42)), np.array((0.95, 0.95, 0.95)), np.array((0.05, 0.05, 0.06))
    def paint(mask, c): col[mask & filled] = c
    def zig(s, period, amp):   # a zig-zag about 0
        f = (s / period) % 1.0; return amp * (4 * np.abs(f - 0.5) - 1)
    W = 0.0075   # line width (model units: ~1.4 cm on a 1.9 m player)

    # sides of the body: angle round the trunk, the line on each side (x = left/right), zig-zagging down
    trunk = (grp == 0) & (Y > 0.55) & (Y < 0.775) & (np.abs(X) < 0.19)
    cz = -0.015; ang = np.arctan2(np.abs(X), Z - cz); r = np.hypot(X, Z - cz)
    t_side = (ang - np.pi / 2) * r - zig(Y, 0.06, 0.012)
    paint(trunk & (np.abs(t_side) < W / 2), RED)
    # outside of each leg, from the hip to the ankle
    for sd in (1, -1):
        up, ft = JP['LeftUpLeg' if sd > 0 else 'RightUpLeg'], JP['LeftFoot' if sd > 0 else 'RightFoot']
        k = ((Y - ft[1]) / (up[1] - ft[1])).clip(0, 1); lx = ft[0] + (up[0] - ft[0]) * k; lz = ft[2] + (up[2] - ft[2]) * k
        leg = (grp == 5) | ((grp == 0) & (Y < 0.56))
        leg &= (np.sign(X) == sd) & (Y > 0.115) & (Y < 0.56)
        a2 = np.arctan2((X - lx) * sd, Z - lz); r2 = np.hypot(X - lx, Z - lz)
        t = (a2 - np.pi / 2) * r2 - zig(Y, 0.06, 0.012)
        paint(leg & (np.abs(t) < W / 2), RED)
    # top of each arm, shoulder to wrist; red cuffs at the wrists
    for sd in (1, -1):
        A, H = JP['LeftArm' if sd > 0 else 'RightArm'], JP['LeftHand' if sd > 0 else 'RightHand']
        ax = H - A; ln = np.linalg.norm(ax); ax /= ln
        o = np.array([sd, 1.0, 0.0]); o -= ax * (o @ ax); o /= np.linalg.norm(o); q = np.cross(ax, o)
        V = posmap - A; s = V @ ax; rad = V - s[..., None] * ax
        a3 = np.arctan2(rad @ q, rad @ o); r3 = np.linalg.norm(rad, axis=-1)
        arm = ((grp == 4) | (grp == 0)) & (np.sign(X) == sd) & (s > -0.01) & (s < ln - 0.02) & (r3 < 0.06)
        t = a3 * r3 - zig(s, 0.06, 0.010)
        paint(arm & (np.abs(t) < W / 2), RED)
        cuff = (s > ln - 0.035) & (s < ln - 0.018) & (r3 < 0.05)
        paint(cuff, RED)
    # lightning bolt on the chest (front view, x left / y up)
    bolt = np.array([(0.010, 0.782), (-0.030, 0.716), (-0.002, 0.716), (-0.026, 0.656), (0.034, 0.734), (0.008, 0.734), (0.040, 0.782)])
    def inside(px, py, poly):
        res = np.zeros(px.shape, bool); n = len(poly)
        for i in range(n):
            x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % n]
            cross = ((y1 > py) != (y2 > py)) & (px < (x2 - x1) * (py - y1) / (y2 - y1 + 1e-12) + x1)
            res ^= cross
        return res
    front = (grp == 0) & (Z > 0.01) & (NZ > 0.25)
    paint(front & inside(X, Y, bolt), RED)
    paint(front & inside(X, Y, bolt) & ~inside(X + 0.004, Y + 0.004, bolt), RED_HI)   # a lighter edge catching the light
    # the mask: the head and neck stay black; a red visor wraps across the eyes
    head = (grp == 3) | (Y > 0.86)
    paint(head, (0.06, 0.06, 0.075))
    th = np.arctan2(X, Z + 0.005)
    vy = 0.9355 - 0.011 * (th / 1.2) ** 2
    visor = head & (np.abs(th) < 1.25) & (np.abs(Y - vy) < 0.0115) & (Z > -0.02)
    paint(visor, RED)
    paint(visor & (Y - vy > 0.004), RED_HI)
    # the sneakers (painted on unless he wears real ones: --shoe)
    for sd in (() if '--shoe' in sys.argv else (1, -1)):
        ft, tb = JP['LeftFoot' if sd > 0 else 'RightFoot'], JP['LeftToeBase' if sd > 0 else 'RightToeBase']
        shoe = (np.sign(X) == sd) & (Y < 0.108) & (np.abs(X) > 0.03) & ~((grp == 1) | (grp == 4))
        paint(shoe, RED)
        paint(shoe & (Z > tb[2] + 0.004) & (Y < 0.05), BLACK)          # toe box
        paint(shoe & (Z < ft[2] - 0.012) & (Y < 0.085), BLACK)         # heel
        paint(shoe & (Y > 0.093), BLACK)                               # collar
        lace = shoe & (np.abs(X - (ft[0] + tb[0]) / 2) < 0.009) & (Z > ft[2] + 0.01) & (Z < tb[2] + 0.004) & (NY > 0.2) & (Y > 0.03)
        paint(lace & (zig(Z, 0.012, 1) > -0.2), WHITE)                 # laces
        paint(shoe & (Y < 0.0135), WHITE)                              # midsole
        paint(shoe & (NY < -0.55), (0.14, 0.14, 0.16))                  # outsole
    # (no shading is taken from the old texture: its black shorts on bare skin would show through the suit as underwear;
    #  the game's lighting gives the suit its shape)
    # fill the gaps between pieces of the layout with the nearest colour (so seams don't show black or wrong)
    img = (col.clip(0, 1) * 255).astype(np.uint8); have = filled.copy()
    for _ in range(10):
        grow = ~have & (np.roll(have, 1, 0) | np.roll(have, -1, 0) | np.roll(have, 1, 1) | np.roll(have, -1, 1))
        if not grow.any(): break
        acc = np.zeros((RES, RES, 3)); cnt = np.zeros((RES, RES))
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            h2 = np.roll(have, (dy, dx), (0, 1)); c2 = np.roll(img, (dy, dx), (0, 1)).astype(np.float64)
            acc += c2 * h2[..., None]; cnt += h2
        img[grow] = (acc[grow] / cnt[grow][:, None]).astype(np.uint8); have |= grow
    buf = io.BytesIO(); Image.fromarray(img).save(buf, 'JPEG', quality=88); TEX = buf.getvalue()
    Image.fromarray(img).save(out + '.tex.png')
    print('texture bytes', len(TEX))

# ---------------------------------------------------------------- the animations he moves with
KEEP = ['Walk', 'Walk Backward', 'Jog Forward', 'Jog Forward Left', 'Jog Forward Right', 'Jog Left', 'Jog Right', 'Jog Backward',
        'Jog Backward Left', 'Jog Backward Right', 'Sprint', 'Jump', 'Jump Land', 'Pistol Idle', 'Death 02', 'Yes']
INPLACE = [k for k in KEEP if k.startswith(('Walk', 'Jog', 'Sprint'))]
node_to_joint = {k: i for i, k in enumerate(joints)}
anims = []; speeds = {}; dirs = {}   # (dirs: which way each travels, degrees from straight ahead, + to his left)
def qmul(a, b):
    x1, y1, z1, w1 = a.T; x2, y2, z2, w2 = b.T
    return np.stack([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2], 1)
def qrot(q, v):
    u = q[:, :3]; w = q[:, 3:4]; return v + 2 * np.cross(u, np.cross(u, v) + w * v)
par = {}
for i, n in enumerate(j['nodes']):
    for c in n.get('children', []): par[c] = i
rest_t = {k: np.array(j['nodes'][k].get('translation', [0, 0, 0]), np.float64) for k in joints}
rest_r = {k: np.array(j['nodes'][k].get('rotation', [0, 0, 0, 1]), np.float64) for k in joints}
for a in j['animations']:
    if not ALL and a['name'] not in KEEP: continue
    tracks = {}
    for ch in a['channels']:
        tn = ch['target']['node']; path = ch['target']['path']
        if tn not in node_to_joint or path == 'scale': continue
        s = a['samplers'][ch['sampler']]; T = read(s['input'])[:, 0].astype(np.float64); V = read(s['output']).astype(np.float64)
        tracks[(tn, path)] = (T, V)
    # how fast it travels: a foot on the ground slides back under the hips at the clip's speed
    if a['name'] in INPLACE:
        T = next(iter(tracks.values()))[0]; n = len(T)
        Wq = {}; Wp = {}
        order = [k for k in joints]   # (joints are listed parents first)
        for k in order:
            tt = tracks.get((k, 'translation')); rr = tracks.get((k, 'rotation'))
            lt = np.repeat(rest_t[k][None], n, 0) if tt is None else np.array([np.interp(T, tt[0], tt[1][:, c]) for c in range(3)]).T
            if rr is None: lr = np.repeat(rest_r[k][None], n, 0)
            else:
                idx = np.clip(np.searchsorted(rr[0], T), 0, len(rr[0]) - 1); lr = rr[1][idx]
            p = par.get(k)
            if p in Wq: Wq[k] = qmul(Wq[p], lr); Wp[k] = Wp[p] + qrot(Wq[p], lt)
            else: Wq[k] = lr; Wp[k] = lt
        sp = []; dx = []; dz = []
        for ft in ('LeftToeBase', 'RightToeBase'):
            k = joints[names.index(ft)]; fz = Wp[k][:, 2] - Wp[joints[0]][:, 2]; fy = Wp[k][:, 1]
            low = fy < np.percentile(fy, 35)
            v = -np.gradient(fz, T)[low]
            vx = -np.gradient(Wp[k][:, 0] - Wp[joints[0]][:, 0], T)[low]
            sp.append(np.median(np.hypot(v, vx))); dz.append(np.median(v)); dx.append(np.median(vx))
        speeds[a['name']] = float(np.mean(sp)); dirs[a['name']] = round(float(np.degrees(np.arctan2(np.mean(dx), np.mean(dz)))), 1)
    for (tn, path), (T, V) in list(tracks.items()):
        if path == 'translation' and node_to_joint[tn] != 0: del tracks[(tn, path)]; continue   # only the hips move
        if path == 'translation' and a['name'] in INPLACE:
            V = V.copy(); V[:, 0] = V[0, 0]; V[:, 2] = V[0, 2]   # run on the spot (keep the bob up and down)
        if np.abs(V - V[0]).max() < 1e-4:
            rest = rest_t[tn] if path == 'translation' else rest_r[tn]
            if np.abs(V[0] - rest).max() < 1e-4 or (path == 'rotation' and np.abs(V[0] + rest).max() < 1e-4): del tracks[(tn, path)]; continue
            T, V = T[:1], V[:1]
        tracks[(tn, path)] = (T.astype(np.float32), V.astype(np.float32))
    if a['name'] == 'Yes' and not ALL:   # his standing pose: the relaxed stance "Yes" (a thumbs up) starts from, held
        tracks = {k: (np.array([0, 1], np.float32), np.repeat(V[:1], 2, 0)) for k, (T, V) in tracks.items()}
        anims.append(('Idle', tracks)); continue
    anims.append((a['name'], tracks))
print('clips', len(anims), 'speeds', {k: round(v, 3) for k, v in speeds.items()}, 'dirs', dirs)

# ---------------------------------------------------------------- sneakers (--shoe <glb>)
# "Shoe" by adityajaiswal9968 (Sketchfab, CC BY 4.0): one low-top sneaker (a left one, toe +z), in five parts: sole,
# upper, laces, lace tips and lining. The laces are thinned out to a lighter mesh, and each part is given one flat colour (black canvas
# upper, white sole and laces; the upper's texture is only canvas grain and a maker's logo, so it isn't kept). It is
# turned, sized and placed on each of his feet (mirrored for the right one): heel to toe along his foot, a little longer
# and wider than it, sole on the ground. It takes the skin weights of his foot around it, and the parts of his bare
# feet inside it are left out.
SHOE = sys.argv[sys.argv.index('--shoe') + 1] if '--shoe' in sys.argv else None
SHOE_MESH = None
def _qm(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def _loc(n):
    if 'matrix' in n: return np.array(n['matrix'], np.float64).reshape(4, 4).T
    M = np.eye(4); M[:3, :3] = _qm(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1])); M[:3, 3] = n.get('translation', [0, 0, 0]); return M
if SHOE:
    import fast_simplification
    sb = open(SHOE, 'rb').read(); sjl = struct.unpack('<I', sb[12:16])[0]; sj = json.loads(sb[20:20 + sjl]); SBIN = sb[20 + sjl + 8:]
    spar = {}
    for i, n in enumerate(sj['nodes']):
        for c in n.get('children', []): spar[c] = i
    CANVAS, WHITE_, BLACK_ = (0.10, 0.10, 0.11), (0.94, 0.94, 0.93), (0.04, 0.04, 0.04)
    SP_, SI_, SC_ = [], [], []
    for i, n in enumerate(sj['nodes']):
        if 'mesh' not in n: continue
        W = _loc(n); k = i
        while k in spar: k = spar[k]; W = _loc(sj['nodes'][k]) @ W
        for prm in sj['meshes'][n['mesh']]['primitives']:
            p0 = read(prm['attributes']['POSITION'], sj, SBIN).astype(np.float64) @ W[:3, :3].T + W[:3, 3]
            f0 = read(prm['indices'], sj, SBIN).reshape(-1, 3).astype(np.int64)
            mt = sj['materials'][prm.get('material', 0)]['pbrMetallicRoughness']
            c = CANVAS if 'baseColorTexture' in mt else tuple(mt.get('baseColorFactor', [1, 1, 1, 1])[:3])
            if min(c) > 0.9: c = WHITE_
            elif max(c) < 0.02: c = BLACK_
            if len(f0) > 6000: p0, f0 = fast_simplification.simplify(p0, f0, target_reduction=1 - 1200 / len(f0))   # (the laces: 10 000 triangles)
            SI_.append(np.asarray(f0, np.int64) + sum(len(x) for x in SP_)); SP_.append(np.asarray(p0, np.float64)); SC_.append(np.repeat(np.array([c]), len(p0), 0))
    SPp = np.concatenate(SP_); SIp = np.concatenate(SI_); SCp = np.concatenate(SC_)   # (kept as shown: the game draws colours as they are given, as it does the suit's texture)
    lo, hi = SPp.min(0), SPp.max(0); slen, swid = hi[2] - lo[2], hi[0] - lo[0]
    U0, V0, H0 = SPp[:, 0] - (lo[0] + hi[0]) / 2, SPp[:, 2] - lo[2], SPp[:, 1] - lo[1]   # across, heel to toe, up
    fw = lambda pats: sum(WE[:, k] * np.array([any(t in n for t in pats) for n in names])[JO[:, k]] for k in range(4))
    S_P, S_N, S_C, S_J, S_W, S_I = [], [], [], [], [], []
    drop = np.zeros(len(P), bool)
    for sd, LR in ((1, 'Left'), (-1, 'Right')):
        footw = fw([LR + 'Foot', LR + 'Toe'])
        F = P[(footw > 0.5) & (P[:, 1] < JP[LR + 'Foot'][1] + 0.02)]
        te = JP.get(LR + 'Toe_End', JP[LR + 'ToeBase']); d = np.array([te[0] - JP[LR + 'Foot'][0], 0, te[2] - JP[LR + 'Foot'][2]]); d /= np.linalg.norm(d)
        pp = np.array([d[2], 0, -d[0]])                   # across his foot, towards his left
        a, c2 = F @ d, F @ pp; L = a.max() - a.min(); Wd = c2.max() - c2.min()
        s = L * 1.08 / slen; sx = max(s, Wd * 1.18 / swid)
        heel = d * (a.min() - 0.03 * L) + pp * ((c2.max() + c2.min()) / 2)
        u = U0 * sd                                       # (the right shoe is the left one mirrored)
        X = heel[None] + d[None] * (V0 * s)[:, None] + pp[None] * (u * sx)[:, None]; X[:, 1] = H0 * s
        tri = SIp if sd > 0 else SIp[:, ::-1]
        # his bare foot inside the shoe is left out (it would poke through the canvas)
        collar = np.percentile(X[:, 1], 99)
        inside = (footw > 0.5) & (P[:, 1] < collar - 0.012)
        drop |= inside
        # skin weights from his foot and ankle around it
        FM = (fw([LR + 'Foot', LR + 'Toe', LR + 'Leg']) > 0.5) & (P[:, 1] < 0.16) & (np.sign(P[:, 0]) == sd)
        FP, FJ, FW = P[FM], JO[FM], WE[FM]
        acc = np.zeros((len(X), len(names)))
        for s0 in range(0, len(X), 1024):
            d2 = ((X[s0:s0 + 1024, None] - FP[None]) ** 2).sum(-1); o = np.argpartition(d2, 5, 1)[:, :6]; wv = 1 / (np.sqrt(np.take_along_axis(d2, o, 1)) + 0.004)
            for c in range(6):
                for k in range(4): np.add.at(acc, (np.arange(s0, s0 + len(o)), FJ[o[:, c], k]), FW[o[:, c], k] * wv[:, c])
        J4 = np.argsort(-acc, 1)[:, :4]; W4 = np.take_along_axis(acc, J4, 1); W4 /= np.maximum(W4.sum(1, keepdims=True), 1e-12)
        S_I.append(tri + sum(len(x) for x in S_P)); S_P.append(X); S_C.append(SCp); S_J.append(J4); S_W.append(W4)
        print('shoe', LR, 'foot length', round(L, 3), 'width', round(Wd, 3), 'scale', round(s, 5), round(sx, 5), 'collar', round(collar, 3))
    SX = np.concatenate(S_P); SXI = np.concatenate(S_I); SXC = np.concatenate(S_C); SXJ = np.concatenate(S_J); SXW = np.concatenate(S_W)
    # creased normals: each corner gets its own copy per sharp edge (faces more than 40 degrees apart are not smoothed)
    fn = np.cross(SX[SXI[:, 1]] - SX[SXI[:, 0]], SX[SXI[:, 2]] - SX[SXI[:, 0]])
    fu = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-15)
    corner_v = SXI.reshape(-1); corner_f = np.repeat(np.arange(len(SXI)), 3)
    _, grp_ = np.unique(np.round(SX / 1e-6).astype(np.int64), axis=0, return_inverse=True); cg = grp_.ravel()[corner_v]
    order = np.argsort(cg, kind='stable'); cn = np.zeros((len(corner_v), 3)); cosT = np.cos(np.radians(40))
    starts = np.r_[0, np.nonzero(np.diff(cg[order]))[0] + 1, len(order)]
    for g0, g1 in zip(starts[:-1], starts[1:]):
        cc = order[g0:g1]; fus = fu[corner_f[cc]]; fns = fn[corner_f[cc]]
        m = (fus @ fus.T) > cosT; cn[cc] = m @ fns
    cn /= np.maximum(np.linalg.norm(cn, axis=1, keepdims=True), 1e-15)
    key = np.concatenate([corner_v[:, None].astype(np.float64), np.round(cn * 64)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    sv = corner_v[first]
    SHOE_MESH = (SX[sv], cn[first], SXC[sv], SXJ[sv], SXW[sv], inv.reshape(-1, 3))
    print('shoes: corners', len(sv), 'triangles', len(SXI), '; his bare feet left out', int(drop.sum()), 'corners')
    keep_t = ~drop[IDX].all(1)
    IDX = IDX[keep_t]

# ---------------------------------------------------------------- bright orange cargo pants (--pants <glb>)
# "Cargo Pants" by Alexandru Jardan (Sketchfab, CC BY 4.0): a static model in metres, front +z like him. Its pieces (the
# trousers, pockets, flaps and belt loops) are joined into one mesh and fitted to his legs and hips: heights are matched
# at the hem, crotch and waist, each leg follows his leg (centred on it, turned out as his legs are) and every slice is
# widened where his body is wider than the trousers would be at his size, with a little room. Anything still inside him
# is pushed out to just outside his skin (the pockets go along with the cloth under them), and each corner takes the
# skin weights of the closest parts of his hips and legs so the trousers move with him. Their own fabric texture is
# recoloured bright orange (the stitching and seams kept, the folds of the normal map shaded in).
PANTS = sys.argv[sys.argv.index('--pants') + 1] if '--pants' in sys.argv else None
PANTS_MESH = None
if PANTS:
    ORANGE = np.array([1.0, 0.33, 0.0])             # bright orange (as shown in the game, after its cel-shading)
    pb = open(PANTS, 'rb').read(); pjl = struct.unpack('<I', pb[12:16])[0]; pj = json.loads(pb[20:20 + pjl]); PB = pb[20 + pjl + 8:]
    def _qm(q):
        x, y, z, w = q
        return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    def _loc(n):
        if 'matrix' in n: return np.array(n['matrix'], np.float64).reshape(4, 4).T
        M = np.eye(4); M[:3, :3] = _qm(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1])); M[:3, 3] = n.get('translation', [0, 0, 0]); return M
    ppar = {}
    for i, n in enumerate(pj['nodes']):
        for c in n.get('children', []): ppar[c] = i
    QP, QN, QU, QI, QK = [], [], [], [], []
    for i, n in enumerate(pj['nodes']):
        if 'mesh' not in n: continue
        W = _loc(n); k = i
        while k in ppar: k = ppar[k]; W = _loc(pj['nodes'][k]) @ W
        for prm in pj['meshes'][n['mesh']]['primitives']:
            a = prm['attributes']; p0 = read(a['POSITION'], pj, PB).astype(np.float64); n0 = read(a['NORMAL'], pj, PB).astype(np.float64)
            nm3 = np.linalg.inv(W[:3, :3]).T; n1 = n0 @ nm3.T; n1 /= np.maximum(np.linalg.norm(n1, axis=1, keepdims=True), 1e-12)
            QI.append(read(prm['indices'], pj, PB).reshape(-1, 3).astype(np.int64) + sum(len(x) for x in QP))
            QP.append(p0 @ W[:3, :3].T + W[:3, 3]); QN.append(n1); QU.append(read(a['TEXCOORD_0'], pj, PB).astype(np.float64)); QK.append(np.full(len(p0), len(QK)))
    QK = np.concatenate(QK); main = int(np.bincount(QK).argmax())
    QP = np.concatenate(QP); QN = np.concatenate(QN); QU = np.concatenate(QU); QI = np.concatenate(QI)
    QK = (QK != main)                                  # True for the pockets, flaps and loops sewn onto the trousers
    QM = QP[~QK]
    # its hem, crotch and waist, and his
    hemP, waistP = QM[:, 1].min(), QM[:, 1].max()
    ys = np.arange(hemP, waistP, 0.004); crotchP = next(y for y in ys if (np.abs(QM[np.abs(QM[:, 1] - y) < 0.006, 0]) < 0.012).any())
    armw = sum(WE[:, k] * np.array([('Arm' in n or 'Hand' in n or n in ('Head', 'HeadTop_End', 'Neck')) for n in names])[JO[:, k]] for k in range(4))
    fw = lambda pats: sum(WE[:, k] * np.array([any(t in n for t in pats) for n in names])[JO[:, k]] for k in range(4))
    BM = (armw < 0.02) & (P[:, 1] < 0.8)               # his hips and legs (not the hands hanging beside them)
    PB_ = P[BM]
    crotchB = next(y for y in np.arange(0.3, 0.6, 0.003) if (np.abs(PB_[np.abs(PB_[:, 1] - y) < 0.004, 0]) < 0.006).any())
    hemB = JP['LeftFoot'][1] + (0.0 if SHOE_MESH else 0.012); waistB = JP['Hips'][1] + 0.62 * (JP['Spine'][1] - JP['Hips'][1])
    print('pants: hem/crotch/waist', round(hemP, 3), round(crotchP, 3), round(waistP, 3), '-> his', round(hemB, 3), round(crotchB, 3), round(waistB, 3))
    xp, xb = [hemP, crotchP, waistP], [hemB, crotchB, waistB]
    def fy(y):   # heights: piecewise straight, carried on past both ends
        r = np.interp(y, xp, xb)
        r = np.where(y < hemP, hemB + (y - hemP) * (crotchB - hemB) / (crotchP - hemP), r)
        return np.where(y > waistP, waistB + (y - waistP) * (waistB - crotchB) / (waistP - crotchP), r)
    kU = (crotchB - hemB) / (crotchP - hemP)           # its own size at his height
    # slices: the middle and half-size of each leg (below the crotch) and of the hips (above), his and its
    def slices(Q, lo, hi, cr, step):
        H = np.arange(lo, hi + step, step); out = {s: np.zeros((len(H), 4)) for s in (-1, 0, 1)}
        for t, y in enumerate(H):
            sl = Q[np.abs(Q[:, 1] - y) < step * 0.8]
            for s in (-1, 0, 1):
                q = sl if s == 0 else sl[sl[:, 0] * s > 0]
                if len(q) < 3: out[s][t] = np.nan; continue
                x0, x1, z0, z1 = q[:, 0].min(), q[:, 0].max(), q[:, 2].min(), q[:, 2].max()
                out[s][t] = ((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2)
        for s in out:   # (empty slices past either end take the nearest measured one)
            ok = ~np.isnan(out[s][:, 0])
            for c in range(4): out[s][:, c] = np.interp(H, H[ok], out[s][ok, c])
        return H, out
    Hb, SB = slices(PB_, hemB - 0.05, waistB + 0.05, crotchB, 0.008)
    Hp, SP = slices(QM, hemP - 0.02, waistP + 0.02, crotchP, 0.012)
    def at(H, S, y, s, c):
        return np.interp(y, H, S[s][:, c])
    y1 = fy(QP[:, 1]); side = np.where(QP[:, 0] >= 0, 1, -1)
    EASE = 1.18
    def smooth_k(H, kk, r=3):
        k2 = np.convolve(np.pad(kk, r, mode='edge'), np.ones(2 * r + 1) / (2 * r + 1), 'valid'); return k2
    # leg zone and hip zone, each mapped on its own, blended across the crotch
    Xo = np.zeros_like(QP)
    for zone in ('leg', 'hip'):
        R = np.zeros_like(QP)
        for s in ((-1, 1) if zone == 'leg' else (0,)):
            m = (side == s) if s else np.ones(len(QP), bool)
            # how much wider than its own size each slice must be to fit him with room, smoothed up and down
            kx = np.maximum(kU, EASE * np.maximum(SB[s][:, 2], 1e-3) / np.maximum(np.interp(np.interp(Hb, xb, xp), Hp, SP[s][:, 2]), 1e-3))
            kz = np.maximum(kU, EASE * np.maximum(SB[s][:, 3], 1e-3) / np.maximum(np.interp(np.interp(Hb, xb, xp), Hp, SP[s][:, 3]), 1e-3))
            kx, kz = np.minimum(kx, 2.2 * kU), np.minimum(kz, 2.2 * kU)
            if zone == 'leg':   # (above the crotch his "leg" slice is half his hips: hold the leg's last width there)
                below = Hb <= crotchB; kx[~below] = kx[below][-1]; kz[~below] = kz[below][-1]
            kx, kz = smooth_k(Hb, kx), smooth_k(Hb, kz)
            yy = y1[m]; yp = QP[m, 1]
            if zone == 'leg':   # (and the middle of each leg carries on straight up past the crotch)
                yb = np.minimum(yy, crotchB - 0.004); ypc = np.minimum(yp, crotchP - 0.006)
            else: yb, ypc = yy, yp
            cxp, czp = at(Hp, SP, ypc, s, 0), at(Hp, SP, ypc, s, 1); cxb, czb = at(Hb, SB, yb, s, 0), at(Hb, SB, yb, s, 1)
            if zone == 'hip': cxp = cxb = 0
            R[m, 0] = cxb + (QP[m, 0] - cxp) * np.interp(yy, Hb, kx)
            R[m, 2] = czb + (QP[m, 2] - czp) * np.interp(yy, Hb, kz)
        R[:, 1] = y1
        wl = np.clip((crotchP + 0.06 - QP[:, 1]) / 0.12, 0, 1); wl = wl * wl * (3 - 2 * wl)   # 1 in the legs, 0 at the hips
        Xo += R * (wl if zone == 'leg' else 1 - wl)[:, None]
    Q1 = Xo
    # corners that share a place (seams), and the neighbours along the cloth
    _, QG = np.unique(np.round(QP / 1e-5).astype(np.int64), axis=0, return_inverse=True); QG = QG.ravel()
    def nearest(A, B, k=1):   # indices (and squared distances) of the k closest rows of B for each row of A
        ii = np.zeros((len(A), k), np.int64); dd = np.zeros((len(A), k))
        for s0 in range(0, len(A), 256):
            a_ = A[s0:s0 + 256]; d2 = (a_ * a_).sum(1)[:, None] - 2 * a_ @ B.T + (B * B).sum(1)[None]
            o = np.argpartition(d2, k - 1, axis=1)[:, :k] if k > 1 else d2.argmin(1)[:, None]
            dd[s0:s0 + 256] = np.maximum(np.take_along_axis(d2, o, 1), 0); ii[s0:s0 + 256] = o
        return ii, dd
    BN = N[BM] / np.maximum(np.linalg.norm(N[BM], axis=1, keepdims=True), 1e-9)
    OB, ON = PB_, BN
    if SHOE_MESH:   # (the hems also clear the sneakers)
        sk = SHOE_MESH[0][:, 1] > 0.035   # (their upper part and laces: what the hems rest on)
        OB = np.concatenate([PB_, SHOE_MESH[0][sk]]); ON = np.concatenate([BN, SHOE_MESH[1][sk]])
    MARGIN = 0.007
    def push(X, iters=4):
        D = np.zeros_like(X)
        for _ in range(iters):
            ii, _d = nearest(X + D, OB, 3)
            nb = ON[ii].mean(1); nb /= np.maximum(np.linalg.norm(nb, axis=1, keepdims=True), 1e-9); bp = OB[ii].mean(1)
            dep = ((X + D - bp) * nb).sum(1); need = np.clip(MARGIN - dep, 0, None)
            D += nb * need[:, None]
            # the same move for every copy of a seam corner, and smoothed a little along the cloth
            acc = np.zeros((QG.max() + 1, 3)); np.add.at(acc, QG, D); cnt = np.bincount(QG); Dg = acc / cnt[:, None]
            nbr = np.zeros((QG.max() + 1, 3)); nc = np.zeros(QG.max() + 1)
            for e0, e1 in ((0, 1), (1, 2), (2, 0)):
                a0, a1 = QG[QI[:, e0]], QG[QI[:, e1]]
                np.add.at(nbr, a0, Dg[a1]); np.add.at(nbr, a1, Dg[a0]); np.add.at(nc, a0, 1); np.add.at(nc, a1, 1)
            Dn = nbr / np.maximum(nc, 1)[:, None]
            Dg = np.where((np.linalg.norm(Dn, axis=1) > np.linalg.norm(Dg, axis=1))[:, None], 0.5 * (Dg + Dn), Dg)
            D = Dg[QG]
        return D
    D = push(Q1)
    # the pockets, flaps and loops ride on the cloth under them (and never sink into it)
    ii, _d = nearest(Q1[QK], Q1[~QK]); Dm = D[~QK][ii[:, 0]]
    D[QK] = np.where((np.linalg.norm(Dm, axis=1) > np.linalg.norm(D[QK], axis=1))[:, None], Dm, D[QK])
    Q2 = Q1 + D
    print('pants: corners', len(Q2), 'pushed out', int((np.linalg.norm(D, axis=1) > 1e-4).sum()), 'most', round(float(np.linalg.norm(D, axis=1).max()), 4))
    # normals: its own, turned as the cloth around each corner turned
    def gnorm(X):
        fa = np.cross(X[QI[:, 1]] - X[QI[:, 0]], X[QI[:, 2]] - X[QI[:, 0]]); acc = np.zeros((QG.max() + 1, 3))
        for c in range(3): np.add.at(acc, QG[QI[:, c]], fa)
        acc /= np.maximum(np.linalg.norm(acc, axis=1, keepdims=True), 1e-12); return acc[QG]
    n0, n1 = gnorm(QP), gnorm(Q2)
    flip = ((n0 * QN).sum(1) < 0)[:, None]; n0 = np.where(flip, -n0, n0); n1 = np.where(flip, -n1, n1)
    Qn = QN + (n1 - n0); Qn /= np.maximum(np.linalg.norm(Qn, axis=1, keepdims=True), 1e-9)
    # skin weights: the six closest corners of his hips and legs, nearer ones counting more; each trouser leg only from
    # his own leg (with slim legs the inside of one hem is close to the other leg, and would be stretched across to it)
    BJ, BW = JO[BM], WE[BM]; acc = np.zeros((len(Q2), len(names)))
    ii = np.zeros((len(Q2), 6), np.int64); dd = np.zeros((len(Q2), 6))
    for s in (-1, 1):
        other = fw([('Right' if s > 0 else 'Left') + n for n in ('UpLeg', 'Leg', 'Foot', 'Toe')])[BM] > 0.5
        cand = np.nonzero(~other)[0]; m = side == s
        i2, d2_ = nearest(Q2[m], PB_[cand], 6); ii[m] = cand[i2]; dd[m] = d2_
    wv = 1 / (np.sqrt(dd) + 0.004)
    for c in range(6):
        for k in range(4): np.add.at(acc, (np.arange(len(Q2)), BJ[ii[:, c], k]), BW[ii[:, c], k] * wv[:, c])
    QJ = np.argsort(-acc, 1)[:, :4]; QW = np.take_along_axis(acc, QJ, 1); QW /= np.maximum(QW.sum(1, keepdims=True), 1e-12)
    # its fabric, bright orange: the brightness of its own texture around its average, with the normal map's folds
    def pimg(ti):
        v = pj['bufferViews'][pj['images'][pj['textures'][ti]['source']]['bufferView']]
        return Image.open(io.BytesIO(bytes(PB[v.get('byteOffset', 0):][:v['byteLength']]))).convert('RGB')
    pm = pj['materials'][0]; TR = 1024
    base = np.asarray(pimg(pm['pbrMetallicRoughness']['baseColorTexture']['index']).resize((TR, TR), Image.LANCZOS), np.float64) / 255
    L = base @ np.array([0.299, 0.587, 0.114]); L = L / np.median(L)
    shade = np.clip(L, 0.72, 1.4)
    if 'normalTexture' in pm:
        nz = np.asarray(pimg(pm['normalTexture']['index']).resize((TR, TR), Image.LANCZOS), np.float64)[..., 2] / 255 * 2 - 1
        shade = shade * (0.72 + 0.28 * np.clip(nz, 0, 1) ** 2)
    col = np.where(shade[..., None] <= 1, ORANGE[None, None] * shade[..., None], ORANGE + (1 - ORANGE) * np.clip(shade[..., None] - 1, 0, 1) * 0.8)
    pimgo = Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8))
    buf = io.BytesIO(); pimgo.save(buf, 'JPEG', quality=85); PTEX = buf.getvalue(); pimgo.save(out + '.pants.png')
    print('pants texture bytes', len(PTEX))
    PANTS_MESH = (Q2, Qn, QU, QJ, QW, QI)
    # his legs and hips under them sit a few millimetres further in, so they never show through the cloth as he moves
    tk = BM * ((P[:, 1] - hemB - 0.01) / 0.012).clip(0, 1) * ((waistB - 0.01 - P[:, 1]) / 0.012).clip(0, 1)
    P = P - N * (0.004 * tk)[:, None]

# ---------------------------------------------------------------- write the file
blob = bytearray(); views = []; accs = []
def add(arr, target=None, typ=None, ctype=5126, norm=False, mm=False):
    arr = np.ascontiguousarray(arr)
    while len(blob) % 4: blob.append(0)
    off = len(blob); blob.extend(arr.tobytes()); v = {'buffer': 0, 'byteOffset': off, 'byteLength': arr.nbytes}
    if target: v['target'] = target
    views.append(v)
    a = {'bufferView': len(views) - 1, 'componentType': ctype, 'count': arr.shape[0], 'type': typ}
    if norm: a['normalized'] = True
    if mm: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    accs.append(a); return len(accs) - 1
# keep only the corners the triangles use (all of them here) and tidy the weights
wn = WE / np.maximum(WE.sum(1, keepdims=True), 1e-9)
iPos = add(P.astype(np.float32), 34962, 'VEC3', mm=True)
iNor = add((N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)).astype(np.float32), 34962, 'VEC3')
iUV = add(UV.astype(np.float32), 34962, 'VEC2')
iJ = add(JO.astype(np.uint8), 34962, 'VEC4', 5121)
iW = add(np.round(wn * 255).clip(0, 255).astype(np.uint8), 34962, 'VEC4', 5121, norm=True)
iIdx = add(IDX.reshape(-1).astype(np.uint16 if len(P) < 65536 else np.uint32), 34963, 'SCALAR', 5123 if len(P) < 65536 else 5125)
while len(blob) % 4: blob.append(0)
toff = len(blob); blob.extend(TEX); views.append({'buffer': 0, 'byteOffset': toff, 'byteLength': len(TEX)}); iTexView = len(views) - 1
# skeleton: copy the joint nodes (parents first), rename them
nodes = [{'name': 'Redline', 'children': []}]
jmap = {}
for k in joints: jmap[k] = len(nodes); nodes.append({'name': clean(j['nodes'][k]['name'])})
for k in joints:
    n0 = j['nodes'][k]; n1 = nodes[jmap[k]]
    for key in ('translation', 'rotation', 'scale'):
        if key in n0: n1[key] = n0[key]
    if k in NEWT: n1['translation'] = NEWT[k]   # (the new body's bone lengths)
    kids = [jmap[c] for c in n0.get('children', []) if c in jmap]
    if kids: n1['children'] = kids
    if par.get(k) not in jmap: nodes[0]['children'].append(jmap[k])
iIBM = add(IBM.transpose(0, 2, 1).reshape(-1, 16).astype(np.float32), None, 'MAT4')
mesh_node = len(nodes); nodes.append({'name': 'RedlineBody', 'mesh': 0, 'skin': 0}); nodes[0]['children'].append(mesh_node)
G = {'asset': {'version': '2.0', 'generator': 'FortDay tools/redline_model.py',
               'extras': {'source': 'Realistic Male Character - Survivor by alveszzf93 (Sketchfab), Sketchfab Standard licence; suit painted for FortDay'}},
     'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes,
     'meshes': [{'name': 'RedlineBody', 'primitives': [{'attributes': {'POSITION': iPos, 'NORMAL': iNor, 'TEXCOORD_0': iUV, 'JOINTS_0': iJ, 'WEIGHTS_0': iW}, 'indices': iIdx, 'material': 0}]}],
     'materials': [{'name': 'redline_suit', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.8}}],
     'textures': [{'source': 0, 'sampler': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
     'images': [{'bufferView': iTexView, 'mimeType': 'image/jpeg'}],
     'skins': [{'joints': [jmap[k] for k in joints], 'inverseBindMatrices': iIBM}],
     'animations': [], 'extras': {'speeds': {k: v * HIPS_K for k, v in speeds.items()}}}
if BODY: G['asset']['extras']['body'] = 'Man Rigged by Casco (Sketchfab), CC BY 4.0, rigged on the survivor skeleton for FortDay'
if PANTS_MESH:   # the trousers: a second mesh on the same skeleton, with their own orange fabric
    Q2, Qn, QU, QJ, QW, QI = PANTS_MESH
    a = {'POSITION': add(Q2.astype(np.float32), 34962, 'VEC3', mm=True), 'NORMAL': add(Qn.astype(np.float32), 34962, 'VEC3'),
         'TEXCOORD_0': add(QU.astype(np.float32), 34962, 'VEC2'), 'JOINTS_0': add(QJ.astype(np.uint8), 34962, 'VEC4', 5121),
         'WEIGHTS_0': add(np.round(QW * 255).clip(0, 255).astype(np.uint8), 34962, 'VEC4', 5121, norm=True)}
    ii = add(QI.reshape(-1).astype(np.uint16 if len(Q2) < 65536 else np.uint32), 34963, 'SCALAR', 5123 if len(Q2) < 65536 else 5125)
    while len(blob) % 4: blob.append(0)
    o2 = len(blob); blob.extend(PTEX); views.append({'buffer': 0, 'byteOffset': o2, 'byteLength': len(PTEX)})
    G['images'].append({'bufferView': len(views) - 1, 'mimeType': 'image/jpeg'})
    G['textures'].append({'source': 1, 'sampler': 1}); G['samplers'].append({'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497})
    G['materials'].append({'name': 'redline_pants', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 1}, 'metallicFactor': 0, 'roughnessFactor': 0.85}})
    G['meshes'].append({'name': 'RedlinePants', 'primitives': [{'attributes': a, 'indices': ii, 'material': 1}]})
    nodes.append({'name': 'RedlinePants', 'mesh': 1, 'skin': 0}); nodes[0]['children'].append(len(nodes) - 1)
    G['asset']['extras']['pants'] = 'Cargo Pants by Alexandru Jardan (Sketchfab), CC BY 4.0, recoloured orange for FortDay'
if SHOE_MESH:   # the sneakers: one more mesh on the skeleton, coloured part by part
    X, Xn, Xc, XJ, XW, XI = SHOE_MESH
    a = {'POSITION': add(X.astype(np.float32), 34962, 'VEC3', mm=True), 'NORMAL': add(Xn.astype(np.float32), 34962, 'VEC3'),
         'COLOR_0': add(Xc.astype(np.float32), 34962, 'VEC3'), 'JOINTS_0': add(XJ.astype(np.uint8), 34962, 'VEC4', 5121),
         'WEIGHTS_0': add(np.round(XW * 255).clip(0, 255).astype(np.uint8), 34962, 'VEC4', 5121, norm=True)}
    ii = add(XI.reshape(-1).astype(np.uint16 if len(X) < 65536 else np.uint32), 34963, 'SCALAR', 5123 if len(X) < 65536 else 5125)
    G['materials'].append({'name': 'redline_shoes', 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.8}})
    G['meshes'].append({'name': 'RedlineShoes', 'primitives': [{'attributes': a, 'indices': ii, 'material': len(G['materials']) - 1}]})
    nodes.append({'name': 'RedlineShoes', 'mesh': len(G['meshes']) - 1, 'skin': 0}); nodes[0]['children'].append(len(nodes) - 1)
    G['asset']['extras']['shoes'] = 'Shoe by adityajaiswal9968 (Sketchfab), CC BY 4.0, recoloured (logo left out) for FortDay'
for name, tracks in anims:
    samplers, channels = [], []
    for (tn, path), (T, V) in tracks.items():
        if path == 'translation': V = V * np.float32(HIPS_K)
        it = add(T.reshape(-1, 1), None, 'SCALAR', mm=True); iv = add(V, None, 'VEC4' if path == 'rotation' else 'VEC3')
        samplers.append({'input': it, 'output': iv, 'interpolation': 'LINEAR'}); channels.append({'sampler': len(samplers) - 1, 'target': {'node': jmap[tn], 'path': path}})
    G['animations'].append({'name': name, 'samplers': samplers, 'channels': channels})
G['accessors'] = accs; G['bufferViews'] = views
while len(blob) % 4: blob.append(0)
G['buffers'] = [{'byteLength': len(blob)}]
js = json.dumps(G, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
with open(out, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(bytes(blob))
print('wrote', out, (12 + 16 + len(js) + len(blob)) / 1e6, 'MB')
