#!/usr/bin/env python3
"""Turn the uploaded knight character (a rigged FBX 6.1 file with its textures inside) into assets/warden.glb for the Warden.

- reads the binary FBX directly (FBX 6 files are too old for three.js's loader), the same way as tools/maria_model.py
- joins its three parts (Body, Lower_Armor, Head_Hands) into one mesh, with UVs and skin weights (4 bones a vertex)
  on its own Mixamo skeleton, in metres
- repaints the texture: red becomes black, silver and grey become white, brown becomes black leather,
  and yellow becomes neon yellow; skin is left alone
- the texture is stored inside the GLB as a 1024 JPEG

usage: python3 tools/warden_model.py <input.fbx> <output.glb> [--png preview.png]
"""
import io, json, struct, sys, zlib
import numpy as np
from PIL import Image

args = [a for a in sys.argv[1:] if not a.startswith('--')]
src, dst = args[:2]
PREVIEW = sys.argv[sys.argv.index('--png') + 1] if '--png' in sys.argv else None

# ---------------------------------------------------------------- FBX (binary, version below 7.5) -> [name, props, children]
AT = {'f': ('<f4', 4), 'd': ('<f8', 8), 'l': ('<i8', 8), 'i': ('<i4', 4), 'b': ('u1', 1)}
def fbx_read(path):
    b = open(path, 'rb').read(); ver = struct.unpack('<I', b[23:27])[0]; assert ver < 7500, ver
    def node(o):
        end, n, plen, nl = struct.unpack('<IIIB', b[o:o + 13]); o += 13
        if end == 0: return None, o
        name = b[o:o + nl].decode('latin1'); o += nl; props = []
        for _ in range(n):
            t = chr(b[o]); o += 1
            if t == 'Y': props.append(struct.unpack('<h', b[o:o + 2])[0]); o += 2
            elif t == 'C': props.append(bool(b[o])); o += 1
            elif t == 'I': props.append(struct.unpack('<i', b[o:o + 4])[0]); o += 4
            elif t == 'F': props.append(struct.unpack('<f', b[o:o + 4])[0]); o += 4
            elif t == 'D': props.append(struct.unpack('<d', b[o:o + 8])[0]); o += 8
            elif t == 'L': props.append(struct.unpack('<q', b[o:o + 8])[0]); o += 8
            elif t in 'SR': ln = struct.unpack('<I', b[o:o + 4])[0]; o += 4; v = b[o:o + ln]; o += ln; props.append(v.decode('latin1') if t == 'S' else v)
            elif t in AT:
                ln, enc, cl = struct.unpack('<III', b[o:o + 12]); o += 12; raw = b[o:o + cl]; o += cl
                if enc: raw = zlib.decompress(raw)
                props.append(np.frombuffer(raw, AT[t][0], ln).copy())
            else: raise ValueError('prop type ' + t)
        kids = []
        while o < end:
            k, o = node(o)
            if k is None: break
            kids.append(k)
        return [name, props, kids], end
    o, top = 27, []
    while o < len(b) - 13:
        k, o = node(o)
        if k is None: break
        top.append(k)
    return top

def arr(p): return p[0] if len(p) == 1 and hasattr(p[0], 'shape') else np.array(p)
def kids(n): return {c[0]: c[1] for c in n[2]}
def short(s): return s.split('\x00')[0]

top = {t[0]: t for t in fbx_read(src)}
objs = top['Objects'][2]
links = [c[1] for c in top['Connections'][2]]
parent = {}
for l in links:
    if l[0] == 'OO': parent.setdefault(short(l[1]), []).append(short(l[2]))

# ---------------------------------------------------------------- the three parts, joined into one mesh
bones = [k for k in objs if k[0] == 'Model' and k[1][1] == 'LimbNode']
bnames = [short(b[1][0]) for b in bones]; bidx = {n: i for i, n in enumerate(bnames)}
bpar = [next((bidx[p] for p in parent.get(n, []) if p in bidx), -1) for n in bnames]
G = [None] * len(bones)
Ps, UVs, NNs, IDXs, JNTs, WGTs = [], [], [], [], [], []
for mesh in [k for k in objs if k[0] == 'Model' and k[1][1] == 'Mesh']:
    mname = short(mesh[1][0]); M = kids(mesh)
    CP = arr(M['Vertices']).reshape(-1, 3) * 0.01                       # centimetres -> metres
    pvi = arr(M['PolygonVertexIndex']).astype(np.int64)
    cpi = np.where(pvi < 0, -pvi - 1, pvi)
    ends = np.where(pvi < 0)[0]; starts = np.concatenate([[0], ends[:-1] + 1]); tri = []   # four-sided and bigger faces: split into a fan of triangles
    for s0, e0 in zip(starts, ends):
        for k in range(s0 + 1, e0): tri += [s0, k, k + 1]
    tri = np.array(tri, np.int64)
    lay = {c[0]: c for c in mesh[2] if c[0].startswith('LayerElement')}
    U = kids(lay['LayerElementUV']); N = kids(lay['LayerElementNormal'])
    assert short(U['MappingInformationType'][0]) == 'ByPolygonVertex' and short(N['MappingInformationType'][0]) == 'ByPolygonVertex'
    uvs = arr(U['UV']).reshape(-1, 2); uvi = arr(U['UVIndex']).astype(np.int64) if 'UVIndex' in U else np.arange(len(pvi))
    nrm = arr(N['Normals']).reshape(-1, 3)
    key = cpi * (len(uvs) + 1) + uvi
    uk, first, inv = np.unique(key, return_index=True, return_inverse=True)
    P = CP[cpi[first]].astype(np.float32)
    UV = uvs[uvi[first]].astype(np.float32); UV[:, 1] = 1 - UV[:, 1]
    NN = np.zeros((len(uk), 3)); np.add.at(NN, inv, nrm); NN /= np.maximum(np.linalg.norm(NN, axis=1, keepdims=True), 1e-9)
    skin = next(short(k[1][0]) for k in objs if k[0] == 'Deformer' and k[1][1] == 'Skin' and mname in parent.get(short(k[1][0]), []))
    W = np.zeros((len(CP), len(bones)), np.float32)
    for k in objs:
        if k[0] != 'Deformer' or k[1][1] != 'Cluster': continue
        cn = short(k[1][0])
        if skin not in parent.get(cn, []): continue
        b = next(l[1] for l in links if l[0] == 'OO' and short(l[2]) == cn and short(l[1]) in bidx)
        bi = bidx[short(b)]; C = kids(k)
        if G[bi] is None: L = arr(C['TransformLink']).reshape(4, 4).T.copy(); L[:3, 3] *= 0.01; G[bi] = L
        if 'Indexes' in C and len(arr(C['Indexes'])):
            W[arr(C['Indexes']).astype(np.int64), bi] += arr(C['Weights']).astype(np.float32)
    top4 = np.argsort(-W, axis=1)[:, :4]; w4 = np.take_along_axis(W, top4, 1)
    w4 /= np.maximum(w4.sum(1, keepdims=True), 1e-9)
    Wq = np.round(w4 * 255).astype(np.int32); Wq[np.arange(len(Wq)), Wq.argmax(1)] += 255 - Wq.sum(1)
    IDXs.append(inv[tri].astype(np.uint32) + sum(len(p) for p in Ps))
    Ps.append(P); UVs.append(UV); NNs.append(NN); JNTs.append(top4[cpi[first]].astype(np.uint8)); WGTs.append(Wq[cpi[first]].astype(np.uint8))
    print(mname, 'vertices', len(P), 'triangles', len(tri) // 3)
P, UV, NN, IDX, JNT, WGT = (np.concatenate(x) for x in (Ps, UVs, NNs, IDXs, JNTs, WGTs))
print('total vertices', len(P), 'triangles', len(IDX) // 3, 'height', P[:, 1].max())
for i in range(len(G)):   # a bone no part is skinned to: place it from its parent's bind pose and its own rest offset
    if G[i] is None:
        G[i] = G[bpar[i]].copy() if bpar[i] >= 0 and G[bpar[i]] is not None else np.eye(4)
assert all(g is not None for g in G)
IBM = np.stack([np.linalg.inv(g) for g in G]).astype(np.float32)
local = [G[i] if bpar[i] < 0 else np.linalg.inv(G[bpar[i]]) @ G[i] for i in range(len(bones))]

# ---------------------------------------------------------------- the texture, recoloured
tex_name = next(short(l[1]) for l in links if l[0] == 'OP' and l[3] == 'DiffuseColor')
vid = next(short(l[1]) for l in links if l[0] == 'OO' and short(l[2]) == tex_name)
vnode = next(k for k in objs if k[0] == 'Video' and short(k[1][0]) == vid)
img = Image.open(io.BytesIO(kids(vnode)['Content'][0])).convert('RGB').resize((1024, 1024), Image.LANCZOS)
A = np.asarray(img).astype(np.float32) / 255
mx, mn = A.max(2), A.min(2); d = mx - mn; sat = d / np.maximum(mx, 1e-6)
r, g, b_ = A[..., 0], A[..., 1], A[..., 2]
hue = np.where(mx == r, ((g - b_) / np.maximum(d, 1e-6)) % 6, np.where(mx == g, (b_ - r) / np.maximum(d, 1e-6) + 2, (r - g) / np.maximum(d, 1e-6) + 4)) * 60
def ramp(x, a, b): return np.clip((x - a) / (b - a), 0, 1)
lum = 0.3 * r + 0.59 * g + 0.11 * b_
hred = np.maximum(1 - ramp(hue, 8, 16), ramp(hue, 335, 345))           # hue near 0
# red (the tabard and cloak): strongly coloured red; lips and skin blush are paler and stay
red = hred * ramp(sat, 0.5, 0.62)
# yellow (the trim and the lions): hue 40..72
yel = ramp(hue, 38, 45) * (1 - ramp(hue, 70, 78)) * ramp(sat, 0.35, 0.5) * ramp(mx, 0.3, 0.45)
# brown (leather, wood, hair): orange-red hues, coloured, and darker than skin
brn = ramp(hue, 8, 14) * (1 - ramp(hue, 40, 48)) * ramp(sat, 0.28, 0.4) * (1 - ramp(mx, 0.58, 0.7))
brn = np.maximum(brn, hred * (1 - ramp(sat, 0.5, 0.62)) * ramp(sat, 0.3, 0.42) * (1 - ramp(mx, 0.5, 0.62)))   # dark red-brown shading
# grey and silver (armour plates, scale mail): barely coloured
gry = (1 - ramp(sat, 0.12, 0.2)) * ramp(mx, 0.18, 0.3)
tot = np.maximum(red + yel + brn + gry, 1)
red, yel, brn, gry = red / tot, yel / tot, brn / tot, gry / tot
BLACK = (0.035 + 0.11 * ramp(lum, 0.1, 0.7))[..., None] * np.array([1.0, 1.0, 1.06])            # black cloth, its folds still show
LEATHER = (0.05 + 0.12 * ramp(lum, 0.05, 0.6))[..., None] * np.array([1.0, 0.93, 0.88])        # black leather, a touch warm
WHITE = (0.7 + 0.32 * ramp(lum, 0.25, 0.95))[..., None] * np.array([0.98, 0.99, 1.0])          # white plates, shading kept
NEON = np.array([0.93, 1.0, 0.12]) * (0.85 + 0.15 * ramp(lum, 0.3, 0.8))[..., None]               # neon yellow
keep = 1 - (red + yel + brn + gry)
OUT = A * keep[..., None] + BLACK * red[..., None] + NEON * yel[..., None] + LEATHER * brn[..., None] + WHITE * gry[..., None]
img = Image.fromarray(np.round(np.clip(OUT, 0, 1) * 255).astype(np.uint8))
if PREVIEW: img.save(PREVIEW)
jb = io.BytesIO(); img.save(jb, 'JPEG', quality=86); JPG = jb.getvalue()

# ---------------------------------------------------------------- GLB
out = bytearray(); views = []; accs = []
def put(data, target=None):
    while len(out) % 4: out.append(0)
    off = len(out); out.extend(data)
    v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
    if target: v['target'] = target
    views.append(v); return len(views) - 1
def acc(a, ctype, typ, normalized=False, minmax=False, target=None):
    a = np.ascontiguousarray(a); x = {'bufferView': put(a.tobytes(), target), 'componentType': ctype, 'count': int(a.shape[0]), 'type': typ}
    if normalized: x['normalized'] = True
    if minmax: x['min'] = a.min(0).tolist(); x['max'] = a.max(0).tolist()
    accs.append(x); return len(accs) - 1
small = len(P) < 65536
prim = {'attributes': {'POSITION': acc(P, 5126, 'VEC3', minmax=True, target=34962), 'NORMAL': acc(NN.astype(np.float32), 5126, 'VEC3', target=34962),
                       'TEXCOORD_0': acc(UV, 5126, 'VEC2', target=34962),
                       'JOINTS_0': acc(JNT, 5121, 'VEC4', target=34962), 'WEIGHTS_0': acc(WGT, 5121, 'VEC4', normalized=True, target=34962)},
        'indices': acc(IDX.astype(np.uint16 if small else np.uint32), 5123 if small else 5125, 'SCALAR', target=34963), 'material': 0}
nodes = []
for i, n in enumerate(bnames):
    nd = {'name': n, 'matrix': [float(v) for v in local[i].T.reshape(-1)]}
    ch = [j for j in range(len(bones)) if bpar[j] == i]
    if ch: nd['children'] = ch
    nodes.append(nd)
nodes.append({'name': 'Warden', 'mesh': 0, 'skin': 0})
roots = [i for i in range(len(bones)) if bpar[i] < 0]
J = {'asset': {'version': '2.0', 'generator': 'FortDay tools/warden_model.py'},
     'scene': 0, 'scenes': [{'nodes': roots + [len(nodes) - 1]}], 'nodes': nodes,
     'meshes': [{'name': 'Warden', 'primitives': [prim]}],
     'skins': [{'joints': list(range(len(bones))), 'inverseBindMatrices': acc(IBM.transpose(0, 2, 1).reshape(-1, 16), 5126, 'MAT4'), 'skeleton': roots[0]}],
     'materials': [{'name': 'Warden', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.0, 'roughnessFactor': 0.9}}],
     'textures': [{'source': 0, 'sampler': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
     'images': [{'mimeType': 'image/jpeg', 'bufferView': put(JPG)}]}
J['accessors'] = accs; J['bufferViews'] = views
while len(out) % 4: out.append(0)
J['buffers'] = [{'byteLength': len(out)}]
js = json.dumps(J, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(out)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(out), b'BIN\x00') + bytes(out)
open(dst, 'wb').write(glb)
print('wrote', dst, len(glb), 'bytes; bones', len(bones), '; texture', len(JPG), 'bytes')
