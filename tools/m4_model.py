"""Makes Redline's M4 (assets/redline_m4.glb) from the uploaded M4 carbine model (M4.fbx, a SketchUp export).

usage: PYTHONPATH=<folders with numpy and fast_simplification> python3 tools/m4_model.py <parts.json> <out.glb>

<parts.json> is the FBX dumped by tools/fbx_parts.html (open it with ?f=M4.fbx and save window.out).

What it does:
- leaves out what can't be seen or doesn't belong: the 20 rounds inside the magazine and the grenade inside the launcher;
- SketchUp exports every face twice (front and back, often in two materials), so each surface is kept once;
- the white markings (the engraving on the scope and the text on the body) take the body's colour, so no lettering or
  maker's marks are left;
- every part gets a dark gunmetal colour with a few gold touches (the trigger and the launcher's lever), the scope keeps
  its blue glass and red dot;
- each part is simplified (fast_simplification) to about a tenth of its triangles; small parts stay as they are;
- moves it into the game's gun space (barrel along +z, y up, the gun's right side at -x, the shooting hand's grip at
  the origin) at the size of the game's assault rifle, with sharp edges kept in the normals (CREASE degrees).

The glb has one mesh with POSITION, NORMAL and COLOR_0. COLOR_0 holds the colours exactly as the game's procedural
guns use them (sRGB bytes read straight into the vertex colours), so it looks a little lighter in other viewers.
"""
import json, struct, sys
import numpy as np
import fast_simplification

src, out = sys.argv[1], sys.argv[2]
parts = json.load(open(src))

K = 0.00145                    # metres per model unit
GRIP = (727.0, 50.0, 462.5)    # middle of the pistol grip (x, y) and the gun's middle line (z) in model units
GRIP_AT = (-0.085, -0.005)     # where that grip sits in gun space (y, z)
CREASE = 38                    # degrees: faces meeting at a sharper angle than this get a hard edge
KEEP_SMALL = 400               # parts with fewer triangles than this are not simplified
REDUCE = {'Mesh2': 0.85}        # how much of each bigger part's triangles is removed (the scope's are tiny and many)
REDUCE_REST = 0.7

GOLD = 0xc99a2e
COLOURS = {                    # material -> the game's colour
    'Rough_coating2': 0x2b2e34, 'Rough_coating1': 0x34373e, 'Rough_coating': 0x1e2024, '_Charcoal_': 0x3a3d44,
    'Color_008': 0x34373e, 'Color_007': 0x50545c, 'M_0137_Black': 0x25272c, '_Gray8_': 0x50545c, 'Color_005': 0x7a7e86,
    'M_0135_DarkGray': GOLD, '_Gray6_': GOLD, '_2': 0x25272c, 'Color_009': 0x111111,
    'TG_Outer_glass': 0x1e2d49, 'TG_Looking_glass': 0x5a7cff, 'Color_A01': 0xff2a2a,
}
BODY = 0x2b2e34

def skip(p):
    path = p['path']
    if '/Component_11_' in path or path.split('/')[-2].startswith('Component_11_'): return True    # the magazine's rounds
    if 'G_40mm_grenade' in path: return True                                                         # the launcher's grenade
    return p['mat'] in ('brass', 'copper', 'Color_I01', 'Color_G21', '_0046_Gold_')

def colour_of(p):
    if p['mat'] == '_White_': return BODY
    if p['mat'] == '_Charcoal_' and p['mesh'] == 'Mesh17': return GOLD          # the trigger's face
    return COLOURS.get(p['mat'], BODY)

# ---- gather triangles, one surface kept once per mesh
chunks = {}       # (mesh, colour) -> list of triangles (3x3)
seen = {}         # mesh -> set of triangle keys
for p in parts:
    if skip(p): continue
    t = np.array(p['pos'], np.float64).reshape(-1, 3, 3)
    s = seen.setdefault(p['mesh'], set()); keep = []
    for tri in t:
        key = tuple(sorted(tuple(np.round(v, 2)) for v in tri))
        if key in s: continue
        s.add(key); keep.append(tri)
    if keep: chunks.setdefault((p['mesh'], colour_of(p)), []).extend(keep)

def weld(tris):
    v, inv = np.unique(np.round(tris.reshape(-1, 3), 3), axis=0, return_inverse=True)
    f = inv.reshape(-1, 3)
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return v, f

P_all, C_all, T0, T1 = [], [], 0, 0
for (mesh, col), tris in chunks.items():
    tris = np.array(tris); v, f = weld(tris); T0 += len(f)
    if len(f) >= KEEP_SMALL:
        v2, f2 = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_reduction=REDUCE.get(mesh, REDUCE_REST), agg=5)
        if len(f2) > 0: v, f = v2.astype(np.float64), f2
    T1 += len(f)
    P_all.append(v[f]); C_all.append(np.full(len(f), col, np.int64))
tri = np.concatenate(P_all); col = np.concatenate(C_all)

# ---- into gun space
g = np.empty_like(tri)
g[..., 0] = -(tri[..., 2] - GRIP[2]) * K
g[..., 1] = GRIP_AT[0] + (tri[..., 1] - GRIP[1]) * K
g[..., 2] = GRIP_AT[1] + (tri[..., 0] - GRIP[0]) * K
tri = g

# ---- normals with hard edges
fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); area = np.linalg.norm(fn, axis=1)
ok = area > 1e-12; tri, col, fn, area = tri[ok], col[ok], fn[ok], area[ok]
fu = fn / area[:, None]
vk, vid = np.unique(np.round(tri.reshape(-1, 3), 5), axis=0, return_inverse=True)
vid = vid.reshape(-1, 3)
inc = [[] for _ in range(len(vk))]
for fi, row in enumerate(vid):
    for v in row: inc[v].append(fi)
cosC = np.cos(np.radians(CREASE)); N = np.zeros_like(tri)
for fi, row in enumerate(vid):
    for c, v in enumerate(row):
        fs = np.array(inc[v]); w = (fu[fs] @ fu[fi]) > cosC
        n = (fn[fs[w]]).sum(0); N[fi, c] = n / (np.linalg.norm(n) or 1)

# ---- one vertex per distinct position, normal and colour
rgb = np.stack([(col >> 16) & 255, (col >> 8) & 255, col & 255], 1).astype(np.uint8)
flat = np.concatenate([tri.reshape(-1, 3), N.reshape(-1, 3), np.repeat(rgb, 3, 0).astype(np.float64)], 1)
keyv = np.concatenate([np.round(flat[:, :3], 5), np.round(flat[:, 3:6], 3), flat[:, 6:]], 1)
uk, first, inv = np.unique(keyv, axis=0, return_index=True, return_inverse=True)
P = flat[first, :3].astype(np.float32); Nn = flat[first, 3:6].astype(np.float32); Cc = flat[first, 6:].astype(np.uint8)
I = inv.reshape(-1).astype(np.uint32)

# ---- write the glb
blob = bytearray(); views = []; accs = []
def add(arr, ctype, typ, target=None, norm=False, minmax=False):
    while len(blob) % 4: blob.append(0)
    data = np.ascontiguousarray(arr).tobytes(); views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), **({'target': target} if target else {})}); blob.extend(data)
    a = {'bufferView': len(views) - 1, 'componentType': ctype, 'count': len(arr), 'type': typ}
    if norm: a['normalized'] = True
    if minmax: a['min'] = np.asarray(arr).min(0).reshape(-1).tolist(); a['max'] = np.asarray(arr).max(0).reshape(-1).tolist()
    accs.append(a); return len(accs) - 1
small = len(P) < 65536
attrs = {'POSITION': add(P, 5126, 'VEC3', 34962, minmax=True), 'NORMAL': add(Nn, 5126, 'VEC3', 34962), 'COLOR_0': add(Cc, 5121, 'VEC3', 34962, norm=True)}
ind = add(I.astype(np.uint16 if small else np.uint32), 5123 if small else 5125, 'SCALAR', 34963)
gl = {'asset': {'version': '2.0', 'generator': 'FortDay tools/m4_model.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': 'redline_m4', 'mesh': 0}],
      'meshes': [{'name': 'redline_m4', 'primitives': [{'attributes': attrs, 'indices': ind, 'material': 0}]}],
      'materials': [{'name': 'redline_m4', 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}}],
      'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
while len(blob) % 4: blob.append(0)
gl['buffers'][0]['byteLength'] = len(blob)
js = json.dumps(gl, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
f = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
open(out, 'wb').write(f)
lo, hi = P.min(0), P.max(0)
print('triangles', T0, '->', T1, '(kept', len(I) // 3, ') vertices', len(P), 'size x %.3f..%.3f y %.3f..%.3f z %.3f..%.3f' % (lo[0], hi[0], lo[1], hi[1], lo[2], hi[2]), 'wrote', out, len(f), 'bytes')
