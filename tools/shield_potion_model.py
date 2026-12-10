"""Large Shield Potion: reads the uploaded Onshape assembly (Assembly 1, a potion jar in 6 parts) and writes
src/75d_shieldpotion.js: each part welded, simplified with meshoptimizer, stood up (the model's +z becomes up)
and stored as base64 int16 positions and uint16 indices. Normals are worked out in the game.
Usage: PYTHONPATH=<numpy + meshoptimizer> python3 tools/shield_potion_model.py <Assembly_1.glb> src/75d_shieldpotion.js"""
import base64, json, struct, sys
import numpy as np
import meshoptimizer as mo

# mesh index -> (part name, triangles to keep)
PARTS = {5: ('glass', 900), 4: ('liquid', 320), 1: ('cap', 700), 2: ('base', 360), 3: ('rim', 160), 0: ('knob', 120)}

def main(src, out):
    b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bin0 = 20 + n + 8
    def acc(i, dt, comps):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; off = bin0 + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(b, dtype=dt, count=a['count'] * comps, offset=off).reshape(-1, comps) if comps > 1 else np.frombuffer(b, dtype=dt, count=a['count'], offset=off)
    # each mesh's world matrix from the node tree
    world = {}
    def walk(ni, M):
        nd = j['nodes'][ni]; L = np.array(nd['matrix'], dtype=float).reshape(4, 4).T if 'matrix' in nd else np.eye(4); W = M @ L
        if 'mesh' in nd: world[nd['mesh']] = W
        for c in nd.get('children', []): walk(c, W)
    for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.eye(4))
    parts = []
    for mi, (name, keep) in PARTS.items():
        Ps, Is, base = [], [], 0
        for p in j['meshes'][mi]['primitives']:
            P = acc(p['attributes']['POSITION'], np.float32, 3).astype(float)
            a = j['accessors'][p['indices']]; I = acc(p['indices'], np.uint16 if a['componentType'] == 5123 else np.uint32, 1).astype(np.uint32)
            Ps.append(P); Is.append(I + base); base += len(P)
        P = np.vstack(Ps); I = np.concatenate(Is)
        P = (np.c_[P, np.ones(len(P))] @ world[mi].T)[:, :3]
        P = np.c_[P[:, 0], P[:, 2], -P[:, 1]]   # stand up: z -> y
        # weld points that sit together, so the simplifier sees one closed surface
        key = np.round(P / 2e-5).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        P = P[first]; I = inv.reshape(-1)[I].astype(np.uint32)
        I = I.reshape(-1, 3); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])].reshape(-1)
        dst = np.zeros_like(I); k = mo.simplify(dst, I, P.astype(np.float32), target_index_count=keep * 3, target_error=0.02)
        I = dst[:k]; used = np.unique(I); remap = np.zeros(len(P), np.uint32); remap[used] = np.arange(len(used)); P = P[used]; I = remap[I]
        parts.append((name, P, I)); print(name, len(P), 'points', len(I) // 3, 'triangles')
    allP = np.vstack([p[1] for p in parts]); lo = allP.min(0); hi = allP.max(0)
    c = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]); H = hi[1] - lo[1]   # bottom centre at 0, height 1
    S = float(32767 / max(np.abs((allP - c) / H).max(), 1e-9))
    e = lambda x: base64.b64encode(x).decode()
    lines = []
    for name, P, I in parts:
        q = np.round((P - c) / H * S).astype('<i2'); lines.append('  { k: "%s", p: "%s", i: "%s" }' % (name, e(q.tobytes()), e(I.astype('<u2').tobytes())))
    js = ('// Large Shield Potion (made by tools/shield_potion_model.py from the uploaded Assembly 1 potion jar)\n'
          '// standing up: bottom centre at 0, height 1 (width %.3f). Positions are int16 / %r.\n' % (float((hi[0] - lo[0]) / H), S) +
          'const SHIELD_POTION_DATA = { s: %r, parts: [\n%s,\n] };\n' % (S, ',\n'.join(lines)))
    open(out, 'w').write(js); print(len(js), 'bytes')

main(*sys.argv[1:3])
