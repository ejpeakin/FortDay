#!/usr/bin/env python3
"""Makes the Barter Bot's body (assets/trader.glb) from the uploaded rigged mannequin (exported-model_21.glb).

usage: PYTHONPATH=<folder with numpy> python3 tools/trader_model.py <exported-model_21.glb> <out.glb>

The upload is a smooth orange wooden-mannequin figure with blue rings at its joints, a full skeleton (pelvis, spine_01..03,
neck_01, head, upperarm_l, ...) and 250 animations. This turns it into a robot: no texture, colours per corner instead,
painted by the bone each part rides on and where it sits (a white-steel head, a blue armoured chest and belly, steel arms and legs, dark
gunmetal hands, hips and feet) with dark rubber where the blue rings were and a dark seam at the waist, so it reads
as separate metal pieces. The game adds his visor, eyes, antenna and chest
light on top (src/80b_trader.js). Only the animations the game uses are kept.
"""
import json, struct, sys, io
import numpy as np
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
b = open(src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); BIN = b[20 + jl + 8:]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def read(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0); stride = v.get('byteStride', dt.itemsize * n)
    raw = np.frombuffer(BIN, dtype=np.uint8, count=stride * (a['count'] - 1) + dt.itemsize * n, offset=off)
    rows = np.lib.stride_tricks.as_strided(raw, shape=(a['count'], dt.itemsize * n), strides=(stride, 1))
    arr = np.ascontiguousarray(rows).view(dt).reshape(a['count'], n)
    if a.get('normalized') and dt != np.float32: arr = arr.astype(np.float32) / np.iinfo(dt).max
    return arr

prim = j['meshes'][0]['primitives'][0]; A = prim['attributes']
P, N, UV, J, Wt = read(A['POSITION']), read(A['NORMAL']), read(A['TEXCOORD_0']), read(A['JOINTS_0']).astype(np.int64), read(A['WEIGHTS_0']).astype(np.float32)
I = read(prim['indices']).reshape(-1).astype(np.uint32)
skin = j['skins'][0]; joints = skin['joints']; names = [j['nodes'][k]['name'] for k in joints]

# the texture: which corners sit in the blue rings
img = j['images'][0]; v = j['bufferViews'][img['bufferView']]; o = v.get('byteOffset', 0)
tex = np.asarray(Image.open(io.BytesIO(BIN[o:o + v['byteLength']])).convert('RGB')).astype(np.float32) / 255
H, Wd = tex.shape[:2]
px = tex[np.clip((UV[:, 1] % 1) * H, 0, H - 1).astype(int), np.clip((UV[:, 0] % 1) * Wd, 0, Wd - 1).astype(int)]
ring = px[:, 2] > px[:, 0] + 0.1

def lin(h): return (np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32) / 255) ** 2.2
main = J[np.arange(len(J)), Wt.argmax(1)]; mname = np.array([names[k] for k in main])
HEAD, CHEST, BELLY, LIMB, DARK, RUBBER, SEAM = lin(0xdfe5ea), lin(0x2466b4), lin(0x1d4f8c), lin(0xb4bec9), lin(0x3a414b), lin(0x1b1e24), lin(0x2a2f37)
C = np.tile(LIMB, (len(P), 1))
def isn(*k): return np.array([any(n.startswith(x) for x in k) for n in mname])
x, y = np.abs(P[:, 0]), P[:, 1]
trunk = (x < 0.2) & (y > 0.86) & (y < 1.5) & ~isn('upperarm', 'head', 'neck')
C[trunk & (y >= 1.13)] = CHEST                                    # the chest plate
C[trunk & (y < 1.13)] = BELLY                                     # the belly
C[trunk & (y > 1.095) & (y < 1.13)] = SEAM                        # the seam at the waist
C[(x < 0.24) & (y > 0.78) & (y <= 0.86)] = DARK                   # the hips
C[isn('head', 'neck')] = HEAD
C[isn('hand', 'index', 'middle', 'pinky', 'ring', 'thumb', 'foot', 'ball')] = DARK
C[ring] = RUBBER
C *= (0.94 + 0.06 * np.random.default_rng(7).random((len(P), 1))).astype(np.float32)
col = np.clip(C * 255 + 0.5, 0, 255).astype(np.uint8)   # (linear, as the game reads it)

KEEP = ['Idle_A', 'Idle_Talking', 'Greeting', 'Walk', 'Rifle_Idle', 'Rifle_Run', 'Rifle_Fire', 'Hit_Chest', 'Death_A', 'Angry', 'Yes']
anims = [a for a in j['animations'] if a['name'] in KEEP]

# ---- write the glb
blob = bytearray(); views = []; accs = []
def add(arr, ctype, typ, target=None, norm=False, minmax=False):
    while len(blob) % 4: blob.append(0)
    data = np.ascontiguousarray(arr).tobytes(); views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), **({'target': target} if target else {})}); blob.extend(data)
    a = {'bufferView': len(views) - 1, 'componentType': ctype, 'count': len(arr), 'type': typ}
    if norm: a['normalized'] = True
    if minmax: a['min'] = np.asarray(arr).min(0).reshape(-1).tolist(); a['max'] = np.asarray(arr).max(0).reshape(-1).tolist()
    accs.append(a); return len(accs) - 1
attrs = {'POSITION': add(P.astype(np.float32), 5126, 'VEC3', 34962, minmax=True), 'NORMAL': add(N.astype(np.float32), 5126, 'VEC3', 34962),
         'COLOR_0': add(col, 5121, 'VEC3', 34962, norm=True), 'JOINTS_0': add(J.astype(np.uint8), 5121, 'VEC4', 34962), 'WEIGHTS_0': add(Wt, 5126, 'VEC4', 34962)}
ind = add(I.astype(np.uint16 if len(P) < 65536 else np.uint32), 5123 if len(P) < 65536 else 5125, 'SCALAR', 34963)
ibm = add(read(skin['inverseBindMatrices']).astype(np.float32), 5126, 'MAT4')
cache = {}
def acc_of(i):
    if i not in cache:
        a = j['accessors'][i]; arr = read(i).astype(np.float32); cache[i] = add(arr, 5126, a['type'], minmax=(a['type'] == 'SCALAR'))
    return cache[i]
outA = []
for an in anims:
    samp = [{'input': acc_of(s['input']), 'output': acc_of(s['output']), 'interpolation': s.get('interpolation', 'LINEAR')} for s in an['samplers']]
    outA.append({'name': an['name'], 'samplers': samp, 'channels': an['channels']})
nodes = [dict(n) for n in j['nodes']]
for n in nodes: n.pop('camera', None)
mesh_node = next(k for k, n in enumerate(nodes) if 'mesh' in n)
g = {'asset': {'version': '2.0', 'generator': 'FortDay tools/trader_model.py'}, 'scene': 0, 'scenes': j['scenes'], 'nodes': nodes,
     'meshes': [{'name': 'trader', 'primitives': [{'attributes': attrs, 'indices': ind, 'material': 0}]}],
     'materials': [{'name': 'trader', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}}],
     'skins': [{'joints': joints, 'inverseBindMatrices': ibm, **({'skeleton': skin['skeleton']} if 'skeleton' in skin else {})}],
     'animations': outA, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
while len(blob) % 4: blob.append(0)
g['buffers'][0]['byteLength'] = len(blob)
js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
f = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
open(out, 'wb').write(f)
print('vertices', len(P), 'triangles', len(I) // 3, 'clips', [a['name'] for a in outA], 'rings', int(ring.sum()), 'wrote', out, len(f), 'bytes')
