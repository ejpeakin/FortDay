#!/usr/bin/env python3
"""Makes Remy's detailed body (assets/remy.glb), the starting skin, from the uploaded Mixamo character FBX
(Remy, from Mixamo: a young man in a dark jacket, jeans and white sneakers; any of his animation FBXs works, the
animation is ignored).

usage: <python with bpy and Pillow> tools/remy_model.py -- <remy.fbx> <out.glb>
(bpy is Blender as a Python module: `pip install bpy Pillow` in a Python 3.11 venv.)

He has a Mixamo skeleton, so he is posed from the normal body every frame like the Night Operator (src/79m_remy.js).
This:
- takes him in his rest pose, leaves out his eyelashes (a few see-through cards too small to see in the game),
- thins him from about 38,000 triangles to about 16,000 (Blender's collapse, which keeps texture and weights),
- turns him to glTF's y-up, 1:1 in metres (1.8 m tall), bone names without "mixamorig:",
- packs his body, top, trousers and shoes colour pictures into one 2048 x 2048 JPEG (normal, gloss and specular maps
  are dropped); his hair is a second piece with its own small picture whose see-through edges are kept (alpha).
"""
import io, json, struct, sys
import numpy as np
import bpy
from mathutils import Matrix
from PIL import Image

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
src, out = args[0], args[1]
HEIGHT = 1.8
KEEP = {'Body': 0.55, 'Tops': 0.5, 'Bottoms': 0.5, 'Shoes': 0.22, 'Eyes': 0.3, 'Hair': 0.6}   # (share of triangles kept)
LEAVE = ('Eyelashes',)
CELL = {'Body': (0, 0, 1024), 'Tops': (1024, 0, 1024), 'Bottoms': (0, 1024, 1024), 'Shoes': (1024, 1024, 512), 'Eyes': (0, 0, 1024)}
PIC = {'Body': 'Remy_Body_Diffuse', 'Eyes': 'Remy_Body_Diffuse', 'Tops': 'Remy_Top_Diffuse', 'Bottoms': 'Remy_Bottom_Diffuse',
       'Shoes': 'Remy_Shoes_Diffuse', 'Hair': 'Remy_Hair_Diffuse'}

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
arm.data.pose_position = 'REST'
for a in list(bpy.data.actions): bpy.data.actions.remove(a)
if arm.animation_data: arm.animation_data_clear()
bpy.context.view_layer.update()

def pic(name):
    im = bpy.data.images[name]
    if im.packed_file: return Image.open(io.BytesIO(im.packed_file.data))
    return Image.open(bpy.path.abspath(im.filepath))

# z-up (Blender) to y-up (glTF)
C = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
bones = list(arm.data.bones)   # (parents come first)
BI = {b.name: i for i, b in enumerate(bones)}
bind = []
for b in bones:
    M = C @ arm.matrix_world @ b.matrix_local
    bind.append(np.array(M, float))
pieces = []
for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    if o.name.startswith(LEAVE): continue
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    k = KEEP.get(o.name, 0.5)
    if k < 1:
        m = o.modifiers.new('thin', 'DECIMATE'); m.ratio = k
        while o.modifiers.find('thin') > 0: bpy.ops.object.modifier_move_up(modifier='thin')
        bpy.ops.object.modifier_apply(modifier='thin')
    o.select_set(False)
    me = o.data; me.calc_loop_triangles()
    W = np.array(C @ o.matrix_world, float); Wn = np.linalg.inv(W[:3, :3]).T
    groups = {g.index: BI.get(g.name) for g in o.vertex_groups}
    uvl = me.uv_layers.active.data
    nl = np.zeros((len(me.loops), 3)); me.loops.foreach_get('normal', nl.reshape(-1)) if hasattr(me.loops[0], 'normal') else None
    try: me.corner_normals.foreach_get('vector', nl.reshape(-1))
    except Exception: pass
    # weights per vertex (4 biggest)
    VJ = np.zeros((len(me.vertices), 4), int); VW = np.zeros((len(me.vertices), 4))
    for v in me.vertices:
        ws = sorted([(g.weight, groups.get(g.group)) for g in v.groups if groups.get(g.group) is not None], key=lambda t: -t[0])[:4]
        for s, (w, j) in enumerate(ws): VJ[v.index, s] = j; VW[v.index, s] = w
    key = {}; P = []; N = []; UV = []; J = []; WW = []; I = []
    for t in me.loop_triangles:
        tri = []
        for li, vi in zip(t.loops, t.vertices):
            u, v = uvl[li].uv; n = nl[li]
            kk = (vi, round(u, 5), round(v, 5), round(n[0], 3), round(n[1], 3), round(n[2], 3))
            if kk not in key:
                key[kk] = len(P); P.append(me.vertices[vi].co[:]); N.append(n); UV.append((u, 1 - v)); J.append(VJ[vi]); WW.append(VW[vi])
            tri.append(key[kk])
        I.extend(tri)
    P = np.array(P) @ W[:3, :3].T + W[:3, 3]; N = np.array(N) @ Wn.T; N /= np.maximum(1e-9, np.linalg.norm(N, axis=1, keepdims=True))
    pieces.append(dict(name=o.name, P=P, N=N, UV=np.array(UV), J=np.array(J), W=np.array(WW), I=np.array(I, np.uint32)))
    print(o.name, 'triangles', len(I) // 3, 'uv range', np.array(UV).min(0).round(2), np.array(UV).max(0).round(2))

# 1:1 in metres, standing on the ground
lo = min(p['P'][:, 1].min() for p in pieces); hi = max(p['P'][:, 1].max() for p in pieces); K = HEIGHT / (hi - lo)
for p in pieces: p['P'] = (p['P'] - [0, lo, 0]) * K
for B in bind:
    B[:3, 3] = (B[:3, 3] - [0, lo, 0]) * K; B[:3, :3] /= np.linalg.norm(B[:3, :3], axis=0)

# the pictures
A = 2048; PAD = 6
atlas = Image.new('RGB', (A, A), (40, 40, 44)); done = set()
for p in pieces:
    if p['name'] == 'Hair' or PIC[p['name']] in done: continue
    x, y, s = CELL[p['name']]; done.add(PIC[p['name']])
    I_ = pic(PIC[p['name']]).convert('RGB').resize((s - 2 * PAD, s - 2 * PAD), Image.LANCZOS)
    cell = Image.new('RGB', (s, s)); cell.paste(I_.resize((s, s), Image.NEAREST)); cell.paste(I_, (PAD, PAD)); atlas.paste(cell, (x, y))
for p in pieces:
    if p['name'] == 'Hair': continue
    x, y, s = CELL[p['name']]; uv = np.clip(p['UV'], 0, 1)
    p['UV'] = np.stack([(x + PAD + uv[:, 0] * (s - 2 * PAD)) / A, (y + PAD + uv[:, 1] * (s - 2 * PAD)) / A], 1)
jb = io.BytesIO(); atlas.save(jb, 'JPEG', quality=84); jpg = jb.getvalue()
hair = pic(PIC['Hair']).convert('RGB').resize((512, 512), Image.LANCZOS)
alpha = pic('Remy_Hair_Opacity').convert('L').resize((512, 512), Image.LANCZOS)
hair.putalpha(alpha); hb = io.BytesIO(); hair.save(hb, 'PNG', optimize=True); png = hb.getvalue()

def merged(ps):
    base = 0; ii = []
    for p in ps: ii.append(p['I'] + base); base += len(p['P'])
    we = np.concatenate([p['W'] for p in ps]); we = (we / np.maximum(1e-6, we.sum(1, keepdims=True))).astype(np.float32)
    return (np.concatenate([p['P'] for p in ps]).astype(np.float32), np.concatenate([p['N'] for p in ps]).astype(np.float32),
            np.concatenate([p['UV'] for p in ps]).astype(np.float32), np.concatenate([p['J'] for p in ps]).astype(np.uint8), we,
            np.concatenate(ii).astype(np.uint32))
body = merged([p for p in pieces if p['name'] != 'Hair']); hairp = merged([p for p in pieces if p['name'] == 'Hair'])
print('triangles', (len(body[5]) + len(hairp[5])) // 3, 'height', round(float(body[0][:, 1].max()), 3))

nodes = [{'name': 'Remy', 'children': [1, 2]}, {'name': 'body', 'mesh': 0, 'skin': 0}]
for i, b in enumerate(bones):
    L = bind[i] if b.parent is None else np.linalg.inv(bind[BI[b.parent.name]]) @ bind[i]
    nodes.append({'name': b.name.replace('mixamorig:', ''), 'matrix': [float(x) for x in L.T.reshape(-1)]})
for i, b in enumerate(bones):
    kids = [2 + BI[c.name] for c in b.children]
    if kids: nodes[2 + i]['children'] = kids
ibm = np.stack([np.linalg.inv(B).T.reshape(-1) for B in bind]).astype(np.float32)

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
def prim(m, mat):
    pos, nor, uv, jo, we, idx = m
    at = {'POSITION': acc(pos, 5126, 'VEC3', 34962, True), 'NORMAL': acc(nor, 5126, 'VEC3', 34962), 'TEXCOORD_0': acc(uv, 5126, 'VEC2', 34962),
          'JOINTS_0': acc(jo, 5121, 'VEC4', 34962), 'WEIGHTS_0': acc(we, 5126, 'VEC4', 34962)}
    return {'attributes': at, 'indices': acc(idx.reshape(-1, 1), 5125, 'SCALAR', 34963), 'material': mat}
prims = [prim(body, 0), prim(hairp, 1)]
ibm_i = acc(ibm, 5126, 'MAT4'); jv = add(jpg); pv = add(png)
g = {'asset': {'version': '2.0', 'generator': 'FortDay tools/remy_model.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes,
     'meshes': [{'name': 'remy', 'primitives': prims}],
     'skins': [{'joints': [2 + k for k in range(len(bones))], 'skeleton': 2, 'inverseBindMatrices': ibm_i}],
     'materials': [{'name': 'remy', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 1}},
                   {'name': 'remyHair', 'alphaMode': 'MASK', 'alphaCutoff': 0.5, 'doubleSided': True,
                    'pbrMetallicRoughness': {'baseColorTexture': {'index': 1}, 'metallicFactor': 0, 'roughnessFactor': 1}}],
     'textures': [{'source': 0, 'sampler': 0}, {'source': 1, 'sampler': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}],
     'images': [{'bufferView': jv, 'mimeType': 'image/jpeg'}, {'bufferView': pv, 'mimeType': 'image/png'}],
     'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': 0}]}
while len(blob) % 4: blob.append(0)
g['buffers'][0]['byteLength'] = len(blob)
js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
open(out, 'wb').write(glb)
print('wrote', out, len(glb), 'bytes')
