#!/usr/bin/env python3
"""Makes the Christmas skins' detailed bodies from the uploaded rigged models (CC0, grab3d.com):
assets/elf.glb (Santa's Slave, from christmas-elf-rigged.glb) and assets/santa.glb (Santa, from santa-claus-workshop-rigged.glb).

usage: PYTHONPATH=<folder with numpy, meshoptimizer, PIL> python3 tools/elf_model.py <rigged.glb> <out.glb>

Each model has its own skeleton (Hips, Spine02, Spine01, Spine, neck, Head, arms, legs), so it is posed
from the normal body every frame like Juice Earth's (src/79g_elfmodel.js). This keeps the skeleton and the skin
weights, thins the mesh from 300,000 triangles to about 30,000 (the triangles left use the original corners, so
their texture and weights stay exact), keeps only the colour texture at 1024 x 1024, and drops the two animations.
"""
import io, json, struct, sys
import numpy as np
import meshoptimizer as mo
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
TRIS = 30000
b = open(src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); BIN = b[20 + jl + 8:]
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def read(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); n = N[a['type']]
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0); stride = v.get('byteStride', dt.itemsize * n)
    raw = np.frombuffer(BIN, dtype=np.uint8, count=stride * (a['count'] - 1) + dt.itemsize * n, offset=off)
    rows = np.lib.stride_tricks.as_strided(raw, shape=(a['count'], dt.itemsize * n), strides=(stride, 1))
    return np.ascontiguousarray(rows).view(dt).reshape(a['count'], n)

prim = j['meshes'][0]['primitives'][0]; at = prim['attributes']
pos, nor, uv, jo, we = (read(at[k]) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'))
idx = read(prim['indices']).reshape(-1).astype(np.uint32)
dst = np.zeros_like(idx)
n = mo.simplify(dst, idx, pos.astype(np.float32), target_index_count=TRIS * 3, target_error=0.02)
idx = dst[:n]
used, remap = np.unique(idx, return_inverse=True)
idx = remap.astype(np.uint32)
pos, nor, uv, jo, we = pos[used], nor[used], uv[used], jo[used], we[used]
we = (we / np.maximum(1e-6, we.sum(1, keepdims=True))).astype(np.float32)
print('vertices', len(pos), 'triangles', len(idx) // 3)
ibm = read(j['skins'][0]['inverseBindMatrices']).astype(np.float64).reshape(-1, 4, 4)
# its bones were made at 1/100 scale (centimetres in a metre model): take that scale out of each bone so they are 1:1
for i in range(len(ibm)):
    M = np.linalg.inv(ibm[i].T); R3 = M[:3, :3]; M[:3, :3] = R3 / np.linalg.norm(R3, axis=0); ibm[i] = np.linalg.inv(M).T
ibm = ibm.reshape(-1, 16).astype(np.float32)

# the colour texture, smaller
tex = j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']; im = j['images'][j['textures'][tex]['source']]
v = j['bufferViews'][im['bufferView']]; img = Image.open(io.BytesIO(BIN[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB')
img = img.resize((1024, 1024), Image.LANCZOS); jb = io.BytesIO(); img.save(jb, 'JPEG', quality=86); jpg = jb.getvalue()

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
attrs = {'POSITION': acc(pos.astype(np.float32), 5126, 'VEC3', 34962, True), 'NORMAL': acc(nor.astype(np.float32), 5126, 'VEC3', 34962),
         'TEXCOORD_0': acc(uv.astype(np.float32), 5126, 'VEC2', 34962), 'JOINTS_0': acc(jo.astype(np.uint8), 5121, 'VEC4', 34962),
         'WEIGHTS_0': acc(we, 5126, 'VEC4', 34962)}
ind = acc(idx.reshape(-1, 1), 5125, 'SCALAR', 34963)
ibm_i = acc(ibm, 5126, 'MAT4')
img_v = add(jpg)
g = {'asset': {'version': '2.0', 'generator': 'FortDay tools/elf_model.py'}, 'scene': 0, 'scenes': j['scenes'], 'nodes': j['nodes'],
     'meshes': [{'name': 'elf', 'primitives': [{'attributes': attrs, 'indices': ind, 'material': 0}]}],
     'skins': [dict(j['skins'][0], inverseBindMatrices=ibm_i)],
     'materials': [{'name': 'elf', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 1}}],
     'textures': [{'source': 0, 'sampler': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'images': [{'bufferView': img_v, 'mimeType': 'image/jpeg'}],
     'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
for nd in g['nodes']: nd.pop('extras', None)
while len(blob) % 4: blob.append(0)
g['buffers'][0]['byteLength'] = len(blob)
js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
open(out, 'wb').write(glb)
print('wrote', out, len(glb), 'bytes')
