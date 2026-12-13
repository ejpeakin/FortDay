#!/usr/bin/env python3
"""Makes Redline's detailed body (assets/redline.glb), the dev skin, from the uploaded "Realistic Male Character - Survivor"
(alveszzf93 on Sketchfab, Sketchfab Standard licence) as the user re-exported it, rigged and with its own animations.

usage: PYTHONPATH=<folder with numpy> python3 tools/redline_model.py <survivor.glb> <out.glb> [--all-clips] [--model <model.glb> [--skin <hex>] [--sneakers <sneaker.glb>]] [--body <man.glb> [--skin <hex>] [--dreads]] [--pants <cargo_pants.glb>] [--shoe <shoe.glb>] [--shirt <shirt.glb>]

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
With --shirt he wears a white long-sleeve shirt ("Nike Long Sleeve Shirt" by Pedro240sx, CC BY 4.0; logo left out) with
a black 999 in an orange circle on the back.
With --pants and --shoe he also wears bright orange cargo pants ("Cargo Pants" by Alexandru Jardan, CC BY 4.0) and black
sneakers ("Shoe" by adityajaiswal9968, CC BY 4.0) fitted to his body, each a mesh of its own on his skeleton (see their
sections below). The shoes need fast_simplification (pip) and the lines below run without -I so PYTHONPATH counts:
  PYTHONPATH=<numpy, Pillow, fast_simplification> python3 -P tools/redline_model.py survivor.glb assets/redline.glb --body man_rigged.glb --skin 5a3825 --dreads --pants cargo_pants.glb --shoe shoe.glb --shirt long_sleeve_shirt.glb
With --model the survivor again gives only its skeleton and animations, and the whole of him (body, hair, clothes) is
another rigged model (his current look: the uploaded model by kylenlanghamrap, CC BY 4.0; see its section below):
  PYTHONPATH=<numpy, Pillow, fast_simplification, scikit-image> python3 -P tools/redline_model.py survivor.glb assets/redline.glb --model model.glb --skin 5a3825 --sneakers sneaker.glb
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
NEWT = {}; HIPS_K = 1.0; DREADS = '--dreads' in sys.argv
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
        if DREADS and 'Hair' in (n.get('name') or ''): continue   # (the dreads take the place of its hair)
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
    # his skin tone (--skin <hex>, e.g. 5a3825 for deep brown): every skin-coloured texel of the body takes that colour,
    # keeping its own light and shade (the eyes, teeth, briefs and hair are left as they are)
    if '--skin' in sys.argv:
        hx = sys.argv[sys.argv.index('--skin') + 1].lstrip('#'); tone = np.array([int(hx[i:i + 2], 16) for i in (0, 2, 4)]) / 255
        A = np.asarray(BIMG, np.float64) / 255; r_, g_, b_ = A[..., 0], A[..., 1], A[..., 2]; mx = A.max(2); mn = A.min(2)
        sat = (mx - mn) / np.maximum(mx, 1e-6); Hh, Ww = mx.shape
        U_ = (np.arange(Ww) + 0.5)[None] / Ww; V_ = (np.arange(Hh) + 0.5)[:, None] / Hh
        body_uv = U_ < 0.5 / umax
        eyes = (U_ > 0.245 / umax) & (U_ < 0.305 / umax) & (V_ > 0.69)
        skin_ = body_uv & ~eyes & (r_ >= g_) & (g_ >= b_ * 0.85) & (sat > 0.12) & (sat < 0.8) & (mx > 0.18)
        Lk = A @ np.array([0.3, 0.59, 0.11]); med = np.median(Lk[skin_])
        soft = np.asarray(Image.fromarray((skin_ * 255).astype(np.uint8)).filter(__import__('PIL.ImageFilter', fromlist=['x']).GaussianBlur(1.5)), np.float64)[..., None] / 255
        newc = np.clip(tone[None, None] * (Lk / med)[..., None] ** 0.85, 0, 1)
        A = A * (1 - soft) + newc * soft
        BIMG = Image.fromarray((A * 255).astype(np.uint8))
        print('new body: skin tone', hx, 'on', int(skin_.sum()), 'texels')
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
    # a slimmer build: his belly and waist drawn in towards his spine (most at the belly, less up the chest, none at the neck)
    tw = sum(WE[:, k] * np.array([n == 'Hips' or n.startswith('Spine') for n in names])[JO[:, k]] for k in range(4))
    sj = sorted([JP[n] for n in names if n == 'Hips' or n.startswith('Spine')] + [JP['Neck']], key=lambda q: q[1]); sj = np.array(sj)
    cx_ = np.interp(P[:, 1], sj[:, 1], sj[:, 0]); cz_ = np.interp(P[:, 1], sj[:, 1], sj[:, 2])
    yh, ys1, yn = JP['Hips'][1], sj[len(sj) // 2][1], JP['Neck'][1]
    amt = np.interp(P[:, 1], [yh - 0.08, yh, ys1, yn - 0.02, yn], [0, 1, 1, 0.35, 0]) * np.clip(tw, 0, 1)
    fz = np.where(P[:, 2] > cz_, 0.82, 0.94); fx = 0.9
    P = P.copy(); P[:, 0] = cx_ + (P[:, 0] - cx_) * (1 - (1 - fx) * amt); P[:, 2] = cz_ + (P[:, 2] - cz_) * (1 - (1 - fz) * amt)
    print('new body: slimmed', int((amt > 0.05).sum()), 'corners')


# ---------------------------------------------------------------- a whole new look (--model <glb>)
# A rigged character with his clothes on (the uploaded "JUICE WRLD MODEL GIVE CREDITS TO KYLENVR" by kylenlanghamrap, CC BY
# 4.0): his body, dreads, a puffer jacket over a tee, a chain, pants and shoes, nine pieces on one skeleton of its own, with
# no colours. It is moved onto the survivor's skeleton (whose animations he keeps): each of its bones is matched to the
# survivor's bone in the same place, the survivor is posed to stand the way it stands (arms, legs, neck turned to point
# the same ways), and every corner keeps its own skin weights, on the matching survivor bones. Each piece is coloured:
# brown skin, black dreads with golden orange tips, a black goatee, dark glasses, a black puffer jacket with a black 999 in
# a white circle on the back, a purple tee, a gold chain, black pants, and white sneakers (--sneakers, below; without it
# the model's own shoes, red with white soles). The jacket is a mesh of its own with its own texture; everything else is
# one mesh coloured corner by corner.
MODEL = sys.argv[sys.argv.index('--model') + 1] if '--model' in sys.argv else None
HEM_TUCK = 0.08   # (how far below the top of each sneaker his pants hems are cut, as a share of the sneaker's height)
MODEL_JACKET = None
if MODEL:
    def _qm2(q):
        x, y, z, w = q
        return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    def _loc2(n):
        if 'matrix' in n: return np.array(n['matrix'], np.float64).reshape(4, 4).T
        M = np.eye(4); M[:3, :3] = _qm2(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1])); M[:3, 3] = n.get('translation', [0, 0, 0]); return M
    mb = open(MODEL, 'rb').read(); mjl = struct.unpack('<I', mb[12:16])[0]; mj = json.loads(mb[20:20 + mjl]); MBIN = mb[20 + mjl + 8:]
    mpar = {}
    for i, n in enumerate(mj['nodes']):
        for c in n.get('children', []): mpar[c] = i
    def mworld(k):
        W = _loc2(mj['nodes'][k])
        while k in mpar: k = mpar[k]; W = _loc2(mj['nodes'][k]) @ W
        return W
    msk = mj['skins'][0]; mjo = msk['joints']; mIBM = read(msk['inverseBindMatrices'], mj, MBIN).reshape(-1, 4, 4).transpose(0, 2, 1).astype(np.float64)
    mnames = [(mj['nodes'][k].get('name') or '').strip() for k in mjo]
    MJW = np.array([mworld(k) for k in mjo]); MSK = MJW @ mIBM          # (each bone as it stands, and the move of each for the skin)
    def mbase(nm):   # 'Bip01 L Clavicle_010_014' -> ('Left', 'Clavicle')
        b0 = nm.rsplit('_', 2)[0].replace('Bip01 ', '').strip()
        if b0.startswith('L '): return 'Left', b0[2:].strip()
        if b0.startswith('R '): return 'Right', b0[2:].strip()
        return '', b0
    # its bones -> the survivor's
    def mto(nm):
        sd, b1 = mbase(nm)
        t = {'Pelvis': 'Hips', 'Spine': 'Spine', 'Spine1': 'Spine2', 'Neck': 'Neck', 'Head': 'Head', 'Jaw': 'Head', 'Jaw_end': 'Head',
             'Clavicle': 'Shoulder', 'UpperArm': 'Arm', 'ForeArm': 'ForeArm', 'Hand': 'Hand', 'Thigh': 'UpLeg', 'Calf': 'Leg', 'Foot': 'Foot',
             'Toe0': 'ToeBase', 'Toe0_end': 'ToeBase', 'Belly': 'Spine1', 'Belly_end': 'Spine1', 'breast': 'Spine2', 'breast_end': 'Spine2'}.get(b1)
        if b1.startswith('Finger'): t = 'Hand'
        if b1.startswith('Brow'): t = 'Head'
        if t is None: return 'Hips'
        return (sd + t) if t in ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase') else t
    ni = {n: i for i, n in enumerate(names)}
    MAP = np.array([ni[mto(n)] for n in mnames])
    # its pieces, as it stands
    parts = []
    for i, n in enumerate(mj['nodes']):
        if 'mesh' not in n or 'skin' not in n: continue
        for prm in mj['meshes'][n['mesh']]['primitives']:
            a = prm['attributes']; p0 = read(a['POSITION'], mj, MBIN).astype(np.float64); n0 = read(a['NORMAL'], mj, MBIN).astype(np.float64)
            j0 = read(a['JOINTS_0'], mj, MBIN).astype(np.int64); w0 = read(a['WEIGHTS_0'], mj, MBIN).astype(np.float64)
            A = np.zeros((len(p0), 4, 4))
            for k in range(4): A += w0[:, k, None, None] * MSK[j0[:, k]]
            X = np.einsum('nij,nj->ni', A[:, :3, :], np.c_[p0, np.ones(len(p0))]); Xn = np.einsum('nij,nj->ni', A[:, :3, :3], n0)
            Xn /= np.maximum(np.linalg.norm(Xn, axis=1, keepdims=True), 1e-12)
            parts.append(dict(P=X, N=Xn, UV=read(a['TEXCOORD_0'], mj, MBIN).astype(np.float64), J=j0, W=w0, I=read(prm['indices'], mj, MBIN).reshape(-1, 3).astype(np.int64)))
    # it faces along +x: turned a quarter round to face +z like the survivor (its left hand to +x)
    RY = np.array([[0, 0, -1.0], [0, 1, 0], [1.0, 0, 0]])
    for q in parts: q['P'] = q['P'] @ RY.T; q['N'] = q['N'] @ RY.T
    MJW = MJW.copy(); MJW[:, :3, 3] = MJW[:, :3, 3] @ RY.T
    allP = np.concatenate([q['P'] for q in parts])
    # his size: as tall as the survivor, standing on the ground, his hips over the survivor's
    WB = np.linalg.inv(IBM); sc = (P[:, 1].max() - P[:, 1].min()) / (allP[:, 1].max() - allP[:, 1].min())
    pel = MJW[[mbase(n)[1] for n in mnames].index('Pelvis')][:3, 3]
    off = np.array([WB[names.index('Hips')][0, 3] - pel[0] * sc, -allP[:, 1].min() * sc, WB[names.index('Hips')][2, 3] - pel[2] * sc])
    for q in parts: q['P'] = q['P'] * sc + off
    MJP = MJW[:, :3, 3] * sc + off
    # where each survivor bone goes: on its match
    JN = WB[:, :3, 3].copy(); have = {}
    for mi_, si in enumerate(MAP):
        if mbase(mnames[mi_])[1] in ('Pelvis', 'Spine', 'Spine1', 'Neck', 'Head', 'Clavicle', 'UpperArm', 'ForeArm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0') and si not in have: have[si] = MJP[mi_]
    for si, q in have.items(): JN[si] = q
    jix = {k: i for i, k in enumerate(joints)}; npar_ = {}
    for i, n in enumerate(j['nodes']):
        for c in n.get('children', []): npar_[c] = i
    JPAR = [jix.get(npar_.get(k), -1) for k in joints]
    kids = [[] for _ in joints]
    for i, p_ in enumerate(JPAR):
        if p_ >= 0: kids[p_].append(i)
    def below(i):
        out_ = [i]
        for s0 in out_: out_.extend(kids[s0])
        return out_
    def rot_to(a, b):
        a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b
        if np.linalg.norm(v) < 1e-9: return np.eye(3)
        K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
    # the survivor posed to stand as it stands: each limb bone turned to point where its match points
    WT = WB.copy()
    chain = [('Spine2', 'Neck'), ('Neck', 'Head')] + [(sd + a_, sd + b_) for sd in ('Left', 'Right') for a_, b_ in (('Shoulder', 'Arm'), ('Arm', 'ForeArm'), ('ForeArm', 'Hand'), ('UpLeg', 'Leg'), ('Leg', 'Foot'), ('Foot', 'ToeBase'))]
    for a_, b_ in chain:
        ia, ib = ni[a_], ni[b_]
        if ia not in have or ib not in have: continue
        R = rot_to(WT[ib][:3, 3] - WT[ia][:3, 3], have[ib] - have[ia]); M = np.eye(4); M[:3, :3] = R; M[:3, 3] = WT[ia][:3, 3] - R @ WT[ia][:3, 3]
        for d in below(ia): WT[d] = M @ WT[d]
    # the bones it has none of: Spine1 between its neighbours, the rest (fingers, toe and head ends) carried with their parent
    s0_, s2_ = ni['Spine'], ni['Spine2']
    for i, k in enumerate(joints):
        if i in have: continue
        if i == ni['Spine1']:
            f = np.linalg.norm(WT[i][:3, 3] - WT[s0_][:3, 3]) / max(np.linalg.norm(WT[s2_][:3, 3] - WT[s0_][:3, 3]), 1e-9); JN[i] = JN[s0_] + (JN[s2_] - JN[s0_]) * f
        elif JPAR[i] >= 0: JN[i] = JN[JPAR[i]] + (WT[i][:3, 3] - WT[JPAR[i]][:3, 3])
    WN = WT.copy(); WN[:, :3, 3] = JN
    for i, k in enumerate(joints):
        p_ = JPAR[i]; Lm = (np.linalg.inv(WN[p_]) @ WN[i]) if p_ >= 0 else WN[i]
        NEWT[k] = Lm[:3, 3].tolist()
    HIPS_K = float(JN[ni['Hips']][1] / WB[ni['Hips']][1, 3])
    print('model: pieces', len(parts), 'corners', len(allP), 'scale', round(float(sc), 5), 'hips', JN[ni['Hips']].round(3), 'clip hips x', round(HIPS_K, 3))
    print('model: left hand', JN[ni['LeftHand']].round(3), 'right hand', JN[ni['RightHand']].round(3), 'survivor left hand', WB[ni['LeftHand']][:3, 3].round(3))
    # skin weights: its own, on the matching survivor bones
    for q in parts:
        acc = np.zeros((len(q['P']), len(names)))
        for k in range(4): np.add.at(acc, (np.arange(len(q['P'])), MAP[q['J'][:, k]]), q['W'][:, k])
        q['SJ'] = np.argsort(-acc, 1)[:, :4]; q['SW'] = np.take_along_axis(acc, q['SJ'], 1); q['SW'] /= np.maximum(q['SW'].sum(1, keepdims=True), 1e-12)
    # his sneakers (--sneakers <glb>): the uploaded CC BY "Air Force 1 [Download]" by SimplHD in place of the model's own
    # shoes. Only its shape is used, all in plain white: no textures, and its maker's marks (the leather logo on the side,
    # the tag on the laces, the stripe on the sole) left out. Its stitches and holes go, the rest is cut down to a few
    # thousand triangles, and a copy is fitted over each of the model's shoes (as long, wide and tall, turned the same
    # way, the other foot's mirrored), each corner taking the skin weights of the closest corner of that shoe.
    SNEAKERS = sys.argv[sys.argv.index('--sneakers') + 1] if '--sneakers' in sys.argv else None
    if SNEAKERS:
        import fast_simplification
        sb = open(SNEAKERS, 'rb').read(); sjl = struct.unpack('<I', sb[12:16])[0]; sj = json.loads(sb[20:20 + sjl]); SBIN = sb[20 + sjl + 8:]
        spar = {}
        for i, n in enumerate(sj['nodes']):
            for c in n.get('children', []): spar[c] = i
        def sworld(k):
            W = _loc2(sj['nodes'][k])
            while k in spar: k = spar[k]; W = _loc2(sj['nodes'][k]) @ W
            return W
        def pieces(P_, I_):   # (which joined piece each corner is on)
            lab = np.arange(len(P_)); E_ = np.concatenate([I_[:, [0, 1]], I_[:, [1, 2]], I_[:, [2, 0]]])
            for _ in range(3000):
                l2 = lab.copy(); np.minimum.at(l2, E_[:, 0], lab[E_[:, 1]]); np.minimum.at(l2, E_[:, 1], lab[E_[:, 0]])
                if (l2 == lab).all(): break
                lab = l2
            return lab
        def tidy(I_):   # (no flat or repeated triangles)
            I_ = I_[(I_[:, 0] != I_[:, 1]) & (I_[:, 1] != I_[:, 2]) & (I_[:, 2] != I_[:, 0])]
            return I_[np.sort(np.unique(np.sort(I_, 1), axis=0, return_index=True)[1])]
        DROP_MATS = ('black_leather', 'Material.021')   # the leather logo on its side, the metal tag on the laces
        objs = []
        for k, n in enumerate(sj['nodes']):
            if 'mesh' not in n: continue
            W = sworld(k)
            for prm in sj['meshes'][n['mesh']]['primitives']:
                mt = sj['materials'][prm['material']] if 'material' in prm else {}
                pbr = mt.get('pbrMetallicRoughness', {})
                # its marks: those, and the stripes on the sole (plain dark colours)
                if mt.get('name') in DROP_MATS or ('baseColorTexture' not in pbr and max(pbr.get('baseColorFactor', [1])[:3]) < 0.2): continue
                P_ = read(prm['attributes']['POSITION'], sj, SBIN).astype(np.float64); P_ = P_ @ W[:3, :3].T + W[:3, 3]
                I_ = read(prm['indices'], sj, SBIN).reshape(-1, 3).astype(np.int64)
                _, first, inv = np.unique(np.round(P_ / 1e-4).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
                P_ = P_[first]; I_ = tidy(inv[I_])
                lab = pieces(P_, I_); _, pc = np.unique(lab, return_inverse=True); pc = pc.ravel()
                mn = np.full((pc.max() + 1, 3), 1e9); mx = np.full((pc.max() + 1, 3), -1e9); np.minimum.at(mn, pc, P_); np.maximum.at(mx, pc, P_)
                I_ = I_[(np.linalg.norm(mx - mn, axis=1) > 3.0)[pc[I_[:, 0]]]]   # (pieces under a tenth of its length go)
                used = np.unique(I_); re = -np.ones(len(P_), np.int64); re[used] = np.arange(len(used))
                if len(used): objs.append((P_[used], re[I_]))
        # one clean closed shape from all that (its many layers, lining and laces would each catch the outline): its
        # surface marked on a grid of small cubes, made solid from its sole up (the opening at the top closed), smoothed and wrapped
        from scipy import ndimage
        from skimage.measure import marching_cubes
        AP = np.concatenate([o[0] for o in objs]); AT = np.concatenate([o[0][o[1]] for o in objs])   # (corners; triangles' corners)
        lo_, hi_ = AP.min(0), AP.max(0); h_ = (hi_ - lo_).max() / 130; pad = 6
        dims = np.ceil((hi_ - lo_) / h_).astype(int) + 2 * pad; G = np.zeros(dims, bool)
        ar = np.linalg.norm(np.cross(AT[:, 1] - AT[:, 0], AT[:, 2] - AT[:, 0]), axis=1) / 2; ns = np.clip(np.ceil(ar / (h_ * h_ * 0.25)), 1, 400).astype(int)
        rng_ = np.random.default_rng(7); tri = np.repeat(np.arange(len(AT)), ns); r1, r2 = rng_.random(len(tri)), rng_.random(len(tri)); fl = r1 + r2 > 1; r1[fl], r2[fl] = 1 - r1[fl], 1 - r2[fl]
        pts = np.concatenate([AT[tri, 0] + r1[:, None] * (AT[tri, 1] - AT[tri, 0]) + r2[:, None] * (AT[tri, 2] - AT[tri, 0]), AP])
        ix = np.floor((pts - lo_) / h_).astype(int) + pad; G[ix[:, 0], ix[:, 1], ix[:, 2]] = True
        ball = lambda r: np.linalg.norm(np.mgrid[-r:r + 1, -r:r + 1, -r:r + 1], axis=0) <= r
        G = ndimage.binary_closing(ndimage.binary_dilation(G, ball(1)), ball(3))
        yy = np.arange(dims[1])[None, :, None]; lo_y = G.argmax(1)[:, None, :]; hi_y = (dims[1] - 1 - G[:, ::-1, :].argmax(1))[:, None, :]
        G = G.any(1)[:, None, :] & (yy >= lo_y) & (yy <= hi_y)   # (solid from the bottom of the sole to the top, the opening closed)
        G = ndimage.binary_erosion(G, ball(1)); lab_, nl_ = ndimage.label(G)   # (back to its size)
        if nl_ > 1: G = lab_ == (np.bincount(lab_.ravel())[1:].argmax() + 1)   # (one piece)
        F = ndimage.gaussian_filter(G.astype(np.float32), 1.3)
        V_, F_, _, _ = marching_cubes(F, 0.5); SP_ = (V_ - pad) * h_ + lo_; SI_ = F_[:, ::-1].astype(np.int64)
        SP_, SI_ = fast_simplification.simplify(SP_.astype(np.float32), SI_.astype(np.int32), target_reduction=1 - 3500 / len(SI_)); SP_ = SP_.astype(np.float64); SI_ = SI_.astype(np.int64)
        fc = np.cross(SP_[SI_[:, 1]] - SP_[SI_[:, 0]], SP_[SI_[:, 2]] - SP_[SI_[:, 0]])
        if (fc * (SP_[SI_].mean(1) - SP_.mean(0))).sum() < 0: SI_ = SI_[:, ::-1]   # (its triangles facing out)
        # its own way round: length along z, the toe at the lower end, and which foot (the toe's tip leans to the big toe)
        if SP_[SP_[:, 2] > SP_[:, 2].mean(), 1].max() > SP_[SP_[:, 2] < SP_[:, 2].mean(), 1].max(): SP_[:, 2] *= -1; SP_[:, 0] *= -1   # (toe to +z)
        ext = SP_.max(0) - SP_.min(0); mid = (SP_.max(0) + SP_.min(0)) / 2
        tip = SP_[SP_[:, 2] > SP_[:, 2].max() - 0.04 * ext[2]].mean(0)
        right_ = tip[0] > mid[0]   # (its big toe to its left: a right shoe)
        q0 = parts[0]; side = np.sign(q0['P'][:, 0] - JN[ni['Hips']][0])
        NP, NI, NJ, NW = [], [], [], []; base_ = 0
        for sd in (1, -1):   # his left foot (+x), then his right
            m = side == sd; Q_ = q0['P'][m]
            c2 = Q_[:, [0, 2]].mean(0); C2 = np.cov((Q_[:, [0, 2]] - c2).T); ev, evec = np.linalg.eigh(C2); ax = evec[:, 1]
            if ax[1] < 0: ax = -ax   # (pointing forward)
            perp = np.array([ax[1], -ax[0]])   # (+x when he points along +z)
            u = (Q_[:, [0, 2]] - c2) @ ax; v = (Q_[:, [0, 2]] - c2) @ perp
            L_, W_, H_ = u.max() - u.min(), v.max() - v.min(), Q_[:, 1].max() - Q_[:, 1].min()
            S_ = (SP_ - mid) / ext; flip = (sd > 0) == right_   # (his left foot wears a left shoe)
            if flip: S_[:, 0] *= -1
            x_ = S_[:, 0] * W_ + (v.max() + v.min()) / 2; z_ = S_[:, 2] * L_ + (u.max() + u.min()) / 2
            X_ = np.zeros((len(S_), 3)); X_[:, [0, 2]] = c2 + np.outer(x_, perp) + np.outer(z_, ax); X_[:, 1] = Q_[:, 1].min() + (S_[:, 1] + 0.5) * H_
            I2 = SI_[:, ::-1] if flip else SI_
            # skin weights: from the closest corner of the shoe it covers
            near = np.zeros(len(X_), np.int64)
            for a0 in range(0, len(X_), 2000):
                near[a0:a0 + 2000] = (((X_[a0:a0 + 2000, None, :] - Q_[None, :, :]) ** 2).sum(-1)).argmin(1)
            NP.append(X_); NI.append(I2 + base_); NJ.append(q0['SJ'][m][near]); NW.append(q0['SW'][m][near]); base_ += len(X_)
        X_ = np.concatenate(NP); I_ = np.concatenate(NI); N_ = np.zeros_like(X_); fn = np.cross(X_[I_[:, 1]] - X_[I_[:, 0]], X_[I_[:, 2]] - X_[I_[:, 0]])
        for k in range(3): np.add.at(N_, I_[:, k], fn)
        N_ /= np.maximum(np.linalg.norm(N_, axis=1, keepdims=True), 1e-12)
        parts[0] = dict(P=X_, N=N_, UV=np.zeros((len(X_), 2)), I=I_, SJ=np.concatenate(NJ), SW=np.concatenate(NW), sneaker=True)
        # where his sole is (its bottom third, a brighter white), and the bits of his pants inside the shoes go (the model's
        # own shoes came higher up his ankle, so the hems reached lower than these collars and poked through at the heel)
        parts[0]['soleK'] = np.concatenate([np.clip((0.33 - (p_[:, 1] - p_[:, 1].min()) / max(np.ptp(p_[:, 1]), 1e-9)) / 0.03, 0, 1) for p_ in NP])
        # The hems are cut cleanly, one plane per shoe: fitted to the top of the shoe (higher at the heel, lower toward the
        # toe, as a collar runs) and a little below it, so the hem tucks just inside the shoe all the way round. A pants
        # triangle across the plane is cut exactly on it (whole triangles left out made a ragged, zig-zag hem).
        q1 = parts[1]; s1 = np.full(len(q1['P']), 1.0)
        for p_, xi in zip(NP, NI):
            lo2, hi2 = p_.min(0), p_.max(0); h_ = hi2[1] - lo2[1]
            nr = np.zeros_like(p_); i_ = xi - xi.min(); fn_ = np.cross(p_[i_[:, 1]] - p_[i_[:, 0]], p_[i_[:, 2]] - p_[i_[:, 0]])
            for k in range(3): np.add.at(nr, i_[:, k], fn_)
            nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-12)
            top = p_[(nr[:, 1] > 0.6) & (p_[:, 1] > lo2[1] + 0.55 * h_)]
            A_ = np.c_[top[:, 0], top[:, 2], np.ones(len(top))]; cf = np.linalg.lstsq(A_, top[:, 1], rcond=None)[0]
            Q1 = q1['P']; near_ = np.all((Q1[:, [0, 2]] > lo2[[0, 2]] - 0.03) & (Q1[:, [0, 2]] < hi2[[0, 2]] + 0.03), 1) & (Q1[:, 1] < hi2[1] + 0.05)
            cut = Q1[:, 0] * cf[0] + Q1[:, 2] * cf[1] + cf[2] - HEM_TUCK * h_
            s1 = np.where(near_, np.minimum(s1, Q1[:, 1] - cut), s1)
            print('model: hem plane', np.round(cf, 4), 'shoe height', round(float(h_), 4), 'pants corners near it', int(near_.sum()))
        per = [k for k, v in q1.items() if isinstance(v, np.ndarray) and k != 'I' and len(v) == len(q1['P'])]
        I1 = q1['I']; keep = s1[I1] >= 0; n_in = keep.sum(1); newI = [I1[n_in == 3]]; extra = {k: [] for k in per}; nv = [len(q1['P'])]; memo = {}
        def mid_(a0, b0):   # (a new corner where the edge from a kept corner a0 to a cut one b0 meets the plane)
            if (a0, b0) in memo: return memo[(a0, b0)]
            t = s1[a0] / (s1[a0] - s1[b0])
            for k in per:
                v0, v1 = q1[k][a0], q1[k][b0]
                extra[k].append(v0 + (v1 - v0) * t if k in ('P', 'N', 'UV') else v0)   # (skin weights: the kept corner's)
            memo[(a0, b0)] = nv[0]; nv[0] += 1; return nv[0] - 1
        for tri, kp in zip(I1[(n_in > 0) & (n_in < 3)], keep[(n_in > 0) & (n_in < 3)]):
            r = int(np.argmax(kp)) if kp.sum() == 1 else int(np.argmin(kp)); a0, b0, c0 = tri[r], tri[(r + 1) % 3], tri[(r + 2) % 3]
            if kp.sum() == 1: newI.append(np.array([[a0, mid_(a0, b0), mid_(a0, c0)]]))
            else:   # (a0 is the one cut away: a quad of the two kept corners and the two new ones)
                m1, m2 = mid_(b0, a0), mid_(c0, a0); newI.append(np.array([[b0, c0, m2], [b0, m2, m1]]))
        for k in per:
            if extra[k]: q1[k] = np.concatenate([q1[k], np.array(extra[k], dtype=q1[k].dtype)])
        if 'N' in per: q1['N'] /= np.maximum(np.linalg.norm(q1['N'], axis=1, keepdims=True), 1e-12)
        q1['I'] = np.concatenate(newI); print('model: pants hems cut: triangles', len(I1), '->', len(q1['I']), 'corners added', nv[0] - len(s1))
        print('model: sneakers', len(X_), 'corners', len(I_), 'triangles (a', 'right' if right_ else 'left', 'shoe, mirrored for the other foot)')
    # colours (as shown in the game: its colours are drawn as they are, with no conversion)
    hx = sys.argv[sys.argv.index('--skin') + 1].lstrip('#') if '--skin' in sys.argv else '5a3825'
    SKIN_ = np.array([int(hx[i:i + 2], 16) for i in (0, 2, 4)]) / 255
    ORANGE = np.array([1.0, 0.33, 0.0]); BLK = np.array([0.07, 0.07, 0.075]); WHT = np.array([0.93, 0.93, 0.92]); GOLD = np.array([0.95, 0.72, 0.25])
    RED_ = np.array([0.86, 0.05, 0.09]); PURPLE = np.array([0.42, 0.13, 0.66])
    rng = np.random.default_rng(999); cols = []
    hd = WN[ni['Head']][:3, 3]
    for pi, q in enumerate(parts):
        X = q['P']; c = np.zeros((len(X), 3))
        if pi == 0 and q.get('sneaker'):   # his sneakers: white, the sole a little brighter, a thin grey line where it meets the upper
            k_ = q['soleK'][:, None]; c[:] = np.array([0.88, 0.88, 0.87]) * (1 - k_) + np.array([0.98, 0.98, 0.97]) * k_
            c[(k_[:, 0] > 0.05) & (k_[:, 0] < 0.95)] = np.array([0.55, 0.55, 0.56])
        elif pi == 0:     # the model's own sneakers: red, with white soles
            c[:] = RED_; c[X[:, 1] < X[:, 1].min() + 0.011] = WHT
        elif pi == 1: c[:] = BLK                                     # pants
        elif pi == 2: c[:] = PURPLE                                  # tee
        elif pi == 4: c[:] = GOLD                                    # chain
        elif pi in (5, 7):   # head and hands; the little goatee under his chin (the head's loose pieces below his glasses): black
            c[:] = SKIN_
            if pi == 5:
                _, G_ = np.unique(np.round(X / 1e-6).astype(np.int64), axis=0, return_inverse=True); G_ = G_.ravel()
                lab = np.arange(G_.max() + 1); E_ = np.concatenate([q['I'][:, [0, 1]], q['I'][:, [1, 2]], q['I'][:, [2, 0]]]); E_ = G_[E_]
                for _ in range(500):
                    l2 = lab.copy(); np.minimum.at(l2, E_[:, 0], lab[E_[:, 1]]); np.minimum.at(l2, E_[:, 1], lab[E_[:, 0]])
                    if (l2 == lab).all(): break
                    lab = l2
                comp = lab[G_]; ids, cnt = np.unique(comp, return_counts=True); main = ids[cnt.argmax()]; gy = parts[8]['P'][:, 1].min()
                for cid in ids:
                    m = comp == cid
                    if cid != main and X[m][:, 1].max() < gy: c[m] = np.array([0.04, 0.035, 0.03]); print('model: goatee piece', int(m.sum()), 'corners')
        elif pi == 6:   # dreads: each one black at its root to golden orange at its tip
            _, G_ = np.unique(np.round(X / 1e-6).astype(np.int64), axis=0, return_inverse=True); G_ = G_.ravel()
            lab = np.arange(G_.max() + 1); E_ = np.concatenate([q['I'][:, [0, 1]], q['I'][:, [1, 2]], q['I'][:, [2, 0]]]); E_ = G_[E_]
            for _ in range(200):   # (which strand each corner is on: the smallest label it is joined to)
                l2 = lab.copy(); np.minimum.at(l2, E_[:, 0], lab[E_[:, 1]]); np.minimum.at(l2, E_[:, 1], lab[E_[:, 0]])
                if (l2 == lab).all(): break
                lab = l2
            comp = lab[G_]; dh = np.linalg.norm(X - hd, axis=1); t = np.zeros(len(X))
            for cid in np.unique(comp):   # (its root: its highest point, at the crown)
                m = comp == cid; root = X[m][X[m][:, 1].argmax()]; d = np.linalg.norm(X[m] - root, axis=1); t[m] = d / max(d.max(), 1e-6)
            print('model: dreads', len(np.unique(comp)), 'strands')
            k = np.clip((t - 0.6) / 0.3, 0, 1); k = k * k * (3 - 2 * k)
            c[:] = np.array([0.045, 0.035, 0.03]) * (1 - k)[:, None] + (np.array([0.78, 0.42, 0.10]) * (1 - t[:, None] ** 4) + np.array([0.92, 0.60, 0.22]) * t[:, None] ** 4) * k[:, None]
        elif pi == 8: c[:] = np.array([0.05, 0.05, 0.06])          # his glasses: dark
        else: c[:] = WHT
        cols.append(c)
    # the jacket (piece 3) on its own, the rest as one mesh
    rest = [i for i in range(len(parts)) if i != 3]; base_ = 0; PP, NN, CC, JJ, WW, II = [], [], [], [], [], []
    for i in rest:
        q = parts[i]; PP.append(q['P']); NN.append(q['N']); CC.append(cols[i]); JJ.append(q['SJ']); WW.append(q['SW']); II.append(q['I'] + base_); base_ += len(q['P'])
    P, N, JO, WE, IDX = np.concatenate(PP), np.concatenate(NN), np.concatenate(JJ), np.concatenate(WW), np.concatenate(II)
    MODEL_COL = np.concatenate(CC); UV = np.zeros((len(P), 2))
    IBM = np.linalg.inv(WN); JP = {nm: JN[i] for i, nm in enumerate(names)}
    # the jacket's fabric: black, with a black 999 in a thin font in a white circle on his upper back. Its own layout of the
    # texture is all but empty, so it gets a new one: every triangle facing back is laid flat as seen from behind on the
    # right half, every other one as seen from the front on the left half (corners on both get one copy for each)
    q = parts[3]; X3, I3 = q['P'], q['I']
    fn = np.cross(X3[I3[:, 1]] - X3[I3[:, 0]], X3[I3[:, 2]] - X3[I3[:, 0]]); fz = fn[:, 2] / np.maximum(np.linalg.norm(fn, axis=1), 1e-12)
    nz_ = q['N'][I3].sum(1)[:, 2]; backT = (np.where(np.abs(fz) > 0.05, fz, nz_) < 0) & (X3[I3].mean(1)[:, 2] < JN[ni['Spine2']][2])   # (facing back, on his back: not the lining of the front)
    lo, hi = X3.min(0), X3.max(0); key = I3 * 2 + backT[:, None]; uk, inv_ = np.unique(key.ravel(), return_inverse=True)
    src_ = uk // 2; isb = (uk % 2).astype(bool); I3n = inv_.reshape(-1, 3)
    xs, ys = (X3[src_, 0] - lo[0]) / (hi[0] - lo[0]), (hi[1] - X3[src_, 1]) / (hi[1] - lo[1])
    JU = np.stack([np.where(isb, 0.5 + 0.5 * (1 - xs), 0.5 * xs), ys], 1) * np.array([0.98, 0.98]) + 0.01
    H_ = W_ = 1024
    base = (0.94 + 0.08 * rng.random((H_, W_)))[..., None] * np.array([0.075, 0.075, 0.085])   # (black)
    neck_ = JN[ni['Neck']][1]; cy0 = neck_ - 0.16; R0 = 0.055; cx0 = JN[ni['Spine2']][0]
    U_ = (np.arange(W_) + 0.5)[None] / W_; V_ = (np.arange(H_) + 0.5)[:, None] / H_
    xw = hi[0] - ((U_ - 0.01) / 0.98 - 0.5) / 0.5 * (hi[0] - lo[0]); yw = hi[1] - (V_ - 0.01) / 0.98 * (hi[1] - lo[1])   # (where each texel of the back half is)
    dx = np.broadcast_to(-(xw - cx0), (H_, W_)); dy = np.broadcast_to(yw - cy0, (H_, W_))
    ring = (U_ > 0.5) & (np.hypot(dx, dy) < R0)
    base[ring] = WHT
    from PIL import ImageDraw, ImageFont
    font = None
    for fp in ('/usr/share/fonts/opentype/inter/Inter-Light.otf', '/usr/share/fonts/opentype/inter/InterDisplay-Light.otf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-ExtraLight.ttf'):
        try: font = ImageFont.truetype(fp, 220); break
        except Exception: pass
    if font is None: font = ImageFont.load_default(size=220)
    G0 = 512; gi = Image.new('L', (G0, G0), 0); dr = ImageDraw.Draw(gi)
    bx = dr.textbbox((0, 0), '999', font=font); tw, th = bx[2] - bx[0], bx[3] - bx[1]
    dr.text(((G0 - tw) / 2 - bx[0], (G0 - th) / 2 - bx[1]), '999', fill=255, font=font)
    glyph = np.asarray(gi, np.float64) / 255; span = R0 * 2 * 0.72 * G0 / max(tw, 1)
    gx = np.clip((dx / span + 0.5) * G0, 0, G0 - 1).astype(int); gy = np.clip((0.5 - dy / span) * G0, 0, G0 - 1).astype(int)
    a_ = np.where(ring, glyph[gy, gx], 0)[..., None]; base = base * (1 - a_) + np.array([0.05, 0.05, 0.06]) * a_
    simg = Image.fromarray((np.clip(base, 0, 1) * 255).astype(np.uint8))
    buf = io.BytesIO(); simg.save(buf, 'JPEG', quality=85); STEX = buf.getvalue(); simg.save(out + '.jacket.png')
    MODEL_JACKET = (X3[src_], q['N'][src_], JU, q['SJ'][src_], q['SW'][src_], I3n)
    print('model: jacket', len(src_), 'corners, 999 on', int(ring.sum()), 'texels; the rest', len(P), 'corners')

# ---------------------------------------------------------------- dreads (--dreads, with --body)
# Thick dreadlocks from the crown of his head: each one rises from the scalp, arcs over and hangs down around his head
# (never into it), black at the root fading to golden orange at the tip. They move with his head. The sides and back of
# his head below them are a dark, short fade (painted on his skin), and the body's own hair is left out.
DREADS_MESH = None
if BODY and DREADS:
    rng = np.random.default_rng(999)
    hw = sum(WE[:, k] * np.array([n in ('Head', 'HeadTop_End') for n in names])[JO[:, k]] for k in range(4))
    H_ = P[hw > 0.6]; hc = (H_.max(0) + H_.min(0)) / 2; hr = (H_.max(0) - H_.min(0)) / 2; top = H_[:, 1].max()
    hc[1] = top - hr[1] * 1.0                                   # (the middle of his skull, about level with his eyes)
    hi = names.index('Head')
    # where each corner of his scalp is, as seen from the middle of his head
    def sph(X):
        d = (X - hc) / np.array([hr[0], hr[1], hr[2]]); el = np.degrees(np.arcsin(np.clip(d[:, 1] / np.maximum(np.linalg.norm(d, axis=1), 1e-9), -1, 1)))
        az = np.degrees(np.arctan2(d[:, 0], d[:, 2]))           # (0 = straight ahead, ±180 = the back)
        return el, az
    # roots: spread over the crown, not over the forehead
    el, az = sph(P); fr = np.abs(az) < 50
    root_ok = (hw > 0.8) & (el > np.where(fr, 48, 26)) & (np.abs(P[:, 0] - hc[0]) < hr[0] * 0.95)
    cand = P[root_ok]; candN = N[root_ok]
    pick = [int(rng.integers(len(cand)))]; dmin = np.linalg.norm(cand - cand[pick[0]], axis=1)
    while len(pick) < 62:
        k = int(dmin.argmax()); pick.append(k); dmin = np.minimum(dmin, np.linalg.norm(cand - cand[k], axis=1))
    VP, VC, VI = [], [], []
    BLACK_, GOLD_, TIP_ = np.array([0.045, 0.035, 0.03]), np.array([0.78, 0.42, 0.10]), np.array([0.92, 0.60, 0.22])
    SIDES, RINGS = 7, 9
    ell = np.array([hr[0], hr[1], hr[2]]) * 1.08 + 0.004         # (the shape they stay outside of)
    for r0 in pick:
        p = cand[r0].copy(); out_ = (p - hc) / np.linalg.norm(p - hc)
        L = rng.uniform(0.05, 0.075); n_ = RINGS; step = L / (n_ - 1)
        v = out_ * 0.9 + np.array([0, 1, 0]) * rng.uniform(0.2, 0.5); v = v / np.linalg.norm(v)
        pts = [p.copy()]
        for i in range(1, n_):
            v = v + np.array([0, -1, 0]) * 0.36 + out_ * 0.05 + rng.normal(0, 0.03, 3); v /= np.linalg.norm(v)
            p = p + v * step
            q = (p - hc) / ell; qn = np.linalg.norm(q)
            if qn < 1: p = hc + q / qn * ell                   # (out of his head)
            pts.append(p.copy())
        pts = np.array(pts); tang = np.gradient(pts, axis=0); tang /= np.linalg.norm(tang, axis=1, keepdims=True)
        a = np.cross(tang[0], [0.3, 1, 0.2]); a /= np.linalg.norm(a)
        base0 = sum(len(x) for x in VP)
        ring_pts = []
        for i in range(n_):
            a = a - tang[i] * (a @ tang[i]); a /= np.linalg.norm(a); b = np.cross(tang[i], a)
            t = i / (n_ - 1); rad = 0.0058 * (1 - 0.28 * t) * (1 + 0.12 * np.sin(i * 2.1 + r0))
            if i == 0: rad *= 0.85
            ang = np.arange(SIDES) / SIDES * 2 * np.pi
            ring = pts[i][None] + rad * (np.cos(ang)[:, None] * a[None] + np.sin(ang)[:, None] * b[None])
            k = np.clip((t - 0.38) / 0.5, 0, 1); k = k * k * (3 - 2 * k)
            c = BLACK_ * (1 - k) + (GOLD_ * (1 - t ** 4) + TIP_ * t ** 4) * k
            c = c * rng.uniform(0.9, 1.08)
            ring_pts.append(ring); VC.append(np.repeat(c[None], SIDES, 0))
        VP.append(np.concatenate(ring_pts))
        for i in range(n_ - 1):
            for s_ in range(SIDES):
                a0 = base0 + i * SIDES + s_; a1 = base0 + i * SIDES + (s_ + 1) % SIDES; b0 = a0 + SIDES; b1 = a1 + SIDES
                VI += [[a0, b0, a1], [a1, b0, b1]]
        tipc = base0 + (n_ - 1) * SIDES                       # (a rounded cap on the end)
        VP.append(pts[-1][None] + tang[-1][None] * 0.004); VC.append(VC[-1][:1]); cap = sum(len(x) for x in VP) - 1
        for s_ in range(SIDES): VI.append([tipc + s_, cap, tipc + (s_ + 1) % SIDES])
    DP = np.concatenate(VP); DC = np.concatenate(VC); DI = np.array(VI, np.int64)
    # smooth normals from the faces
    fn = np.cross(DP[DI[:, 1]] - DP[DI[:, 0]], DP[DI[:, 2]] - DP[DI[:, 0]]); DN = np.zeros_like(DP)
    for c in range(3): np.add.at(DN, DI[:, c], fn)
    DN /= np.maximum(np.linalg.norm(DN, axis=1, keepdims=True), 1e-12)
    DJ = np.zeros((len(DP), 4), np.int64); DJ[:, 0] = hi; DW = np.zeros((len(DP), 4)); DW[:, 0] = 1
    # the short dark fade on the sides and back of his head, painted on his skin
    sa = (hw > 0.5) * np.clip((el - np.where(np.abs(az) < 55, 36, np.where(np.abs(az) > 125, -28, -6))) / 8, 0, 1)
    A = np.asarray(BIMG, np.float64) / 255; Hh, Ww = A.shape[:2]; acc_a = np.zeros((Hh, Ww)); UVq = UV * np.array([Ww, Hh]) - 0.5
    for t in IDX[sa[IDX].max(1) > 0]:
        a_, b_, c_ = UVq[t]; x0, x1 = int(np.floor(min(a_[0], b_[0], c_[0]))), int(np.ceil(max(a_[0], b_[0], c_[0])))
        y0, y1 = int(np.floor(min(a_[1], b_[1], c_[1]))), int(np.ceil(max(a_[1], b_[1], c_[1])))
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, Ww - 1), min(y1, Hh - 1)
        if x1 < x0 or y1 < y0: continue
        xs_, ys_ = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        den = (b_[1] - c_[1]) * (a_[0] - c_[0]) + (c_[0] - b_[0]) * (a_[1] - c_[1])
        if abs(den) < 1e-12: continue
        l0 = ((b_[1] - c_[1]) * (xs_ - c_[0]) + (c_[0] - b_[0]) * (ys_ - c_[1])) / den
        l1 = ((c_[1] - a_[1]) * (xs_ - c_[0]) + (a_[0] - c_[0]) * (ys_ - c_[1])) / den; l2 = 1 - l0 - l1
        ok = (l0 >= -0.03) & (l1 >= -0.03) & (l2 >= -0.03)
        acc_a[ys_[ok], xs_[ok]] = np.maximum(acc_a[ys_[ok], xs_[ok]], (np.stack([l0, l1, l2], -1)[ok] @ sa[t]))
    grain = 0.75 + 0.5 * rng.random((Hh, Ww))
    A = A * (1 - 0.88 * acc_a[..., None]) + (np.array([0.075, 0.06, 0.055]) * grain[..., None]) * 0.88 * acc_a[..., None]
    BIMG = Image.fromarray((np.clip(A, 0, 1) * 255).astype(np.uint8))
    DREADS_MESH = (DP, DN, DC, DJ, DW, DI)
    print('dreads:', len(pick), 'locs,', len(DP), 'corners')
if BODY and not MODEL:   # black socks: his ankles, between the hems and the sneakers, never show bare skin
    fy = min(JP['LeftFoot'][1], JP['RightFoot'][1])
    lw = sum(WE[:, k] * np.array([any(t in n for t in ('Leg', 'Foot', 'Toe')) and 'Up' not in n for n in names])[JO[:, k]] for k in range(4))
    sa = (lw > 0.5) * np.clip((fy + 0.04 - P[:, 1]) / 0.01, 0, 1)
    A = np.asarray(BIMG, np.float64) / 255; Hh, Ww = A.shape[:2]; acc_a = np.zeros((Hh, Ww)); UVq = UV * np.array([Ww, Hh]) - 0.5
    for t in IDX[sa[IDX].max(1) > 0]:
        a_, b_, c_ = UVq[t]; x0, x1 = int(np.floor(min(a_[0], b_[0], c_[0]))), int(np.ceil(max(a_[0], b_[0], c_[0])))
        y0, y1 = int(np.floor(min(a_[1], b_[1], c_[1]))), int(np.ceil(max(a_[1], b_[1], c_[1])))
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, Ww - 1), min(y1, Hh - 1)
        if x1 < x0 or y1 < y0: continue
        xs_, ys_ = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        den = (b_[1] - c_[1]) * (a_[0] - c_[0]) + (c_[0] - b_[0]) * (a_[1] - c_[1])
        if abs(den) < 1e-12: continue
        l0 = ((b_[1] - c_[1]) * (xs_ - c_[0]) + (c_[0] - b_[0]) * (ys_ - c_[1])) / den
        l1 = ((c_[1] - a_[1]) * (xs_ - c_[0]) + (a_[0] - c_[0]) * (ys_ - c_[1])) / den; l2 = 1 - l0 - l1
        ok = (l0 >= -0.03) & (l1 >= -0.03) & (l2 >= -0.03)
        acc_a[ys_[ok], xs_[ok]] = np.maximum(acc_a[ys_[ok], xs_[ok]], (np.stack([l0, l1, l2], -1)[ok] @ sa[t]))
    knit = 0.85 + 0.3 * np.random.default_rng(7).random((Hh, Ww))
    A = A * (1 - acc_a[..., None]) + (np.array([0.05, 0.05, 0.055]) * knit[..., None]) * acc_a[..., None]
    BIMG = Image.fromarray((np.clip(A, 0, 1) * 255).astype(np.uint8))
    print('socks:', int((sa > 0).sum()), 'corners')
    buf = io.BytesIO(); BIMG.save(buf, 'JPEG', quality=88); TEX = buf.getvalue(); BIMG.save(out + '.tex.png')
    print('new body: texture bytes', len(TEX))
if not BODY and not MODEL:   # (the survivor's own body, in the painted suit)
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
# open edges of cloth (a hem, a cuff) made even: level all the way round and a smooth line, the cloth just above them
# following along, less and less further up
def even_hems(X, I, pick, rings=6, level=True, drop=0.0):
    _, G = np.unique(np.round(X / 1e-6).astype(np.int64), axis=0, return_inverse=True); G = G.ravel(); ng = G.max() + 1
    gx = np.zeros((ng, 3)); np.add.at(gx, G, X); gx /= np.bincount(G)[:, None]
    Ea = np.sort(np.concatenate([G[I[:, [0, 1]]], G[I[:, [1, 2]]], G[I[:, [2, 0]]]]), 1)
    ue, cnt = np.unique(Ea, axis=0, return_counts=True); bd = ue[cnt == 1]; Eu = ue
    nb = {}
    for a, b in bd: nb.setdefault(a, []).append(b); nb.setdefault(b, []).append(a)
    seen, loops = set(), []
    for s0 in nb:
        if s0 in seen: continue
        st, comp = [s0], []
        while st:
            x = st.pop()
            if x in seen: continue
            seen.add(x); comp.append(x); st += nb[x]
        loops.append(np.array(comp))
    dl = np.zeros((ng, 3)); pin = np.zeros(ng, bool); chosen = pick(loops, gx)
    lev = np.mean([np.median(gx[L, 1]) for L in chosen]) - drop if chosen else 0   # (all of them at one height)
    for L in chosen:
        y = gx[L].copy()
        if level: y[:, 1] = lev
        n2 = [nb[v][:2] if len(nb[v]) >= 2 else [v, v] for v in L]; ix = {v: i for i, v in enumerate(L)}
        a_ = np.array([ix.get(n[0], i) for i, n in enumerate(n2)]); b_ = np.array([ix.get(n[1], i) for i, n in enumerate(n2)])
        for _ in range(12): y[:, [0, 2]] = 0.5 * y[:, [0, 2]] + 0.25 * (y[a_][:, [0, 2]] + y[b_][:, [0, 2]])
        dl[L] = y - gx[L]; pin[L] = True
    deg_ = np.bincount(Eu.ravel(), minlength=ng).astype(np.float64)
    for _ in range(rings * 3):
        acc = np.zeros_like(dl); np.add.at(acc, Eu[:, 0], dl[Eu[:, 1]]); np.add.at(acc, Eu[:, 1], dl[Eu[:, 0]])
        dl = np.where(pin[:, None], dl, 0.8 * acc / np.maximum(deg_, 1)[:, None])
    return X + dl[G]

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
    Q2 = even_hems(Q2, QI, lambda Ls, gx: sorted(Ls, key=lambda L: gx[L, 1].mean())[:2], drop=0.007)   # (both hems, level, smooth, over the backs of his shoes)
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

# ---------------------------------------------------------------- a long-sleeve shirt (--shirt <glb>)
# "Nike Long Sleeve Shirt" by Pedro240sx (Sketchfab, CC BY 4.0): a grey long-sleeve tee with its sleeves angled down. His
# arms are lowered to the same angle, the shirt is sized to him (collar at his neck, hem over the top of his cargo pants,
# cuffs at his wrists) and then drawn onto him step by step: wherever it is inside him (or inside the pants) it is pushed
# out, wherever it hangs too far off it is pulled in, smoothed over the whole shirt so its folds stay. Each corner takes
# the skin weights of his body under it, and the shirt is then turned back with his arms to the pose he is bound in. Its
# fabric is made white (its grain and creases kept as light and shade, the maker's logo on the chest painted out), with a
# black 999 in a thin font inside an orange circle on his upper back. The top of the pants under it is drawn in snug.
SHIRT = sys.argv[sys.argv.index('--shirt') + 1] if '--shirt' in sys.argv else None
SHIRT_MESH = None
if SHIRT:
    ORANGE = globals().get('ORANGE', np.array([1.0, 0.33, 0.0]))
    def _qm(q):
        x, y, z, w = q
        return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    def _loc(n):
        if 'matrix' in n: return np.array(n['matrix'], np.float64).reshape(4, 4).T
        M = np.eye(4); M[:3, :3] = _qm(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1])); M[:3, 3] = n.get('translation', [0, 0, 0]); return M
    def rot_to(a, b):
        a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b
        if np.linalg.norm(v) < 1e-9: return np.eye(3)
        K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
    tb_ = open(SHIRT, 'rb').read(); tjl = struct.unpack('<I', tb_[12:16])[0]; tj = json.loads(tb_[20:20 + tjl]); TBIN = tb_[20 + tjl + 8:]
    tpar = {}
    for i, n in enumerate(tj['nodes']):
        for c in n.get('children', []): tpar[c] = i
    TP_, TN_, TU_, TI_ = [], [], [], []
    for i, n in enumerate(tj['nodes']):
        if 'mesh' not in n: continue
        W = _loc(n); k = i
        while k in tpar: k = tpar[k]; W = _loc(tj['nodes'][k]) @ W
        for prm in tj['meshes'][n['mesh']]['primitives']:
            a = prm['attributes']; p0 = read(a['POSITION'], tj, TBIN).astype(np.float64); n0 = read(a['NORMAL'], tj, TBIN).astype(np.float64)
            n1 = n0 @ np.linalg.inv(W[:3, :3]); n1 /= np.maximum(np.linalg.norm(n1, axis=1, keepdims=True), 1e-12)
            TI_.append(read(prm['indices'], tj, TBIN).reshape(-1, 3).astype(np.int64) + sum(len(x) for x in TP_))
            TP_.append(p0 @ W[:3, :3].T + W[:3, 3]); TN_.append(n1); TU_.append(read(a['TEXCOORD_0'], tj, TBIN).astype(np.float64))
    TP = np.concatenate(TP_); TN = np.concatenate(TN_); TU = np.concatenate(TU_); TI = np.concatenate(TI_)
    # his skeleton as bound, and how to move his arms
    WNb = np.linalg.inv(IBM); jix = {k: i for i, k in enumerate(joints)}; npar_ = {}
    for i, n in enumerate(j['nodes']):
        for c in n.get('children', []): npar_[c] = i
    JPAR = [jix.get(npar_.get(k), -1) for k in joints]; ni = {n: i for i, n in enumerate(names)}
    kids = [[] for _ in joints]
    for i, p in enumerate(JPAR):
        if p >= 0: kids[p].append(i)
    def below(i):
        out_ = [i]
        for s0 in out_: out_.extend(kids[s0])
        return out_
    def skin(X, Xn, J4, W4, SKm):   # (linear blend skinning of points and normals)
        Xh = np.c_[X, np.ones(len(X))]; A = np.zeros((len(X), 3, 4))
        for k in range(4): A += W4[:, k, None, None] * SKm[J4[:, k]][:, :3, :]
        Y = np.einsum('nij,nj->ni', A, Xh); Yn = np.einsum('nij,nj->ni', A[:, :, :3], Xn)
        return Y, Yn / np.maximum(np.linalg.norm(Yn, axis=1, keepdims=True), 1e-12), A
    # the shirt: centred, its sleeves' direction
    TP[:, 0] -= (TP[:, 0].max() + TP[:, 0].min()) / 2
    xm = np.abs(TP[:, 0]).max(); sdir = {}
    for sd in (1, -1):
        q = TP[TP[:, 0] * sd > 0.55 * xm]; c0 = q.mean(0); _, _, vt = np.linalg.svd(q - c0); d = vt[0] * np.sign(vt[0][0] * sd)
        sdir[sd] = d
    # his arms lowered to the shirt's angle
    WP = WNb.copy()
    for sd, LR in ((1, 'Left'), (-1, 'Right')):
        ia, ih = ni[LR + 'Arm'], ni[LR + 'Hand']; pa = WNb[ia][:3, 3]
        R = rot_to(WNb[ih][:3, 3] - pa, sdir[sd]); M = np.eye(4); M[:3, :3] = R; M[:3, 3] = pa - R @ pa
        for d in below(ia): WP[d] = M @ WNb[d]
    SKP = WP @ IBM
    PA, NA, _ = skin(P, N, JO, WE, SKP)
    # size it: collar at his neck, hem over the waist of the pants
    torso = np.abs(TP[:, 0]) < 0.3 * xm
    neckS = TP[np.abs(TP[:, 0]) < 0.12 * xm, 1].max(); hemS = TP[torso, 1].min()
    neckB = JP['Neck'][1] + 0.012; hemB_ = JP['Hips'][1] - 0.06
    s = (neckB - hemB_) / (neckS - hemS); TP = (TP - np.array([0, hemS, 0])) * s + np.array([0, hemB_, 0])
    chest = (np.abs(PA[:, 1] - (neckB - 0.12)) < 0.01) & (np.abs(PA[:, 0]) < 0.12)
    tch = (np.abs(TP[:, 1] - (neckB - 0.12)) < 0.01) & (np.abs(TP[:, 0]) < 0.12 * s / s)
    TP[:, 2] += (PA[chest, 2].max() + PA[chest, 2].min()) / 2 - (TP[tch, 2].max() + TP[tch, 2].min()) / 2
    # sleeves as long as his arms: cuff at the wrist
    for sd, LR in ((1, 'Left'), (-1, 'Right')):
        sh, wr = WP[ni[LR + 'Arm']][:3, 3], WP[ni[LR + 'Hand']][:3, 3]; ax = (wr - sh) / np.linalg.norm(wr - sh)
        m = TP[:, 0] * sd > 0; t = (TP[m] - sh) @ ax; cuff = np.percentile(t, 99.5); want = np.linalg.norm(wr - sh) - 0.004
        k = np.clip(t / max(cuff, 1e-6), 0, 1); f = 1 + (want / cuff - 1) * k   # (stretched more towards the cuff)
        TP[m] += ax[None] * (t * (f - 1))[:, None]
    legw = sum(WE[:, k] * np.array([('Leg' in n and 'UpLeg' not in n) or any(t in n for t in ('Foot', 'Toe', 'Hand', 'Head')) for n in names])[JO[:, k]] for k in range(4))   # (his thighs count: the shirt's bottom moves with them, like his hips and the pants do)
    # the top of the cargo pants, under the shirt, is drawn in snug to him (baggy, it would poke out through the hem), before the
    # shirt is drawn over it; above that, where the shirt always covers them, they are left out (and his skin there is painted
    # the same orange, in case the shirt rides up)
    if PANTS_MESH:
        Q2, Qn, QU, QJ, QW, QI = PANTS_MESH
        wq = np.clip((Q2[:, 1] - hemB_) / 0.025, 0, 1); wq = wq * wq * (3 - 2 * wq); mq = np.nonzero(wq > 0)[0]
        if len(mq):
            BMq = np.nonzero(legw < 0.5)[0]; C = P[BMq]; cc = (C * C).sum(1); X = Q2[mq]
            o = ((X * X).sum(1)[:, None] - 2 * X @ C.T + cc[None]).argmin(1)
            nb = N[BMq[o]] / np.maximum(np.linalg.norm(N[BMq[o]], axis=1, keepdims=True), 1e-9)
            snug = C[o] + nb * 0.0045; dep = ((X - C[o]) * nb).sum(1)
            Q2 = Q2.copy(); Q2[mq] = np.where((dep > 0.0045)[:, None], X + (snug - X) * wq[mq, None], X)
            QI = QI[Q2[QI, 1].min(1) < hemB_ + 0.032]
            PANTS_MESH = (Q2, Qn, QU, QJ, QW, QI)
            print('shirt: pants drawn in under it,', len(mq), 'corners; triangles kept', len(QI))
        if BODY:
            sa = (legw < 0.5) * np.clip((P[:, 1] - hemB_ - 0.015) / 0.01, 0, 1) * np.clip((waistB + 0.03 - P[:, 1]) / 0.01, 0, 1)
            Ab = np.asarray(BIMG, np.float64) / 255; Hh, Ww = Ab.shape[:2]; acc_a = np.zeros((Hh, Ww)); UVq = UV * np.array([Ww, Hh]) - 0.5
            for t in IDX[sa[IDX].max(1) > 0]:
                a_, b_, c_ = UVq[t]; x0, x1 = int(np.floor(min(a_[0], b_[0], c_[0]))), int(np.ceil(max(a_[0], b_[0], c_[0])))
                y0, y1 = int(np.floor(min(a_[1], b_[1], c_[1]))), int(np.ceil(max(a_[1], b_[1], c_[1])))
                x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, Ww - 1), min(y1, Hh - 1)
                if x1 < x0 or y1 < y0: continue
                xs_, ys_ = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
                den = (b_[1] - c_[1]) * (a_[0] - c_[0]) + (c_[0] - b_[0]) * (a_[1] - c_[1])
                if abs(den) < 1e-12: continue
                l0 = ((b_[1] - c_[1]) * (xs_ - c_[0]) + (c_[0] - b_[0]) * (ys_ - c_[1])) / den
                l1 = ((c_[1] - a_[1]) * (xs_ - c_[0]) + (a_[0] - c_[0]) * (ys_ - c_[1])) / den; l2 = 1 - l0 - l1
                ok = (l0 >= -0.03) & (l1 >= -0.03) & (l2 >= -0.03)
                acc_a[ys_[ok], xs_[ok]] = np.maximum(acc_a[ys_[ok], xs_[ok]], (np.stack([l0, l1, l2], -1)[ok] @ sa[t]))
            Ab = Ab * (1 - acc_a[..., None]) + ORANGE * 0.92 * acc_a[..., None]
            BIMG = Image.fromarray((np.clip(Ab, 0, 1) * 255).astype(np.uint8))
            buf = io.BytesIO(); BIMG.save(buf, 'JPEG', quality=88); TEX = buf.getvalue(); BIMG.save(out + '.tex.png')
    # draw it onto him: what he (and the pants) are made of, as the shirt sees them
    OB, ONm = PA, NA
    if PANTS_MESH:
        QPp, QNp, _a = skin(PANTS_MESH[0], PANTS_MESH[1], PANTS_MESH[3], PANTS_MESH[4], SKP)
        up = QPp[:, 1] > hemB_ - 0.03; OB = np.concatenate([PA, QPp[up]]); ONm = np.concatenate([NA, QNp[up]])
    keepB = np.ones(len(OB), bool); keepB[:len(PA)] = (fwB := sum(WE[:, k] * np.array([('Hand' in n) or n in ('Head', 'HeadTop_End') for n in names])[JO[:, k]] for k in range(4))) < 0.5
    OB, ONm = OB[keepB], ONm[keepB]
    _, TG = np.unique(np.round(TP / 1e-6).astype(np.int64), axis=0, return_inverse=True); TG = TG.ravel(); ngt = TG.max() + 1
    Et = np.concatenate([TI[:, [0, 1]], TI[:, [1, 2]], TI[:, [2, 0]]]); Et = np.unique(np.sort(TG[Et], 1), axis=0)
    degt = np.bincount(Et.ravel(), minlength=ngt).astype(np.float64)
    def smooth_t(Dg, it):
        for _ in range(it):
            acc = np.zeros_like(Dg); np.add.at(acc, Et[:, 0], Dg[Et[:, 1]]); np.add.at(acc, Et[:, 1], Dg[Et[:, 0]])
            Dg = 0.5 * Dg + 0.5 * acc / np.maximum(degt, 1)[:, None]
        return Dg
    gT = np.zeros((ngt, 3)); np.add.at(gT, TG, TP); gT /= np.bincount(TG)[:, None]
    obb = (OB * OB).sum(1)
    def near_o(X, k=3):
        ii = np.zeros((len(X), k), np.int64)
        for s0 in range(0, len(X), 512):
            a_ = X[s0:s0 + 512]; d2 = (a_ * a_).sum(1)[:, None] - 2 * a_ @ OB.T + obb[None]; ii[s0:s0 + 512] = np.argpartition(d2, k - 1, 1)[:, :k]
        return ii
    tor_g = np.zeros(ngt, bool); tor_g[TG[torso]] = True
    low = np.clip((hemB_ + 0.12 - gT[:, 1]) / 0.09, 0, 1); low = low * low * (3 - 2 * low) * tor_g   # (the bottom of the torso)
    MARG, LOOSE = 0.005 + 0.004 * low, 0.005 + 0.005 * low      # (close at his chest and arms, hanging straight lower down)
    D = np.zeros((ngt, 3))
    for sm in (60, 40, 25, 15, 10, 6, 4, 2):
        X = gT + D; ii = near_o(X); nb = ONm[ii].mean(1); nb /= np.maximum(np.linalg.norm(nb, axis=1, keepdims=True), 1e-9); bp = OB[ii].mean(1)
        dep = ((X - bp) * nb).sum(1)
        r = nb * (np.where(dep < MARG, MARG - dep, np.where(dep > MARG + LOOSE, MARG + LOOSE - dep, 0)))[:, None]
        D = D + smooth_t(r, sm)
    for _ in range(3):   # (and nothing left inside him at the end)
        X = gT + D; ii = near_o(X); nb = ONm[ii].mean(1); nb /= np.maximum(np.linalg.norm(nb, axis=1, keepdims=True), 1e-9); bp = OB[ii].mean(1)
        dep = ((X - bp) * nb).sum(1); D = D + nb * np.clip(MARG * 0.85 - dep, 0, None)[:, None]
    TPf = (gT + D)[TG]
    TPf = even_hems(TPf, TI, lambda Ls, gx: [sorted(Ls, key=lambda L: gx[L, 1].mean())[0]])   # (the hem level and smooth)
    TPf = even_hems(TPf, TI, lambda Ls, gx: sorted(Ls, key=lambda L: -np.abs(gx[L, 0]).mean())[:2], rings=3, level=False)   # (the cuffs smooth)
    # its normals turned as the cloth turned
    def gnorm_t(X):
        fa = np.cross(X[TI[:, 1]] - X[TI[:, 0]], X[TI[:, 2]] - X[TI[:, 0]]); acc = np.zeros((ngt, 3))
        for c in range(3): np.add.at(acc, TG[TI[:, c]], fa)
        acc /= np.maximum(np.linalg.norm(acc, axis=1, keepdims=True), 1e-12); return acc[TG]
    TP0 = TP.copy(); n0, n1 = gnorm_t(TP0), gnorm_t(TPf)
    flip = ((n0 * TN).sum(1) < 0)[:, None]; n0 = np.where(flip, -n0, n0); n1 = np.where(flip, -n1, n1)
    TNf = TN + (n1 - n0); TNf /= np.maximum(np.linalg.norm(TNf, axis=1, keepdims=True), 1e-9)
    # skin weights from his body under it (his torso and arms; each sleeve from its own arm)
    legw = sum(WE[:, k] * np.array([('Leg' in n and 'UpLeg' not in n) or any(t in n for t in ('Foot', 'Toe', 'Hand', 'Head')) for n in names])[JO[:, k]] for k in range(4))
    acc = np.zeros((len(TPf), len(names)))
    for sd, LR, OT in ((1, 'Left', 'Right'), (-1, 'Right', 'Left')):
        otherw = sum(WE[:, k] * np.array([n.startswith(OT) and any(t in n for t in ('Arm', 'Shoulder', 'Hand')) for n in names])[JO[:, k]] for k in range(4))
        cand = np.nonzero((legw < 0.5) & (otherw < 0.5))[0]; m = TPf[:, 0] * sd >= 0
        C = PA[cand]; cc = (C * C).sum(1); X = TPf[m]
        d2 = (X * X).sum(1)[:, None] - 2 * X @ C.T + cc[None] + 0.004 * (1 - TNf[m] @ NA[cand].T)
        o = np.argpartition(d2, 3, 1)[:, :4]; wv = 1 / (np.sqrt(np.maximum(np.take_along_axis(d2, o, 1), 0)) + 0.003)
        rows = np.nonzero(m)[0]
        for c in range(4):
            for k in range(4): np.add.at(acc, (rows, JO[cand[o[:, c]], k]), WE[cand[o[:, c]], k] * wv[:, c])
    SJ = np.argsort(-acc, 1)[:, :4]; SW = np.take_along_axis(acc, SJ, 1); SW /= np.maximum(SW.sum(1, keepdims=True), 1e-12)
    # back to the pose he is bound in (arms out): undo the lowering, corner by corner
    _, _, A = skin(TPf, TNf, SJ, SW, SKP)
    A4 = np.concatenate([A, np.tile(np.array([0, 0, 0, 1.0]), (len(A), 1, 1))], 1); Ai = np.linalg.inv(A4)
    TPb = np.einsum('nij,nj->ni', Ai[:, :3, :], np.c_[TPf, np.ones(len(TPf))])
    TNb = np.einsum('nij,nj->ni', Ai[:, :3, :3], TNf); TNb /= np.maximum(np.linalg.norm(TNb, axis=1, keepdims=True), 1e-12)
    # its fabric: the logo painted out, the creases shaded in
    def timg(ti):
        v = tj['bufferViews'][tj['images'][tj['textures'][ti]['source']]['bufferView']]
        return Image.open(io.BytesIO(bytes(TBIN[v.get('byteOffset', 0):][:v['byteLength']])))
    tm = tj['materials'][0]; base = np.asarray(timg(tm['pbrMetallicRoughness']['baseColorTexture']['index']).convert('RGB'), np.float64) / 255
    H_, W_ = base.shape[:2]; Lm = base.mean(2)
    from PIL import ImageFilter
    blur = np.asarray(Image.fromarray((base * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(15)), np.float64) / 255
    dark = np.abs(Lm - blur.mean(2)) > 0.12                                   # marks that stand out from the cloth around them
    lab = np.zeros_like(dark); ys, xs = np.nonzero(dark)
    # the logo: the one compact cluster of such marks (not the long seams at the edges of the layout)
    if len(xs):
        cx, cy = np.median(xs), np.median(ys)
        for _ in range(3):
            sel = (np.abs(xs - cx) < W_ * 0.06) & (np.abs(ys - cy) < H_ * 0.06)
            if sel.sum(): cx, cy = xs[sel].mean(), ys[sel].mean()
        box = (slice(int(max(cy - H_ * 0.05, 0)), int(min(cy + H_ * 0.05, H_))), slice(int(max(cx - W_ * 0.07, 0)), int(min(cx + W_ * 0.07, W_))))
        mk = np.zeros_like(dark); mk[box] = dark[box]
        mk = np.asarray(Image.fromarray(mk.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(9)), bool)
        base[mk] = blur[mk]
        print('shirt: logo painted out,', int(mk.sum()), 'texels at', int(cx), int(cy))
    # white: the cloth's grain kept as light and shade around white
    Lb = base.mean(2); base = np.repeat((np.clip(Lb / np.median(Lb), 0.8, 1.15) * 0.9)[..., None], 3, 2) * np.array([1.0, 1.0, 0.985])
    if 'occlusionTexture' in tm:
        ao = np.asarray(timg(tm['occlusionTexture']['index']).convert('RGB').resize((W_, H_)), np.float64)[..., 0] / 255
        base *= (0.72 + 0.28 * ao)[..., None]
    # on his back: a black 999 in a thin font in an orange circle (drawn where each texel sits on his back, so it lands round and upright)
    pos = np.full((H_, W_, 3), np.nan); nrm = np.zeros((H_, W_, 3)); UVp = TU * np.array([W_, H_]) - 0.5
    for t in TI:
        a, b2, c = UVp[t]; x0, x1 = int(np.floor(min(a[0], b2[0], c[0]))), int(np.ceil(max(a[0], b2[0], c[0])))
        y0, y1 = int(np.floor(min(a[1], b2[1], c[1]))), int(np.ceil(max(a[1], b2[1], c[1])))
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W_ - 1), min(y1, H_ - 1)
        if x1 < x0 or y1 < y0: continue
        xs_, ys_ = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        den = (b2[1] - c[1]) * (a[0] - c[0]) + (c[0] - b2[0]) * (a[1] - c[1])
        if abs(den) < 1e-12: continue
        l0 = ((b2[1] - c[1]) * (xs_ - c[0]) + (c[0] - b2[0]) * (ys_ - c[1])) / den
        l1 = ((c[1] - a[1]) * (xs_ - c[0]) + (a[0] - c[0]) * (ys_ - c[1])) / den; l2 = 1 - l0 - l1
        ok = (l0 >= -0.02) & (l1 >= -0.02) & (l2 >= -0.02)
        L3 = np.stack([l0, l1, l2], -1)[ok]
        pos[ys_[ok], xs_[ok]] = L3 @ TPf[t]; nrm[ys_[ok], xs_[ok]] = L3 @ TNf[t]   # (with his arms lowered, as he mostly stands)
    back = (nrm[..., 2] < -0.35) & ~np.isnan(pos[..., 0])
    cy0 = neckB - 0.15; R0 = 0.053                        # (the middle of his upper back, and how big the circle is)
    dx, dy = np.nan_to_num(-pos[..., 0], nan=9), np.nan_to_num(pos[..., 1] - cy0, nan=9)   # (seen from behind: his right is on the left)
    bk = back & (np.abs(dx) < 0.02) & (np.abs(dy) < 0.02); zb = np.nanmin(pos[bk][:, 2]) if bk.any() else 0
    dz = np.nan_to_num(pos[..., 2] - zb, nan=9)
    rr = np.hypot(dx, dy)                                    # (round as seen from behind)
    ring = (nrm[..., 2] < 0) & ~np.isnan(pos[..., 0]) & (dz < 0.04) & (rr < R0)   # (only on his back, not on his arms)
    base[ring] = ORANGE
    from PIL import ImageDraw, ImageFont
    font = None
    for fp in ('/usr/share/fonts/opentype/inter/Inter-Light.otf', '/usr/share/fonts/opentype/inter/InterDisplay-Light.otf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-ExtraLight.ttf'):
        try: font = ImageFont.truetype(fp, 220); break
        except Exception: pass
    if font is None: font = ImageFont.load_default(size=220)
    G0 = 512; gi = Image.new('L', (G0, G0), 0); dr = ImageDraw.Draw(gi)
    bx = dr.textbbox((0, 0), '999', font=font); tw, th = bx[2] - bx[0], bx[3] - bx[1]
    dr.text(((G0 - tw) / 2 - bx[0], (G0 - th) / 2 - bx[1]), '999', fill=255, font=font)
    glyph = np.asarray(gi, np.float64) / 255
    span = R0 * 2 * 0.72 * G0 / max(tw, 1)                   # (the number fills most of the circle's width)
    gx = np.clip((dx / span + 0.5) * G0, 0, G0 - 1).astype(int); gy = np.clip((0.5 - dy / span) * G0, 0, G0 - 1).astype(int)
    a_ = np.where(ring, glyph[gy, gx], 0)[..., None]
    base = base * (1 - a_) + np.array([0.05, 0.05, 0.06]) * a_
    print('shirt: 999 on the back,', int(ring.sum()), 'texels in the circle')
    simg = Image.fromarray((np.clip(base, 0, 1) * 255).astype(np.uint8))
    buf = io.BytesIO(); simg.save(buf, 'JPEG', quality=85); STEX = buf.getvalue(); simg.save(out + '.shirt.png')
    SHIRT_MESH = (TPb, TNb, TU, SJ, SW, TI)
    # his body under it sits a few millimetres further in, so it never shows through the shirt as he moves
    cov = sum(WE[:, k] * np.array([any(t in n for t in ('Spine', 'Shoulder', 'Arm')) for n in names])[JO[:, k]] for k in range(4))
    tk = np.clip((cov - 0.5) / 0.3, 0, 1) * (P[:, 1] < neckB - 0.015)
    P = P - N * (0.004 * tk)[:, None]
    print('shirt: corners', len(TPb), 'scale', round(float(s), 4), 'texture bytes', len(STEX))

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
iUV = add((MODEL_COL if MODEL else UV).astype(np.float32), 34962, 'VEC3' if MODEL else 'VEC2')   # (with --model: its colours)
iJ = add(JO.astype(np.uint8), 34962, 'VEC4', 5121)
iW = add(np.round(wn * 255).clip(0, 255).astype(np.uint8), 34962, 'VEC4', 5121, norm=True)
iIdx = add(IDX.reshape(-1).astype(np.uint16 if len(P) < 65536 else np.uint32), 34963, 'SCALAR', 5123 if len(P) < 65536 else 5125)
while len(blob) % 4: blob.append(0)
if not MODEL: toff = len(blob); blob.extend(TEX); views.append({'buffer': 0, 'byteOffset': toff, 'byteLength': len(TEX)}); iTexView = len(views) - 1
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
     'images': [] if MODEL else [{'bufferView': iTexView, 'mimeType': 'image/jpeg'}],
     'skins': [{'joints': [jmap[k] for k in joints], 'inverseBindMatrices': iIBM}],
     'animations': [], 'extras': {'speeds': {k: v * HIPS_K for k, v in speeds.items()}}}
if MODEL:   # (coloured corner by corner: no texture of its own)
    G['meshes'][0]['primitives'][0]['attributes'] = {'POSITION': iPos, 'NORMAL': iNor, 'COLOR_0': iUV, 'JOINTS_0': iJ, 'WEIGHTS_0': iW}
    G['materials'][0] = {'name': 'redline_body', 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.8}}
    G['textures'] = []; G['images'] = []
    G['asset']['extras']['model'] = 'JUICE WRLD MODEL GIVE CREDITS TO KYLENVR by kylenlanghamrap (Sketchfab), CC BY 4.0, rigged on the survivor skeleton and coloured for FortDay'
    SHIRT_MESH = MODEL_JACKET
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
if SHIRT_MESH:   # the shirt: one more mesh on the skeleton, with its own white fabric
    X, Xn, XU, XJ, XW, XI = SHIRT_MESH
    a = {'POSITION': add(X.astype(np.float32), 34962, 'VEC3', mm=True), 'NORMAL': add(Xn.astype(np.float32), 34962, 'VEC3'),
         'TEXCOORD_0': add(XU.astype(np.float32), 34962, 'VEC2'), 'JOINTS_0': add(XJ.astype(np.uint8), 34962, 'VEC4', 5121),
         'WEIGHTS_0': add(np.round(XW * 255).clip(0, 255).astype(np.uint8), 34962, 'VEC4', 5121, norm=True)}
    ii = add(XI.reshape(-1).astype(np.uint16), 34963, 'SCALAR', 5123)
    while len(blob) % 4: blob.append(0)
    o2 = len(blob); blob.extend(STEX); views.append({'buffer': 0, 'byteOffset': o2, 'byteLength': len(STEX)})
    G['images'].append({'bufferView': len(views) - 1, 'mimeType': 'image/jpeg'})
    G['textures'].append({'source': len(G['images']) - 1, 'sampler': 0})
    G['materials'].append({'name': 'redline_shirt', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': len(G['textures']) - 1}, 'metallicFactor': 0, 'roughnessFactor': 0.85}})
    G['meshes'].append({'name': 'RedlineShirt', 'primitives': [{'attributes': a, 'indices': ii, 'material': len(G['materials']) - 1}]})
    nodes.append({'name': 'RedlineShirt', 'mesh': len(G['meshes']) - 1, 'skin': 0}); nodes[0]['children'].append(len(nodes) - 1)
    if not MODEL: G['asset']['extras']['shirt'] = 'Nike Long Sleeve Shirt by Pedro240sx (Sketchfab), CC BY 4.0, fitted, made white (logo left out), 999 added for FortDay'
if DREADS_MESH:   # the dreads: one more mesh on his head, coloured root to tip
    X, Xn, Xc, XJ, XW, XI = DREADS_MESH
    a = {'POSITION': add(X.astype(np.float32), 34962, 'VEC3', mm=True), 'NORMAL': add(Xn.astype(np.float32), 34962, 'VEC3'),
         'COLOR_0': add(Xc.astype(np.float32), 34962, 'VEC3'), 'JOINTS_0': add(XJ.astype(np.uint8), 34962, 'VEC4', 5121),
         'WEIGHTS_0': add(np.round(XW * 255).clip(0, 255).astype(np.uint8), 34962, 'VEC4', 5121, norm=True)}
    ii = add(XI.reshape(-1).astype(np.uint16), 34963, 'SCALAR', 5123)
    G['materials'].append({'name': 'redline_dreads', 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.9}})
    G['meshes'].append({'name': 'RedlineDreads', 'primitives': [{'attributes': a, 'indices': ii, 'material': len(G['materials']) - 1}]})
    nodes.append({'name': 'RedlineDreads', 'mesh': len(G['meshes']) - 1, 'skin': 0}); nodes[0]['children'].append(len(nodes) - 1)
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
