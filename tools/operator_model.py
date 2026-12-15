#!/usr/bin/env python3
"""Makes the Night Operator skin's detailed body (assets/operator.glb) from the uploaded rigged special-forces soldier
(fsb_operator.glb, from Fab): a masked soldier in green camouflage with a helmet, night-vision goggles, gloves, boots
and four magazine pouches on his vest.

usage: PYTHONPATH=<folder with numpy, meshoptimizer, PIL> python3 -P tools/operator_model.py <fsb_operator.glb> <out.glb>

The model has a Mixamo skeleton, so it is posed from the normal body every frame like the Christmas skins
(src/79m_operator.js). This:
- leaves out his rifle (the game gives him his guns) and the two arm patches (a real agency's badge and a flag),
- puts all the other pieces on one skeleton (bone names without "mixamorig:" or the "_12" ends the converter added),
  with the pouches and the magazines in them fixed to the vest under them,
- takes the 1/100 scale out of each bone, so the bones are 1:1 in metres like the mesh,
- thins it from 114,000 triangles to about 20,000 (the triangles left use the original corners, so their texture and
  weights stay exact),
- packs every piece's colour picture into one 2048 x 2048 picture (normal, roughness and metal maps are dropped).
"""
import io, json, re, struct, sys
import numpy as np
import meshoptimizer as mo
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
b = open(src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); BIN = b[20 + jl + 8:]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def read(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', dt.itemsize * n)
    raw = np.frombuffer(BIN, np.uint8, count=st * (a['count'] - 1) + dt.itemsize * n, offset=off)
    x = np.ascontiguousarray(np.lib.stride_tricks.as_strided(raw, (a['count'], dt.itemsize * n), (st, 1))).view(dt).reshape(a['count'], n)
    if a.get('normalized') and dt != np.float32: x = x.astype(np.float32) / np.iinfo(dt).max
    return x

# ---------------------------------------------------------------- the node tree and where each node sits
N = j['nodes']; par = {}
for i, n in enumerate(N):
    for c in n.get('children', []): par[c] = i
def local(n):
    if 'matrix' in n: return np.array(n['matrix'], float).reshape(4, 4).T
    M = np.eye(4); t = n.get('translation', [0, 0, 0]); r = n.get('rotation', [0, 0, 0, 1]); s = n.get('scale', [1, 1, 1])
    x, y, z, w = r
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M[:3, :3] = R * np.array(s); M[:3, 3] = t; return M
WM = {}
def world(i):
    if i not in WM: WM[i] = (world(par[i]) if i in par else np.eye(4)) @ local(N[i])
    return WM[i]
def ancestors(i):
    while i in par: i = par[i]; yield i
clean = lambda s: re.sub(r'_\d+$', '', s.replace('mixamorig:', ''))

# ---------------------------------------------------------------- one skeleton for every piece
skins = j['skins']; IBM = {}
for s in skins:
    m = read(s['inverseBindMatrices']).astype(float).reshape(-1, 4, 4).transpose(0, 2, 1)
    for k, nd in enumerate(s['joints']): IBM.setdefault(nd, m[k])
anyj = next(iter(IBM)); FIX = world(anyj) @ IBM[anyj]   # (mesh space -> scene: the same through every bone)
IFIX = np.linalg.inv(FIX)
hips = [i for i in IBM if clean(N[i].get('name', '')) == 'Hips'][0]
# every bone under the hips (the ends, like the top of the head, too), parents first
order = []
def walk(i):
    order.append(i)
    for c in N[i].get('children', []):
        if 'mesh' not in N[c] and N[c].get('name', '').startswith('mixamorig'): walk(c)
walk(hips)
bind = {}
for i in order:
    if i in IBM: B = np.linalg.inv(IBM[i])
    else:   # (an end bone no piece is tied to, like the top of the head: where it sits on its parent, in metres)
        Wp = world(par[i]); L = np.linalg.inv(Wp) @ world(i); L[:3, :3] /= np.linalg.norm(L[:3, :3], axis=0)
        L[:3, 3] *= np.linalg.norm(Wp[:3, 0]) / np.linalg.norm(FIX[:3, 0]); B = bind[par[i]] @ L
    B[:3, :3] /= np.linalg.norm(B[:3, :3], axis=0)   # (the bones were made at 1/100 scale: 1:1)
    bind[i] = B
print('bones', len(order), 'tied to pieces', sum(i in IBM for i in order), 'ends', [clean(N[i]['name']) for i in order if i not in IBM])
JI = {nd: k for k, nd in enumerate(order)}

# ---------------------------------------------------------------- the pieces
LEAVE = ('Gun', 'Plane')   # his rifle (with its magazine and stock) and the two patches
KEEP_T = {'boots': 1400, 'helmet': 3200, 'face': 1400, 'eyes': 500, 'mask': 700, 'night_vis_goggles': 1800,
          'gloves': 290, 'pouch.002': 650, 'Magazine': 260}
pieces = []
for i, n in enumerate(N):
    if 'mesh' not in n: continue
    names = [N[a].get('name', '') for a in ancestors(i)]
    if any(nm.startswith(LEAVE) for nm in names): continue
    for pr in j['meshes'][n['mesh']]['primitives']:
        at = pr['attributes']; mat = j['materials'][pr['material']]['name']
        P = read(at['POSITION']).astype(float); Nn = read(at['NORMAL']).astype(float); UV = read(at['TEXCOORD_0']).astype(float)
        I = read(pr['indices']).reshape(-1).astype(np.uint32)
        if 'skin' in n:
            jl_ = skins[n['skin']]['joints']; JO = np.array([JI[jl_[k]] for k in range(len(jl_))])[read(at['JOINTS_0']).astype(int)]
            W = read(at['WEIGHTS_0']).astype(float)
        else:
            M = IFIX @ world(i); P = P @ M[:3, :3].T + M[:3, 3]; Nn = Nn @ np.linalg.inv(M[:3, :3])
            JO = W = None
        Nn /= np.maximum(1e-9, np.linalg.norm(Nn, axis=1, keepdims=True))
        pieces.append(dict(mat=mat, P=P, N=Nn, UV=UV, I=I, J=JO, W=W))
# the pouches and magazines take the skin weights of the vest right under them
vest = [p for p in pieces if p['mat'] == 'uniform']
VP = np.concatenate([p['P'] for p in vest]); VJ = np.concatenate([p['J'] for p in vest]); VW = np.concatenate([p['W'] for p in vest])
for p in pieces:
    if p['J'] is None:
        k = np.argmin(((VP - p['P'].mean(0)) ** 2).sum(1)); n_ = len(p['P'])
        p['J'] = np.tile(VJ[k], (n_, 1)); p['W'] = np.tile(VW[k], (n_, 1))
# thinner
for p in pieces:
    t = KEEP_T.get(p['mat']); n3 = len(p['I'])
    if p['mat'] == 'uniform' and n3 // 3 > 900: t = int(n3 // 3 * 0.6)
    if not t or n3 // 3 <= t: continue
    dst = np.zeros_like(p['I']); k = mo.simplify(dst, p['I'], p['P'].astype(np.float32), target_index_count=t * 3, target_error=0.05)
    used, remap = np.unique(dst[:k], return_inverse=True)
    p['I'] = remap.astype(np.uint32)
    for key in ('P', 'N', 'UV', 'J', 'W'): p[key] = p[key][used]

# ---------------------------------------------------------------- one picture for all of them
A = 2048; PAD = 6
CELL = {'uniform': (0, 0, 1024), 'boots': (1024, 0, 512), 'helmet': (1536, 0, 512), 'mask': (1024, 512, 512),
        'gloves': (1536, 512, 512), 'night_vis_goggles': (0, 1024, 512), 'face': (512, 1024, 512),
        'pouch.002': (1024, 1024, 512), 'Magazine': (1536, 1024, 256), 'eyes': (1792, 1024, 256)}
atlas = Image.new('RGB', (A, A), (40, 44, 36))
for m in j['materials']:
    if m['name'] not in CELL: continue
    x, y, s = CELL[m['name']]
    im = j['images'][j['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]; v = j['bufferViews'][im['bufferView']]
    I_ = Image.open(io.BytesIO(BIN[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB')
    I_ = I_.resize((s - 2 * PAD, s - 2 * PAD), Image.LANCZOS)
    cell = Image.new('RGB', (s, s)); cell.paste(I_.resize((s, s), Image.NEAREST)); cell.paste(I_, (PAD, PAD))   # (edges bleed out)
    atlas.paste(cell, (x, y))
for p in pieces:
    x, y, s = CELL[p['mat']]
    p['UV'] = np.stack([(x + PAD + p['UV'][:, 0] * (s - 2 * PAD)) / A, (y + PAD + p['UV'][:, 1] * (s - 2 * PAD)) / A], 1)
jb = io.BytesIO(); atlas.save(jb, 'JPEG', quality=84); jpg = jb.getvalue()

# ---------------------------------------------------------------- all as one mesh
base = 0; ii = []
for p in pieces: ii.append(p['I'] + base); base += len(p['P'])
pos = np.concatenate([p['P'] for p in pieces]).astype(np.float32); nor = np.concatenate([p['N'] for p in pieces]).astype(np.float32)
uv = np.concatenate([p['UV'] for p in pieces]).astype(np.float32); idx = np.concatenate(ii).astype(np.uint32)
jo = np.concatenate([p['J'] for p in pieces]).astype(np.uint8); we = np.concatenate([p['W'] for p in pieces])
we = (we / np.maximum(1e-6, we.sum(1, keepdims=True))).astype(np.float32)
print('vertices', len(pos), 'triangles', len(idx) // 3, 'height', round(float(pos[:, 1].max()), 3), 'top bone', round(float(max(bind[i][1, 3] for i in order)), 3))

nodes = [{'name': 'Operator', 'children': [1, 2]}, {'name': 'body', 'mesh': 0, 'skin': 0}]
for i in order:
    pi = next((a for a in ancestors(i) if a in JI), None)
    L = bind[i] if pi is None else np.linalg.inv(bind[pi]) @ bind[i]
    nodes.append({'name': clean(N[i]['name']), 'matrix': [float(x) for x in L.T.reshape(-1)]})
for i in order:
    kids = [2 + JI[c] for c in N[i].get('children', []) if c in JI]
    if kids: nodes[2 + JI[i]]['children'] = kids
ibm = np.stack([np.linalg.inv(bind[i]).T.reshape(-1) for i in order]).astype(np.float32)

blob = bytearray(); views = []; accs = []
def add(data, target=None):
    while len(blob) % 4: blob.append(0)
    v = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)}
    if target: v['target'] = target
    blob.extend(data); views.append(v); return len(views) - 1
def acc(arr, ctype, typ, target=None, minmax=False):
    a = {'bufferView': add(arr.tobytes(), target), 'componentType': ctype, 'count': len(arr), 'type': typ}
    if minmax: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
    accs.append(a); return len(accs) - 1
attrs = {'POSITION': acc(pos, 5126, 'VEC3', 34962, True), 'NORMAL': acc(nor, 5126, 'VEC3', 34962), 'TEXCOORD_0': acc(uv, 5126, 'VEC2', 34962),
         'JOINTS_0': acc(jo, 5121, 'VEC4', 34962), 'WEIGHTS_0': acc(we, 5126, 'VEC4', 34962)}
ind = acc(idx.reshape(-1, 1), 5125, 'SCALAR', 34963); ibm_i = acc(ibm, 5126, 'MAT4'); img_v = add(jpg)
g = {'asset': {'version': '2.0', 'generator': 'FortDay tools/operator_model.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes,
     'meshes': [{'name': 'operator', 'primitives': [{'attributes': attrs, 'indices': ind, 'material': 0}]}],
     'skins': [{'joints': [2 + k for k in range(len(order))], 'skeleton': 2, 'inverseBindMatrices': ibm_i}],
     'materials': [{'name': 'operator', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 1}}],
     'textures': [{'source': 0, 'sampler': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'images': [{'bufferView': img_v, 'mimeType': 'image/jpeg'}],
     'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': 0}]}
while len(blob) % 4: blob.append(0)
g['buffers'][0]['byteLength'] = len(blob)
js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
open(out, 'wb').write(glb)
print('wrote', out, len(glb), 'bytes')
