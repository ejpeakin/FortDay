"""Med-Kit: reads the uploaded Box Assembly (a white hinged case with a red cross on the lid, yellow hinges and tiny screws)
and writes src/75f_medkit.js. Parts are gathered by colour (white case, red cross, yellow hinges; the screws are too small
to see and are left out), welded, simplified with meshoptimizer and turned so the case stands up with the cross facing
forward (+z) and the hinges on top. Stored as base64 int16 positions and uint16 indices; normals are worked out in the game.
Usage: PYTHONPATH=<numpy + meshoptimizer> python3 tools/medkit_model.py <Box_Assembly.glb> src/75f_medkit.js"""
import base64, json, struct, sys
import numpy as np
import meshoptimizer as mo

# material index -> (part name, triangles to keep); material 0 (the grey screws) is skipped
PARTS = {2: ('case', 1400), 3: ('cross', 240), 1: ('hinge', 320)}

def main(src, out):
    b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bin0 = 20 + n + 8
    def acc(i, dt, comps):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; off = bin0 + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(b, dtype=dt, count=a['count'] * comps, offset=off).reshape(-1, comps) if comps > 1 else np.frombuffer(b, dtype=dt, count=a['count'], offset=off)
    got = {k: ([], [], [0]) for k in PARTS}
    def walk(ni, M):
        nd = j['nodes'][ni]; L = np.array(nd['matrix'], dtype=float).reshape(4, 4).T if 'matrix' in nd else np.eye(4); W = M @ L
        if 'mesh' in nd:
            for p in j['meshes'][nd['mesh']]['primitives']:
                if p.get('material') not in PARTS: continue
                Ps, Is, base = got[p['material']]
                P = acc(p['attributes']['POSITION'], np.float32, 3).astype(float); P = (np.c_[P, np.ones(len(P))] @ W.T)[:, :3]
                a = j['accessors'][p['indices']]; I = acc(p['indices'], np.uint16 if a['componentType'] == 5123 else np.uint32, 1).astype(np.uint32)
                Ps.append(P); Is.append(I + base[0]); base[0] += len(P)
        for c in nd.get('children', []): walk(c, W)
    for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.eye(4))
    parts = []
    for mi, (name, keep) in PARTS.items():
        Ps, Is, _ = got[mi]; P = np.vstack(Ps); I = np.concatenate(Is)
        P = np.c_[P[:, 1], -P[:, 0], P[:, 2]]   # stand up: the long side across, the hinge edge on top, the lid (cross) facing +z
        key = np.round(P / 2e-6).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        P = P[first]; I = inv.reshape(-1)[I].astype(np.uint32)
        I = I.reshape(-1, 3); I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])].reshape(-1)
        dst = np.zeros_like(I); k = mo.simplify(dst, I, P.astype(np.float32), target_index_count=keep * 3, target_error=0.01)
        I = dst[:k]; used = np.unique(I); remap = np.zeros(len(P), np.uint32); remap[used] = np.arange(len(used)); P = P[used]; I = remap[I]
        parts.append((name, P, I)); print(name, len(P), 'points', len(I) // 3, 'triangles', P.min(0).round(4), P.max(0).round(4))
    allP = np.vstack([p[1] for p in parts]); lo = allP.min(0); hi = allP.max(0)
    c = (lo + hi) / 2; Wd = hi[0] - lo[0]   # centred, width 1
    S = float(32767 / max(np.abs((allP - c) / Wd).max(), 1e-9))
    e = lambda x: base64.b64encode(x).decode()
    lines = []
    for name, P, I in parts:
        q = np.round((P - c) / Wd * S).astype('<i2'); lines.append('  { k: "%s", p: "%s", i: "%s" }' % (name, e(q.tobytes()), e(I.astype('<u2').tobytes())))
    sz = (hi - lo) / Wd
    js = ('// Med-Kit (made by tools/medkit_model.py from the uploaded Box Assembly)\n'
          '// standing up, centred, width 1 (height %.3f, depth %.3f), red cross facing +z. Positions are int16 / %r.\n' % (sz[1], sz[2], S) +
          'const MEDKIT_DATA = { s: %r, parts: [\n%s,\n] };\n' % (S, ',\n'.join(lines)))
    open(out, 'w').write(js); print(len(js), 'bytes')

main(*sys.argv[1:3])
