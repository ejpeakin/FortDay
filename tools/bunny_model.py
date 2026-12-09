#!/usr/bin/env python3
"""Makes assets/big_bun.glb, BIG CHUNGUS's body, from the uploaded rabbit (a GLB with its own skeleton and texture).

usage: python3 tools/bunny_model.py <rabbit.glb> <out.glb>   (the rabbit with all 250 animations: exported-model_20.glb)

The rabbit's skeleton already uses the same bone names as the game's body (pelvis, spine_01, upperarm_l ...), so it is
moved by his own animations (src/79f_bunnymodel.js): the clips in KEEP are every clip the game plays plus his own extras (big
walk, crouch, idles, sitting, sleeping). Only their bone turns and the pelvis's moves are kept (the other bones' moves
are the same as the rest pose).
The file is packed again with only what is used.
"""
import json, struct, sys

src, out = sys.argv[1], sys.argv[2]
KEEP = {  # every clip the game plays (CharModel.animate) ...
        'Chop_Tree', 'ClimbUp_1m_RM', 'Consume', 'Crawl', 'Dance_Body_Roll', 'Dance_Charleston', 'Dance_Simple', 'Death_A', 'Flying_Forward', 'Glide',
        'Greeting', 'Idle_A', 'Jog', 'Jump_air', 'Jumping_Jacks', 'Pistol_Idle', 'Pistol_Reload', 'Pistol_Shoot', 'Sprint', 'Swim_Fwd', 'Swim_Idle', 'Victory', 'Walk',
        # ... and his own extras
        'Walk_Large', 'Crouch_Idle', 'Crouch_Walk', 'Idle_FoldArms', 'Idle_ShakeOff', 'Idle_TalkingPhone', 'Idle_Listening', 'Angry', 'Confused',
        'Head_Nod', 'Sit_Ground_Idle', 'Sleeping'}
b = open(src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); BIN = b[20 + jl + 8:]
j['animations'] = [a for a in j.get('animations', []) if a['name'] in KEEP]
for a in j.get('animations', []):
    keep = [c for c in a['channels'] if c['target']['path'] == 'rotation' or (c['target']['path'] == 'translation' and j['nodes'][c['target']['node']].get('name') == 'pelvis')]
    used = sorted({c['sampler'] for c in keep}); sm = {o: n for n, o in enumerate(used)}
    a['samplers'] = [a['samplers'][o] for o in used]
    for c in keep: c['sampler'] = sm[c['sampler']]
    a['channels'] = keep
# what is still used
acc_used = set()
for m in j['meshes']:
    for p in m['primitives']:
        acc_used.update(p['attributes'].values())
        if 'indices' in p: acc_used.add(p['indices'])
for s in j.get('skins', []):
    if 'inverseBindMatrices' in s: acc_used.add(s['inverseBindMatrices'])
for a in j.get('animations', []):
    for sp in a['samplers']: acc_used.update((sp['input'], sp['output']))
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
for a in j.get('animations', []):
    for sp in a['samplers']: sp['input'] = acc_map[sp['input']]; sp['output'] = acc_map[sp['output']]
# the animations' many small arrays: same times shared, all in one buffer view (keeps the file's header small)
anim = sorted({x for a in j.get('animations', []) for sp in a['samplers'] for x in (sp['input'], sp['output'])})
if anim:
    keep_bv = sorted({a['bufferView'] for i, a in enumerate(j['accessors']) if i not in set(anim)} | {im['bufferView'] for im in j.get('images', []) if 'bufferView' in im})
    nb, nviews, remap = b'', [], {}
    for o in keep_bv:
        v = dict(j['bufferViews'][o]); d = blob[v['byteOffset']:v['byteOffset'] + v['byteLength']]
        while len(nb) % 4: nb += b'\0'
        v['byteOffset'] = len(nb); nb += d; remap[o] = len(nviews); nviews.append(v)
    while len(nb) % 4: nb += b'\0'
    av = len(nviews); start = len(nb); seen = {}; newacc = []; amap = {}
    for i, a in enumerate(j['accessors']):
        if i not in set(anim): a = dict(a); a['bufferView'] = remap[a['bufferView']]; amap[i] = len(newacc); newacc.append(a); continue
    aset = set(anim)
    for i in anim:
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; d = blob[v['byteOffset']:v['byteOffset'] + v['byteLength']]
        key = (a['type'], a['componentType'], d)
        if key in seen: amap[i] = seen[key]; continue
        while len(nb) % 4: nb += b'\0'
        n = {'bufferView': av, 'byteOffset': len(nb) - start, 'componentType': a['componentType'], 'count': a['count'], 'type': a['type']}
        if 'max' in a and a['type'] == 'SCALAR': n['min'] = a['min']; n['max'] = a['max']
        nb += d; seen[key] = amap[i] = len(newacc); newacc.append(n)
    while len(nb) % 4: nb += b'\0'
    nviews.append({'buffer': 0, 'byteOffset': start, 'byteLength': len(nb) - start})
    j['accessors'] = newacc; j['bufferViews'] = nviews; j['buffers'] = [{'byteLength': len(nb)}]; blob = nb
    for m in j['meshes']:
        for p in m['primitives']:
            p['attributes'] = {k: amap[v] for k, v in p['attributes'].items()}
            if 'indices' in p: p['indices'] = amap[p['indices']]
    for sk in j.get('skins', []):
        if 'inverseBindMatrices' in sk: sk['inverseBindMatrices'] = amap[sk['inverseBindMatrices']]
    for im in j.get('images', []):
        if 'bufferView' in im: im['bufferView'] = remap[im['bufferView']]
    for a in j['animations']:
        for sp in a['samplers']: sp['input'] = amap[sp['input']]; sp['output'] = amap[sp['output']]
js = json.dumps(j, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + blob
open(out, 'wb').write(glb)
print('wrote', out, len(glb), 'bytes')
