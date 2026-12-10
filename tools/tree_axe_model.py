"""Santa's Tree Axe harvest tool: reads the uploaded hatchet (one Onshape part, one plain colour, the handle along z and the
blade toward -x) and writes src/34i_treeaxe_data.js in two parts, the head and the handle (the game paints them with
small textures: a red head with silver edges, a wooden handle with a red-and-white wrapped grip and a gold pommel). Each part
is welded and simplified with meshoptimizer on its own, then laid out in harvest-tool space like the other tools: the handle along +z from the grip
(z 0 a little above the bottom end), the blade toward +y, about 1.05 m long. Stored as base64 int16 positions and uint16
indices; normals are worked out in the game.
Usage: PYTHONPATH=<numpy + meshoptimizer> python3 tools/tree_axe_model.py <hatchet.glb> src/34i_treeaxe_data.js"""
import base64, json, struct, sys
import numpy as np
import meshoptimizer as mo

KEEP = {'head': 1100, 'handle': 700}

def paint(c):
    return 'head' if c[2] >= 0.044 else 'handle'

def main(src, out):
    b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bin0 = 20 + n + 8
    def acc(i, dt, comps):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; off = bin0 + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(b, dtype=dt, count=a['count'] * comps, offset=off).reshape(-1, comps) if comps > 1 else np.frombuffer(b, dtype=dt, count=a['count'], offset=off)
    Ps, Is, base = [], [], 0
    for p in j['meshes'][0]['primitives']:
        P = acc(p['attributes']['POSITION'], np.float32, 3).astype(float)
        a = j['accessors'][p['indices']]; I = acc(p['indices'], np.uint16 if a['componentType'] == 5123 else np.uint32, 1).astype(np.int64)
        Ps.append(P); Is.append(I + base); base += len(P)
    P = np.vstack(Ps); T = np.concatenate(Is).reshape(-1, 3)
    lo, hi = P.min(0), P.max(0); L = hi[2] - lo[2]; S = 1.05 / L
    groups = {}
    for t in T: groups.setdefault(paint(P[t].mean(0)), []).append(t)
    parts = []
    for name, keep in KEEP.items():
        if name not in groups: continue
        tri = np.array(groups[name]); Q = P
        # tool space: x = model y (across), y = -model x (toward the blade), z = along the handle from the grip
        Q = np.stack([P[:, 1] * S, -P[:, 0] * S, (P[:, 2] - lo[2]) * S - 0.12], 1)
        key = np.round(Q / 1e-5).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        V = Q[first]; I = inv.reshape(-1)[tri.reshape(-1)].astype(np.uint32)
        I = I.reshape(-1, 3); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])].reshape(-1)
        dst = np.zeros_like(I); k = mo.simplify(dst, I, V.astype(np.float32), target_index_count=min(keep * 3, len(I)), target_error=0.004)
        I = dst[:k]; used = np.unique(I); remap = np.zeros(len(V), np.uint32); remap[used] = np.arange(len(used)); V = V[used]; I = remap[I]
        parts.append((name, V, I)); print(name, len(V), 'points', len(I) // 3, 'triangles')
    allV = np.vstack([p[1] for p in parts]); sc = float(np.abs(allV).max() / 32767)
    e = lambda x: base64.b64encode(x).decode()
    lines = ['  { k: "%s", p: "%s", i: "%s" }' % (nm, e(np.round(V / sc).astype('<i2').tobytes()), e(I.astype('<u2').tobytes())) for nm, V, I in parts]
    js = ('// Santa\'s Tree Axe (made by tools/tree_axe_model.py from the uploaded hatchet): harvest-tool space, handle along +z,\n'
          '// blade toward +y, about 1.05 m long. Positions are int16 * s.\n'
          'const TREEAXE_DATA = { s: %r, parts: [\n%s,\n] };\n' % (sc, ',\n'.join(lines)))
    open(out, 'w').write(js); print(len(js), 'bytes')

main(*sys.argv[1:3])
