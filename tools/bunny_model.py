#!/usr/bin/env python3
"""Makes assets/big_bun.glb, the Big Bun skin's body, from the uploaded rabbit (a GLB with its own skeleton and texture).

usage: python3 tools/bunny_model.py <rabbit.glb> <out.glb>

The rabbit's skeleton already uses the same bone names as the game's body (pelvis, spine_01, upperarm_l ...), so it is
posed from the normal body every frame like Juice Earth's (src/79f_bunnymodel.js). Its 24 animations are not needed,
so they are dropped and the file is packed again with only the mesh, skeleton, material and texture.
"""
import json, struct, sys

src, out = sys.argv[1], sys.argv[2]
b = open(src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); BIN = b[20 + jl + 8:]
j.pop('animations', None)
# what is still used
acc_used = set()
for m in j['meshes']:
    for p in m['primitives']:
        acc_used.update(p['attributes'].values())
        if 'indices' in p: acc_used.add(p['indices'])
for s in j.get('skins', []):
    if 'inverseBindMatrices' in s: acc_used.add(s['inverseBindMatrices'])
acc_ids = sorted(acc_used); acc_map = {o: n for n, o in enumerate(acc_ids)}
bv_used = sorted({j['accessors'][a]['bufferView'] for a in acc_ids} | {im['bufferView'] for im in j.get('images', []) if 'bufferView' in im})
bv_map = {o: n for n, o in enumerate(bv_used)}
blob = b''; views = []
for o in bv_used:
    v = dict(j['bufferViews'][o]); s0 = v.get('byteOffset', 0); data = BIN[s0:s0 + v['byteLength']]
    while len(blob) % 4: blob += b'\0'
    v['byteOffset'] = len(blob); v['buffer'] = 0; blob += data; views.append(v)
while len(blob) % 4: blob += b'\0'
accs = []
for o in acc_ids: a = dict(j['accessors'][o]); a['bufferView'] = bv_map[a['bufferView']]; accs.append(a)
j['accessors'] = accs; j['bufferViews'] = views; j['buffers'] = [{'byteLength': len(blob)}]
for m in j['meshes']:
    for p in m['primitives']:
        p['attributes'] = {k: acc_map[v] for k, v in p['attributes'].items()}
        if 'indices' in p: p['indices'] = acc_map[p['indices']]
for s in j.get('skins', []):
    if 'inverseBindMatrices' in s: s['inverseBindMatrices'] = acc_map[s['inverseBindMatrices']]
for im in j.get('images', []):
    if 'bufferView' in im: im['bufferView'] = bv_map[im['bufferView']]
js = json.dumps(j, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + blob
open(out, 'wb').write(glb)
print('wrote', out, len(glb), 'bytes')
