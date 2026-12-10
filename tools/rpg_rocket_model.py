"""RPG rocket for the Rockets ammo on the floor: reads the uploaded Onshape GLB (RPG-7 Rocket) and writes
src/75c_rpgrocket.js with its shape, standing up (warhead on top, tail at y = 0, length 1),
as base64 int16 positions, int8 normals and uint16 indices.
Usage: python3 -I tools/rpg_rocket_model.py <rocket.glb> src/75c_rpgrocket.js"""
import base64, json, struct, sys

def main(src, out):
    b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bin0 = 20 + n + 8
    pr = j['meshes'][0]['primitives'][0]
    def acc(i, fmt, size):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; off = bin0 + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = bv.get('byteStride', size)
        return [struct.unpack_from(fmt, b, off + k * stride) for k in range(a['count'])]
    P = acc(pr['attributes']['POSITION'], '<3f', 12); N = acc(pr['attributes']['NORMAL'], '<3f', 12)
    ia = j['accessors'][pr['indices']]; ct = ia['componentType']
    I = [t[0] for t in acc(pr['indices'], '<H' if ct == 5123 else '<I', 2 if ct == 5123 else 4)]
    xs = [p[0] for p in P]; zs = [p[2] for p in P]; xmin, xmax = min(xs), max(xs); cz = (min(zs) + max(zs)) / 2; L = xmax - xmin
    # the model lies along x with the warhead at the low end: stand it up (new x = y, new y = xmax - x, new z = z - cz)
    Q = [(y / L, (xmax - x) / L, (z - cz) / L) for x, y, z in P]; M = [(ny, -nx, nz) for nx, ny, nz in N]
    S = 32767 / max(max(abs(c) for c in q) for q in Q)
    pos = struct.pack('<%dh' % (3 * len(Q)), *[round(c * S) for q in Q for c in q])
    nor = struct.pack('<%db' % (3 * len(M)), *[max(-127, min(127, round(c * 127))) for m in M for c in m])
    idx = struct.pack('<%dH' % len(I), *I)
    e = lambda x: base64.b64encode(x).decode()
    js = ('// RPG rocket for the Rockets ammo on the floor (made by tools/rpg_rocket_model.py from the uploaded RPG-7 Rocket model)\n'
          '// standing up: tail at y = 0, warhead tip at y = 1, x and z across. Positions are int16 / %r.\n' % S +
          'const RPG_ROCKET_DATA = { s: %r, p: "%s",\n  n: "%s",\n  i: "%s" };\n' % (S, e(pos), e(nor), e(idx)))
    open(out, 'w').write(js); print(len(Q), 'vertices', len(I) // 3, 'triangles', len(js), 'bytes')

main(*sys.argv[1:3])
