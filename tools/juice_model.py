#!/usr/bin/env python3
"""Prepare the uploaded Juice Earth model (a rigged GLB with no colours) for the game.

- paints each separate piece of the model in Juice Earth's colours (vertex colours): black jacket, white undershirt,
  black pants and boots, brown skin, dark dreads with blonde tips, silver chains and watch
- --debug paints every piece a different bright colour, to see which piece is which
- makes the file smaller: drops the unused texture coordinates, stores bone weights and indices compactly

usage: python3 tools/juice_model.py <input.glb> <output.glb>
"""
import json, struct, sys
import numpy as np

src, dst = [a for a in sys.argv[1:] if not a.startswith('--')][:2]
b = open(src, 'rb').read()
jl = struct.unpack('<I', b[12:16])[0]
J = json.loads(b[20:20 + jl])
bin_off = 20 + jl + 8
BIN = b[bin_off:]

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def read(ai):
    a = J['accessors'][ai]; bv = J['bufferViews'][a['bufferView']]
    dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); stride = bv.get('byteStride', 0)
    if stride and stride != dt.itemsize * n:
        raw = np.frombuffer(BIN, np.uint8, a['count'] * stride, off).reshape(a['count'], stride)[:, :dt.itemsize * n]
        return np.ascontiguousarray(raw).view(dt).reshape(a['count'], n)
    return np.frombuffer(BIN, dt, a['count'] * n, off).reshape(a['count'], n).copy()

def col(h): return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32)

def pieces(P, I):
    """split a mesh into its separate pieces (vertices at the same spot count as joined); largest first"""
    _, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True); inv = inv.reshape(-1)
    par = np.arange(inv.max() + 1)
    def f(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for t in I.reshape(-1, 3):
        a = f(inv[t[0]]); par[f(inv[t[1]])] = a; par[f(inv[t[2]])] = a
    r = np.array([f(v) for v in inv]); u, cnt = np.unique(r, return_counts=True)
    out = []
    for c in u[np.argsort(-cnt, kind='stable')]:
        m = r == c; Q = P[m]; out.append((m, Q.min(0), Q.max(0), len(Q)))
    return out

DEBUG = '--debug' in sys.argv
SKIN, SKIN_D = col(0x8a5634), col(0x6e4128)
JACKET, SHIRT, PANTS, BOOT, LACE = col(0x1b1b1e), col(0xf4f3ef), col(0x1d1d20), col(0x121214), col(0x3a3a3e)
HAIR, TIP, EYE, BROW, LIP, TEETH = col(0x16100c), col(0xc08a3a), col(0x15100c), col(0x1a120c), col(0x5a3322), col(0xeee8dc)
SILVER, GOLD, STRAP = col(0xd2d6dc), col(0xd9b04a), col(0x18181a)
RAINBOW = [col(h) for h in (0xff3030, 0x30d040, 0x3070ff, 0xffd020, 0xff40ff, 0x30e0e0, 0xff8a20, 0xffffff, 0x8040ff, 0x804000)]

def paint(i, P, I):
    """a colour for every vertex: each separate piece of the model (jacket, undershirt, pants, boots...) gets its own"""
    C = np.zeros((len(P), 3), np.float32); x, y, z = P[:, 0], P[:, 1], P[:, 2]
    parts = pieces(P, I)
    if DEBUG:
        for k, (m, lo, hi, n) in enumerate(parts): C[m] = RAINBOW[k % len(RAINBOW)]
        return C.astype(np.uint8)
    for k, (m, lo, hi, n) in enumerate(parts):
        cx, w = (lo[0] + hi[0]) / 2, hi[0] - lo[0]
        if i == 1:   # the body
            if k == 0: c = JACKET                                  # the jacket (sleeveless, collar up)
            elif k == 1: c = PANTS
            elif k == 2: c = SHIRT                                 # undershirt with short sleeves
            elif k in (3, 4): c = BOOT
            elif k in (5, 6): c = SKIN                             # arms and hands
            elif hi[1] < 0.16: c = LACE                            # laces and eyelets on the boots
            elif 0.36 < lo[1] and hi[1] < 0.4: c = SILVER          # snaps on the cargo pockets
            elif 0.44 < lo[1] and hi[1] < 0.56: c = SILVER         # the chain on his hip
            elif abs(cx) > 0.25: c = STRAP                         # watch strap
            elif lo[1] > 0.76 and n > 250: c = JACKET              # inside of the jacket's collar
            elif lo[1] > 0.76: c = SILVER                          # necklaces
            else: c = SILVER                                       # pendant
        elif i == 0:  # dreads
            c = None
        elif i == 3:  # head: face, mouth, eyebrows
            c = SKIN if k == 0 else BROW if lo[1] > 0.9 else LIP
        elif i == 4: c = EYE
        else: c = SILVER                                           # watch face
        if c is not None: C[m] = c
    if i == 0:   # dreads: dark at the roots, blonde toward the tips
        d = np.sqrt(x ** 2 + ((y - 0.905) * 0.9) ** 2 + (z + 0.012) ** 2)
        t = np.clip((d - 0.064) / 0.035, 0, 1) ** 1.4
        t = np.maximum(t, np.clip((y - 0.965) / 0.025, 0, 1))
        C[:] = HAIR[None, :] * (1 - t[:, None]) + TIP[None, :] * t[:, None]
    if i == 3:   # the scalp under the dreads is dark so no skin shows between them
        sc = (y > 0.915) | ((y > 0.88) & (z < -0.02))
        C[sc & np.all(C == SKIN, axis=1)] = HAIR
    return np.clip(C, 0, 255).astype(np.uint8)

out = bytearray(); views = []; accs = []
def put(arr, target=None):
    while len(out) % 4: out.append(0)
    off = len(out); out.extend(arr.tobytes())
    v = {'buffer': 0, 'byteOffset': off, 'byteLength': arr.nbytes}
    if target: v['target'] = target
    views.append(v); return len(views) - 1
def acc(arr, ctype, typ, normalized=False, minmax=False, target=None):
    v = put(arr, target); a = {'bufferView': v, 'componentType': ctype, 'count': int(arr.shape[0]), 'type': typ}
    if normalized: a['normalized'] = True
    if minmax: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    accs.append(a); return len(accs) - 1

for mi, m in enumerate(J['meshes']):
    p = m['primitives'][0]; A = p['attributes']
    P = read(A['POSITION']).astype(np.float32); N = read(A['NORMAL']).astype(np.float32)
    Jn = read(A['JOINTS_0']); W = read(A['WEIGHTS_0']).astype(np.float32); I = read(p['indices']).reshape(-1)
    assert Jn.max() < 256 and len(P) < 65536
    W = W / np.maximum(W.sum(1, keepdims=True), 1e-6); Wq = np.round(W * 255).astype(np.int32)
    Wq[np.arange(len(Wq)), Wq.argmax(1)] += 255 - Wq.sum(1)   # exact sum of 255
    na = {'POSITION': acc(P, 5126, 'VEC3', minmax=True, target=34962), 'NORMAL': acc(N, 5126, 'VEC3', target=34962),
          'COLOR_0': acc(paint(mi, P, I), 5121, 'VEC3', normalized=True, target=34962),
          'JOINTS_0': acc(Jn.astype(np.uint8), 5121, 'VEC4', target=34962), 'WEIGHTS_0': acc(Wq.astype(np.uint8), 5121, 'VEC4', normalized=True, target=34962)}
    p['attributes'] = na; p['indices'] = acc(I.astype(np.uint16), 5123, 'SCALAR', target=34963)
for sk in J['skins']:
    sk['inverseBindMatrices'] = acc(read(sk['inverseBindMatrices']).astype(np.float32), 5126, 'MAT4')
J['materials'] = [{'name': mat['name'].split('_')[-2] if '_' in mat['name'] else mat['name'], 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.0, 'roughnessFactor': 0.9}} for mat in J['materials']]
for k in ('textures', 'images', 'samplers'): J.pop(k, None)
J['accessors'] = accs; J['bufferViews'] = views
while len(out) % 4: out.append(0)
J['buffers'] = [{'byteLength': len(out)}]
js = json.dumps(J, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(out)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(out), b'BIN\x00') + bytes(out)
open(dst, 'wb').write(glb)
print('wrote', dst, len(glb), 'bytes (was', len(b), ')')
