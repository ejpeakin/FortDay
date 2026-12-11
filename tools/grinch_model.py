#!/usr/bin/env python3
"""Makes El Grinch's detailed body (assets/grinch.glb) from the uploaded "The Grinch" model (shizuniik on Sketchfab).

usage: PYTHONPATH=<folder with numpy and meshoptimizer> python3 tools/grinch_model.py <the_grinch.glb> <out.glb>

The uploaded model is a plain grey figure in a T pose, built like a puppet from separate pieces (body, head, neck, nose,
upper arms, forearms, hands, five fingers, thighs, shins, feet) with round balls at the shoulders, elbows and knees. It has
no skeleton, so this gives it one with the bone names the game's detailed bodies use (Hips, Spine, Spine1, Spine2, Neck,
Head, LeftArm, LeftForeArm, LeftHand, LeftUpLeg, LeftLeg, LeftFoot, ...; left is +x). Each piece rides one bone (the
body bends smoothly along its spine), so it is posed from the normal body every frame like Santa (src/79g_elfmodel.js).

It also paints him (green fur, a lighter muzzle, darker hands and feet) and gives him a face, which the model has none
of: yellow eyes with red irises under heavy, sly green lids, dark brows, and a wide-open evil laughing grin. Colours are per corner, so the
file has no texture. The pieces are thinned from 19,000 triangles to about 9,000.
"""
import json, struct, sys
import numpy as np
import meshoptimizer as mo

src, out = sys.argv[1], sys.argv[2]
b = open(src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); BIN = b[20 + jl + 8:]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def read(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0); stride = v.get('byteStride', dt.itemsize * n)
    raw = np.frombuffer(BIN, dtype=np.uint8, count=stride * (a['count'] - 1) + dt.itemsize * n, offset=off)
    rows = np.lib.stride_tricks.as_strided(raw, shape=(a['count'], dt.itemsize * n), strides=(stride, 1))
    return np.ascontiguousarray(rows).view(dt).reshape(a['count'], n)

# ---- every piece in metres, standing up (y up, facing +z), feet on y = 0
WM = {}
def walk(i, M):
    n = j['nodes'][i]; L = np.array(n['matrix'], dtype=np.float64).reshape(4, 4).T if 'matrix' in n else np.eye(4)
    M = M @ L; WM[i] = M
    for c in n.get('children', []): walk(c, M)
for r in j['scenes'][0]['nodes']: walk(r, np.eye(4))
parts = {}
for i, n in enumerate(j['nodes']):
    if 'mesh' not in n: continue
    pr = j['meshes'][n['mesh']]['primitives'][0]
    P = read(pr['attributes']['POSITION']).astype(np.float64)
    P = (WM[i] @ np.c_[P, np.ones(len(P))].T).T[:, :3]
    parts[n['name'].split('__')[0]] = (P, read(pr['indices']).reshape(-1).astype(np.uint32))
lo = min(p[0][:, 1].min() for p in parts.values())
for k in parts: parts[k][0][:, 1] -= lo

def weld(P, I):
    """join corners that sit in the same place (the pieces come with every corner split)"""
    key = np.round(P / 1e-5).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1); I = inv[I].reshape(-1, 3)
    I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    return P[first], I.reshape(-1).astype(np.uint32)

def thin(P, I, keep):
    dst = np.zeros_like(I); n = mo.simplify(dst, I, P.astype(np.float32), target_index_count=max(3, int(len(I) * keep) // 3 * 3), target_error=0.01)
    I = dst[:n]; used, remap = np.unique(I, return_inverse=True)
    return P[used], remap.reshape(-1).astype(np.uint32)

# how much of each piece to keep (the round joint balls and the fingers are far more detailed than they need to be)
KEEP = {'Hombro': 0.2, 'Codo': 0.2, 'Rodilla': 0.2, 'Pie': 0.35, 'Pierna': 0.4, 'Pierna1': 0.4, 'Brazo': 0.45, 'Antebrazo': 0.45,
        'Mano': 0.5, 'Dedo1': 0.5, 'Dedo2': 0.5, 'Dedo3': 0.5, 'Dedo4': 0.5, 'Dedo5': 0.5, 'Nariz': 0.3, 'Torso': 1, 'Cabeza': 1, 'Cuello': 1}

# ---- the skeleton (metres, as the model stands); left is +x
BONES = [  # name, parent, position
    ('Hips', None, (0, 0.50, -0.05)), ('Spine', 'Hips', (0, 0.66, -0.06)), ('Spine1', 'Spine', (0, 0.84, -0.07)), ('Spine2', 'Spine1', (0, 1.02, -0.09)),
    ('Neck', 'Spine2', (0, 1.215, -0.105)), ('Head', 'Neck', (0, 1.31, -0.105)), ('HeadTop_End', 'Head', (0, 1.618, -0.105)),
]
for s, X in (('Left', 1), ('Right', -1)):
    BONES += [(s + 'Shoulder', 'Spine2', (0.03 * X, 1.20, -0.13)), (s + 'Arm', s + 'Shoulder', (0.09 * X, 1.201, -0.13)),
              (s + 'ForeArm', s + 'Arm', (0.311 * X, 1.209, -0.134)), (s + 'Hand', s + 'ForeArm', (0.622 * X, 1.214, -0.133)),
              (s + 'HandMiddle1', s + 'Hand', (0.70 * X, 1.215, -0.138)),
              (s + 'UpLeg', 'Hips', (0.06 * X, 0.49, -0.047)), (s + 'Leg', s + 'UpLeg', (0.056 * X, 0.332, -0.04)),
              (s + 'Foot', s + 'Leg', (0.055 * X, 0.088, -0.05)), (s + 'ToeBase', s + 'Foot', (0.06 * X, 0.02, 0.095)),
              (s + 'Toe_End', s + 'ToeBase', (0.06 * X, 0.02, 0.17))]
BI = {n: i for i, (n, _, _) in enumerate(BONES)}
BP = np.array([p for _, _, p in BONES], dtype=np.float64); BP[:, 1] -= lo
# which bone each piece rides (by side, +x is left)
RIDE = {'Hombro': 'Arm', 'Brazo': 'Arm', 'Codo': 'ForeArm', 'Antebrazo': 'ForeArm', 'Mano': 'Hand', 'Dedo1': 'Hand', 'Dedo2': 'Hand', 'Dedo3': 'Hand',
        'Dedo4': 'Hand', 'Dedo5': 'Hand', 'Pierna': 'UpLeg', 'Rodilla': 'Leg', 'Pierna1': 'Leg', 'Pie': 'Foot', 'Cabeza': 'Head', 'Nariz': 'Head', 'Cuello': 'Neck'}
SPINE = [('Hips', 0.52), ('Spine', 0.66), ('Spine1', 0.84), ('Spine2', 1.02)]

# ---- colours (the game draws colours as given, with no colour-space change, so these are the colours you see in full light)
def lin(h): return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.0
FUR, FUR_DARK, MUZZLE, NOSE = lin(0x5e9a26), lin(0x41721a), lin(0x9dbf3e), lin(0x4a7d1c)
BROW = lin(0x2a4410)
rng = np.random.default_rng(1957)

pos, nor, col, jo, we, idx = [], [], [], [], [], []
def emit(P, I, N, C, J, Wt):
    base = sum(len(p) for p in pos)
    pos.append(P); nor.append(N); col.append(C); jo.append(J); we.append(Wt); idx.append(I + base)

def normals(P, I):
    T = I.reshape(-1, 3); fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros_like(P)
    for k in range(3): np.add.at(N, T[:, k], fn)
    return N / np.maximum(1e-12, np.linalg.norm(N, axis=1, keepdims=True))

head_PI = None
for name, (P, I) in parts.items():
    P, I = weld(P, I); P, I = thin(P, I, KEEP.get(name, 0.5)); N = normals(P, I); n = len(P)
    J = np.zeros((n, 4), np.uint8); Wt = np.zeros((n, 4), np.float32)
    if name == 'Torso':   # the body bends along its spine
        y = P[:, 1] + lo
        for v in range(n):
            if y[v] <= SPINE[0][1]: J[v, 0] = BI['Hips']; Wt[v, 0] = 1; continue
            if y[v] >= SPINE[-1][1]: J[v, 0] = BI['Spine2']; Wt[v, 0] = 1; continue
            for k in range(3):
                a, b2 = SPINE[k], SPINE[k + 1]
                if a[1] <= y[v] <= b2[1]: t = (y[v] - a[1]) / (b2[1] - a[1]); J[v, :2] = [BI[a[0]], BI[b2[0]]]; Wt[v, :2] = [1 - t, t]; break
    else:
        r = RIDE[name]
        if r in ('Head', 'Neck'): J[:, 0] = BI[r]
        else: J[:, 0] = np.where(P[:, 0] > 0, BI['Left' + r], BI['Right' + r])
        Wt[:, 0] = 1
    # paint
    C = np.tile(FUR, (n, 1)) * (0.9 + 0.2 * rng.random((n, 1)))      # mottled fur
    if name in ('Mano', 'Dedo1', 'Dedo2', 'Dedo3', 'Dedo4', 'Dedo5', 'Pie'): C = np.tile(FUR_DARK, (n, 1)) * (0.92 + 0.16 * rng.random((n, 1)))
    if name == 'Nariz': C = np.tile(NOSE, (n, 1))
    if name == 'Cabeza':
        y = P[:, 1] + lo
        # the muzzle: the round lower face in front, lighter and yellower
        m = np.clip((P[:, 2] + 0.02) / 0.04, 0, 1) * np.clip((1.5 - y) / 0.03, 0, 1) * np.clip((y - 1.335) / 0.03, 0, 1)
        C = C * (1 - m[:, None]) + MUZZLE * m[:, None] * (0.95 + 0.1 * rng.random((n, 1)))
        # dark, heavy brows on the ridge above the eyes, rising to the outside
        ax = np.abs(P[:, 0]); by = 1.556 + 0.06 * np.clip(ax - 0.02, 0, None)
        br = (np.abs(y - by) < 0.009) & (ax > 0.012) & (ax < 0.085) & (P[:, 2] > -0.06)
        C[br] = BROW
        head_PI = (P.copy(), I.copy(), N.copy())
    emit(P.astype(np.float32), I, N.astype(np.float32), C, J, Wt)

# ---- the face, made here and laid on the head: found by casting rays at the head from the front
HP, HI, HN = head_PI; HT = HI.reshape(-1, 3)
def hit(x, y):
    """where a ray going -z at (x, y) first meets the head, and the head's normal there"""
    o = np.array([x, y - lo + 0, 1.0]); d = np.array([0, 0, -1.0])
    A, B, Cc = HP[HT[:, 0]], HP[HT[:, 1]], HP[HT[:, 2]]; e1, e2 = B - A, Cc - A
    p = np.cross(d, e2); det = (e1 * p).sum(1); ok = np.abs(det) > 1e-12; inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
    s = o - A; u = (s * p).sum(1) * inv; q = np.cross(s, e1); v = (d * q).sum(1) * inv; t = (e2 * q).sum(1) * inv
    m = ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t > 0)
    if not m.any(): return None
    k = np.argmin(np.where(m, t, 1e9)); n = np.cross(e1[k], e2[k]); n /= np.linalg.norm(n)
    if n[2] < 0: n = -n
    return o + d * t[k], n

def ellipsoid(c, r, seg=14, ring=10):
    P, N, I = [], [], []
    for a in range(ring + 1):
        th = np.pi * a / ring
        for s in range(seg + 1):
            ph = 2 * np.pi * s / seg; u = np.array([np.sin(th) * np.cos(ph), np.cos(th), np.sin(th) * np.sin(ph)])
            P.append(c + u * r); nn = u / r; N.append(nn / np.linalg.norm(nn))
    for a in range(ring):
        for s in range(seg):
            p0 = a * (seg + 1) + s; p1 = p0 + seg + 1
            I += [p0, p0 + 1, p1, p0 + 1, p1 + 1, p1]   # (wound to face outward)
    return np.array(P), np.array(N), np.array(I, np.uint32)

head = BI['Head']
def emit_face(P, N, I, C):
    n = len(P); J = np.zeros((n, 4), np.uint8); J[:, 0] = head; Wt = np.zeros((n, 4), np.float32); Wt[:, 0] = 1
    emit(P.astype(np.float32), I, N.astype(np.float32), C, J, Wt)

EYE_W, EYE_IRIS, EYE_PUPIL, LID = lin(0xf3d43a), lin(0xc4261c), lin(0x120806), lin(0x57922a)
for X in (1, -1):
    ex, ey = 0.027 * X, 1.536   # (the face is narrow up here: it curves away to the sides from about 4 cm out)
    h = hit(ex, ey); sp, sn = h
    r = np.array([0.022, 0.019, 0.015]); c = sp + np.array([0, 0, 0.006])   # they bulge out of the hollow under the brow
    P, N, I = ellipsoid(c, r, 30, 20)
    rel = P - c; C = np.tile(EYE_W, (len(P), 1))
    # the iris and pupil look a little inward and up, toward the middle of the face (a sly sideways look)
    ic = np.array([-0.004 * X, -0.003]); dxy = (rel[:, :2] - ic) / np.array([0.0088, 0.0088])
    front = rel[:, 2] > 0.005
    C[front & ((dxy ** 2).sum(1) < 1)] = EYE_IRIS; C[front & ((dxy ** 2).sum(1) < 0.2)] = EYE_PUPIL
    # heavy upper lid: everything above a line that drops toward the nose is green, and pushed out a little
    lidline = 0.005 + 0.25 * (rel[:, 0] * X)            # higher on the outside, lower toward the nose
    lid = rel[:, 1] > lidline
    C[lid] = LID; P[lid] = c + rel[lid] * 1.1
    emit_face(P, N, I, C)

# the evil laugh: a wide-open grin whose corners curl up high toward his cheeks. A row of top teeth (with dark gaps
# between them) under the top lip, the dark open mouth below with a red tongue at the bottom, a few bottom teeth along the
# lower lip, and a dark laugh crease curling up and out from each corner. Each band has its own corners, so the colours
# stay sharp instead of blending into each other.
MOUTH, TEETH, TONGUE = lin(0x1c0605), lin(0xeee6c4), lin(0xa8282a)
NXM, W = 80, 0.086
def lips(t):
    """the top lip and the bottom lip at t (-1 left corner .. 1 right corner)"""
    top = 1.424 + 0.026 * t ** 2 + 0.008 * t ** 6                       # high at the corners: the grin
    return top, top - 0.058 * (1 - t ** 2) ** 0.8 - 0.0015                # wide open in the middle: mid-cackle
def onhead(x, y, lift=0.0016):
    h = hit(x, y)
    if h is None: h = hit(x * 0.97, y)
    sp, sn = h; return sp + sn * lift, sn
P, N, C, I = [], [], [], []
def quad(pts, col):
    b0 = len(P)
    for (x, y, lift) in pts: q, n = onhead(x, y, lift); P.append(q); N.append(n); C.append(col)
    I.extend([b0, b0 + 1, b0 + 2, b0 + 2, b0 + 1, b0 + 3])
# bands down the mouth, as fractions from the top lip (0) to the bottom lip (1); the teeth sit a hair proud of the hole
BANDS = [(0.0, 0.22, 'top'), (0.22, 0.66, None), (0.66, 0.9, 'tongue'), (0.9, 1.0, 'bottom')]
for k in range(NXM):
    t0, t1 = -1 + 2 * k / NXM, -1 + 2 * (k + 1) / NXM; x0, x1 = W * t0, W * t1
    (a0, b0_), (a1, b1) = lips(t0), lips(t1); tm = (t0 + t1) / 2
    gap = k % 5 == 4                                                      # the dark line between two teeth
    for f0, f1, kind in BANDS:
        shade = MOUTH; lift = 0.0016
        if kind == 'top' and abs(tm) < 0.8 and not gap: shade, lift = TEETH, 0.0021
        elif kind == 'tongue' and abs(tm) < 0.55: shade = TONGUE
        elif kind == 'bottom' and abs(tm) < 0.5 and not gap: shade, lift = TEETH, 0.0021
        y00, y01 = a0 + (b0_ - a0) * f0, a0 + (b0_ - a0) * f1; y10, y11 = a1 + (b1 - a1) * f0, a1 + (b1 - a1) * f1
        quad([(x0, y00, lift), (x0, y01, lift), (x1, y10, lift), (x1, y11, lift)], shade)
# the laugh creases: from just past each corner, a thin dark line curling up and out over the cheek
for X in (1, -1):
    seg = 10
    for k in range(seg):
        u0, u1 = k / seg, (k + 1) / seg
        def at(u): return X * (W - 0.006 + 0.01 * u), lips(1)[0] - 0.002 + 0.024 * u ** 1.3
        (xa, ya), (xb, yb) = at(u0), at(u1); w0, w1 = 0.0028 * (1 - u0 * 0.75), 0.0028 * (1 - u1 * 0.75)
        quad([(xa - w0, ya, 0.0016), (xa + w0, ya, 0.0016), (xb - w1, yb, 0.0016), (xb + w1, yb, 0.0016)], MOUTH)
P, N, C = np.array(P), np.array(N), np.array(C)
emit_face(P, N, np.array(I, np.uint32), C)

pos = np.concatenate(pos).astype(np.float32); nor = np.concatenate(nor).astype(np.float32); idx = np.concatenate(idx).astype(np.uint32)
col = np.clip(np.concatenate(col) * 255 + 0.5, 0, 255).astype(np.uint8); jo = np.concatenate(jo); we = np.concatenate(we).astype(np.float32)
print('vertices', len(pos), 'triangles', len(idx) // 3)

# ---- write the glb: the bones stand where they were placed, turned the same way as the model (no turn)
blob = bytearray(); views = []; accs = []
def add(data, target=None):
    while len(blob) % 4: blob.append(0)
    v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)}
    if target: v['target'] = target
    blob.extend(data); views.append(v); return len(views) - 1
def acc(arr, ctype, typ, target=None, minmax=False, norm=False):
    a = {'bufferView': add(arr.tobytes(), target), 'componentType': ctype, 'count': len(arr), 'type': typ}
    if minmax: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    if norm: a['normalized'] = True
    accs.append(a); return len(accs) - 1
attrs = {'POSITION': acc(pos, 5126, 'VEC3', 34962, True), 'NORMAL': acc(nor, 5126, 'VEC3', 34962),
         'COLOR_0': acc(col, 5121, 'VEC3', 34962, norm=True), 'JOINTS_0': acc(jo, 5121, 'VEC4', 34962), 'WEIGHTS_0': acc(we, 5126, 'VEC4', 34962)}
ind = acc(idx.reshape(-1, 1), 5125, 'SCALAR', 34963)
ibm = np.zeros((len(BONES), 4, 4), np.float32)
for i in range(len(BONES)): M = np.eye(4); M[:3, 3] = -BP[i]; ibm[i] = M.T
ibm_i = acc(ibm.reshape(-1, 16), 5126, 'MAT4')
nodes = []
for i, (n, par, _) in enumerate(BONES):
    t = BP[i] - (BP[BI[par]] if par else 0)
    nodes.append({'name': n, 'translation': [float(x) for x in t], 'children': []})
for i, (n, par, _) in enumerate(BONES):
    if par: nodes[BI[par]]['children'].append(i)
for nd in nodes:
    if not nd['children']: del nd['children']
nodes.append({'name': 'grinch', 'mesh': 0, 'skin': 0})
g = {'asset': {'version': '2.0', 'generator': 'FortDay tools/grinch_model.py'}, 'scene': 0, 'scenes': [{'nodes': [0, len(nodes) - 1]}], 'nodes': nodes,
     'meshes': [{'name': 'grinch', 'primitives': [{'attributes': attrs, 'indices': ind, 'material': 0}]}],
     'skins': [{'joints': list(range(len(BONES))), 'inverseBindMatrices': ibm_i, 'skeleton': 0}],
     'materials': [{'name': 'grinch', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}}],
     'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
while len(blob) % 4: blob.append(0)
g['buffers'][0]['byteLength'] = len(blob)
js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
open(out, 'wb').write(glb)
print('wrote', out, len(glb), 'bytes')
