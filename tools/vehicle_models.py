#!/usr/bin/env python3
"""Makes the Christmas cars from the uploaded models (both CC BY 4.0, credited at the bottom of Settings):

  plow    El Grinch's Snowplow: "1992 Kumatsu Pickup with snowplow" by Andrew Duong   -> assets/plow.glb
  sleigh  Christmas Sleigh: "Christmas Sleigh" by local.yany                         -> assets/sleigh.glb

usage: PYTHONPATH=<folder with numpy and meshoptimizer> python3 tools/vehicle_models.py plow|sleigh <uploaded.glb> <out.glb>

Both are turned to face +z (the way cars drive), sized in car units (a car is 2.1 wide and 4.5 long; the game draws
every car 1.2 times bigger), stood on y = 0 and centred. The pickup's four wheels are split off (each centred on its
axle, named wheel_fl, wheel_fr, wheel_rl, wheel_rr) so they can spin and steer; its normal and roughness maps are
dropped and its paint texture is made smaller. The sleigh keeps its three textures (marble sides, wood, red seats),
smaller (all drawn from both sides, as made), and its ornate metal scrollwork is thinned from 218,000 triangles to about 10,000.
"""
import io, json, struct, sys
import numpy as np
import meshoptimizer as mo
from PIL import Image

kind, src, out = sys.argv[1], sys.argv[2], sys.argv[3]
b = open(src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); BIN = b[20 + jl + 8:]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def read(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0); stride = v.get('byteStride', dt.itemsize * n)
    raw = np.frombuffer(BIN, dtype=np.uint8, count=stride * (a['count'] - 1) + dt.itemsize * n, offset=off)
    rows = np.lib.stride_tricks.as_strided(raw, shape=(a['count'], dt.itemsize * n), strides=(stride, 1))
    return np.ascontiguousarray(rows).view(dt).reshape(a['count'], n)

def image(ti, size, q):
    im = j['images'][j['textures'][ti]['source']]; v = j['bufferViews'][im['bufferView']]
    img = Image.open(io.BytesIO(BIN[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB').resize((size, size), Image.LANCZOS)
    o = io.BytesIO(); img.save(o, 'JPEG', quality=q, optimize=True); return o.getvalue()

WM = {}
def walk(i, M):
    n = j['nodes'][i]; L = np.array(n['matrix'], dtype=np.float64).reshape(4, 4).T if 'matrix' in n else np.eye(4)
    if 'matrix' not in n:
        T = np.eye(4); T[:3, 3] = n.get('translation', [0, 0, 0]); x, y, z, w = n.get('rotation', [0, 0, 0, 1])
        R = np.eye(4); R[:3, :3] = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
        S = np.diag(list(n.get('scale', [1, 1, 1])) + [1]); L = T @ R @ S
    M = M @ L; WM[i] = M
    for c in n.get('children', []): walk(c, M)
for r in j['scenes'][0]['nodes']: walk(r, np.eye(4))
prims = []   # (P, N, UV, I, material index)
for i, n in enumerate(j['nodes']):
    if 'mesh' not in n: continue
    for pr in j['meshes'][n['mesh']]['primitives']:
        at = pr['attributes']; M = WM[i]
        P = read(at['POSITION']).astype(np.float64); P = (M @ np.c_[P, np.ones(len(P))].T).T[:, :3]
        N = read(at['NORMAL']).astype(np.float64) @ np.linalg.inv(M[:3, :3]); N /= np.maximum(1e-9, np.linalg.norm(N, axis=1, keepdims=True))
        prims.append([P, N, read(at['TEXCOORD_0']).astype(np.float32), read(pr['indices']).reshape(-1).astype(np.uint32), pr.get('material', 0)])

FLIP = kind == 'plow'          # the pickup was made facing -z
allP = np.concatenate([p[0] for p in prims])
if FLIP:
    for p in prims: p[0][:, [0, 2]] *= -1; p[1][:, [0, 2]] *= -1
    allP = np.concatenate([p[0] for p in prims])
lo, hi = allP.min(0), allP.max(0)
s = 2.1 / (hi[0] - lo[0]) if kind == 'plow' else 4.6 / (hi[2] - lo[2])
off = np.array([-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2])
for p in prims: p[0] = (p[0] + off) * s
print(kind, 'size (car units)', np.round((hi - lo) * s, 3))

def thin(P, N, UV, I, keep, err):
    if keep >= 1: return P, N, UV, I
    dst = np.zeros_like(I); n = mo.simplify(dst, I, P.astype(np.float32), target_index_count=max(3, int(len(I) * keep) // 3 * 3), target_error=err)
    I = dst[:n]; used, remap = np.unique(I, return_inverse=True)
    return P[used], N[used], UV[used], remap.reshape(-1).astype(np.uint32)

def weld(P, N, UV, I):
    k = np.c_[np.round(P / 1e-5), np.round(N * 100), np.round(UV * 4096)].astype(np.int64)
    _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
    return P[first], N[first], UV[first], inv[I].astype(np.uint32)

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
def prim(P, N, UV, I, mat):
    big = len(P) > 65535
    return {'attributes': {'POSITION': acc(P.astype(np.float32), 5126, 'VEC3', 34962, True), 'NORMAL': acc(N.astype(np.float32), 5126, 'VEC3', 34962),
                           'TEXCOORD_0': acc(UV.astype(np.float32), 5126, 'VEC2', 34962)},
            'indices': acc(I.astype(np.uint32 if big else np.uint16).reshape(-1, 1), 5125 if big else 5123, 'SCALAR', 34963), 'material': mat}

nodes, meshes, mats, images, textures = [], [], [], [], []
def tex_img(jpg):
    images.append({'bufferView': add(jpg), 'mimeType': 'image/jpeg'}); textures.append({'source': len(images) - 1, 'sampler': 0}); return len(textures) - 1

if kind == 'plow':
    P, N, UV, I, _ = prims[0]
    P, N, UV, I = weld(P, N, UV, I)
    # the four wheels: the pieces that sit low at each corner
    key = np.round(P / 1e-3).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    par = np.arange(inv.max() + 1)
    def f(a):
        r = a
        while par[r] != r: r = par[r]
        while par[a] != r: par[a], a = r, par[a]
        return r
    for t in inv[I.reshape(-1, 3)]:
        a = f(t[0]); par[f(t[1])] = a; par[f(t[2])] = a
    root = np.array([f(k) for k in inv])
    wheels = []
    for r in np.unique(root):
        Q = P[root == r]; mn, mx = Q.min(0), Q.max(0); size = mx - mn
        if mn[1] < 0.05 and 0.5 < size[1] < 0.8 and 0.5 < size[2] < 0.8 and size[0] < 0.35 and (root == r).sum() > 300: wheels.append(r)
    assert len(wheels) == 4, len(wheels)
    T = I.reshape(-1, 3); tw = root[T[:, 0]]
    mats.append({'name': 'paint', 'pbrMetallicRoughness': {'baseColorTexture': {'index': tex_img(image(0, 1024, 82))}, 'metallicFactor': 0, 'roughnessFactor': 1}})
    body = T[~np.isin(tw, wheels)].reshape(-1)
    Pb, Nb, UVb, Ib = thin(P, N, UV, body, 0.7, 0.002)
    meshes.append({'name': 'body', 'primitives': [prim(Pb, Nb, UVb, Ib, 0)]}); nodes.append({'name': 'body', 'mesh': 0})
    for r in wheels:
        tri = T[tw == r].reshape(-1); used, remap = np.unique(tri, return_inverse=True)
        Q = P[used]; c = (Q.min(0) + Q.max(0)) / 2
        name = 'wheel_' + ('f' if c[2] > 0 else 'r') + ('l' if c[0] > 0 else 'r')
        meshes.append({'name': name, 'primitives': [prim(Q - c, N[used], UV[used], remap.reshape(-1).astype(np.uint32), 0)]})
        nodes.append({'name': name, 'mesh': len(meshes) - 1, 'translation': [float(x) for x in c]})
        print(name, 'at', np.round(c, 3))
else:
    # the sleigh: one mesh per material; the metal scrollwork has no texture, only a colour
    texmap = {}
    for mi, m in enumerate(j['materials']):
        pbr = m.get('pbrMetallicRoughness', {}); t = pbr.get('baseColorTexture')
        if t:
            ti = t['index']
            if ti not in texmap: texmap[ti] = tex_img(image(ti, 512, 80))
            mats.append({'name': m['name'], 'pbrMetallicRoughness': {'baseColorTexture': {'index': texmap[ti]}, 'metallicFactor': 0, 'roughnessFactor': 1}, 'doubleSided': True})
        else:
            mats.append({'name': m['name'], 'pbrMetallicRoughness': {'baseColorFactor': pbr.get('baseColorFactor', [1, 1, 1, 1]), 'metallicFactor': 0, 'roughnessFactor': 1}, 'doubleSided': True})
    group = {}
    for P, N, UV, I, mi in prims: group.setdefault(mi, []).append((P, N, UV, I))
    for mi, lst in sorted(group.items()):
        ps = []
        for P, N, UV, I in lst:
            P, N, UV, I = weld(P, N, UV, I)
            keep = 0.045 if len(I) > 150000 else 0.5 if len(I) > 6000 else 1
            P, N, UV, I = thin(P, N, UV, I, keep, 0.02 if keep < 0.1 else 0.004)
            ps.append(prim(P, N, UV, I, mi)); print(' ', j['materials'][mi]['name'], len(I) // 3, 'triangles')
        meshes.append({'name': j['materials'][mi]['name'], 'primitives': ps}); nodes.append({'name': j['materials'][mi]['name'], 'mesh': len(meshes) - 1})

g = {'asset': {'version': '2.0', 'generator': 'FortDay tools/vehicle_models.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes,
     'meshes': meshes, 'materials': mats, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': 0}]}
if textures: g.update(textures=textures, images=images, samplers=[{'magFilter': 9729, 'minFilter': 9987}])
while len(blob) % 4: blob.append(0)
g['buffers'][0]['byteLength'] = len(blob)
js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
open(out, 'wb').write(glb)
print('wrote', out, len(glb), 'bytes')
