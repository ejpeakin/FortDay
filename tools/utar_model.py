"""Makes the UTAR-12 (assets/utar.glb) from the uploaded Blender model (UTARForZIP.blend).

usage: <python with bpy, numpy and fast_simplification> tools/utar_model.py <UTARForZIP.blend> <out.glb>
(bpy is Blender as a Python module: `pip install bpy fast_simplification` in a Python 3.11 venv.)

What it does:
- opens the file with its scripts switched off and leaves out the two text objects (the lettering on the side);
- applies every part's modifiers with smoothing lowered (subdivision 1, bevels 2 segments) and simplifies each bigger
  part (fast_simplification), from about 180,000 triangles to about 15,000;
- paints each material in the game's colours: white body, black and dark grey parts, gunmetal, orange touches and
  the small green light;
- moves it into the game's gun space (barrel along +z, y up, the detailed side as the gun's right side at -x, the
  pistol grip near the origin) at LENGTH metres long, with sharp edges kept in the normals (CREASE degrees).

The glb has one mesh with POSITION, NORMAL and COLOR_0 (sRGB bytes, read straight into the vertex colours like the
game's procedural guns).
"""
import json, struct, sys
import numpy as np
import bpy
import fast_simplification

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
src, out = args[0], args[1]

LENGTH = 0.8                     # metres from muzzle to butt
GRIP = (-0.09, -2.74)            # middle of the pistol grip in the model (Y, Z)
GRIP_AT = (-0.085, -0.005)       # where that grip sits in gun space (y, z), as on Redline's M4
CREASE = 38
KEEP_SMALL = 160
KEEP_SHARE = 0.06                # bigger parts keep this share of their triangles (at least KEEP_SMALL)
DECIMATE = {'Plane.025': 0.04}   # the small vent behind the grip: 52,000 triangles in many loose pieces
BODY = 0xe4e6e9
COLOURS = {'Material.001': BODY, '(none)': BODY, 'Material.002': 0x3a3d42, 'Material.003': 0x222428,
           'Material.004': 0x8a8e96, 'Material.005': 0xe0701c, 'Material.006': 0x5dff8a}

bpy.ops.wm.open_mainfile(filepath=src, load_ui=False, use_scripts=False)
for o in bpy.data.objects:
    for md in o.modifiers:
        if md.type == 'SUBSURF': md.levels = min(md.levels, 1); md.render_levels = min(md.render_levels, 1)
        if md.type == 'BEVEL': md.segments = min(md.segments, 2)
for name, ratio in DECIMATE.items():   # parts of many tiny loose pieces: Blender's own decimation, which can drop them
    o = bpy.data.objects.get(name)
    if o: md = o.modifiers.new('fd_decimate', 'DECIMATE'); md.ratio = ratio
dg = bpy.context.evaluated_depsgraph_get()
P_all, C_all, T0, T1 = [], [], 0, 0
for o in bpy.data.objects:
    if o.type != 'MESH' or not o.visible_get(): continue
    e = o.evaluated_get(dg); m = e.to_mesh(); m.calc_loop_triangles(); W = o.matrix_world
    co = np.array([tuple(W @ v.co) for v in m.vertices], np.float64)
    by = {}
    for t in m.loop_triangles:
        mi = t.material_index; ma = o.material_slots[mi].material if mi < len(o.material_slots) else None
        by.setdefault(COLOURS.get(ma.name if ma else '(none)', BODY), []).append(tuple(t.vertices))
    e.to_mesh_clear()
    for col, f in by.items():
        f = np.array(f, np.int64); T0 += len(f)
        v, inv = np.unique(np.round(co[f.reshape(-1)], 5), axis=0, return_inverse=True); f = inv.reshape(-1, 3)   # welded
        f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
        if len(f) > KEEP_SMALL:
            keep = max(KEEP_SMALL, int(len(f) * KEEP_SHARE))
            v2, f2 = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_reduction=1 - keep / len(f), agg=7)
            if len(f2): v, f = v2.astype(np.float64), f2
        T1 += len(f); P_all.append(v[f]); C_all.append(np.full(len(f), col, np.int64))
tri = np.concatenate(P_all); col = np.concatenate(C_all)

# ---- into gun space (mirrored so the detailed side faces the camera; winding flipped to match)
lo, hi = tri.reshape(-1, 3).min(0), tri.reshape(-1, 3).max(0); K = LENGTH / (hi[1] - lo[1]); xc = (lo[0] + hi[0]) / 2
g = np.empty_like(tri)
g[..., 0] = -(tri[..., 0] - xc) * K
g[..., 1] = GRIP_AT[0] + (tri[..., 2] - GRIP[1]) * K
g[..., 2] = GRIP_AT[1] - (tri[..., 1] - GRIP[0]) * K
tri = g[:, [0, 2, 1]]

# ---- normals with hard edges
fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); area = np.linalg.norm(fn, axis=1)
ok = area > 1e-14; tri, col, fn, area = tri[ok], col[ok], fn[ok], area[ok]
fu = fn / area[:, None]
vk, vid = np.unique(np.round(tri.reshape(-1, 3), 6), axis=0, return_inverse=True); vid = vid.reshape(-1, 3)
inc = [[] for _ in range(len(vk))]
for fi, row in enumerate(vid):
    for v in row: inc[v].append(fi)
inc = [np.array(x) for x in inc]
cosC = np.cos(np.radians(CREASE)); N = np.zeros_like(tri)
for fi, row in enumerate(vid):
    for c, v in enumerate(row):
        fs = inc[v]; w = (fu[fs] @ fu[fi]) > cosC
        n = fn[fs[w]].sum(0); N[fi, c] = n / (np.linalg.norm(n) or 1)

# ---- one vertex per distinct position, normal and colour
rgb = np.stack([(col >> 16) & 255, (col >> 8) & 255, col & 255], 1).astype(np.uint8)
flat = np.concatenate([tri.reshape(-1, 3), N.reshape(-1, 3), np.repeat(rgb, 3, 0).astype(np.float64)], 1)
keyv = np.concatenate([np.round(flat[:, :3], 6), np.round(flat[:, 3:6], 3), flat[:, 6:]], 1)
_, first, inv = np.unique(keyv, axis=0, return_index=True, return_inverse=True)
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
gl = {'asset': {'version': '2.0', 'generator': 'FortDay tools/utar_model.py'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': 'utar', 'mesh': 0}],
      'meshes': [{'name': 'utar', 'primitives': [{'attributes': attrs, 'indices': ind, 'material': 0}]}],
      'materials': [{'name': 'utar', 'doubleSided': True, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1}}],
      'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
while len(blob) % 4: blob.append(0)
gl['buffers'][0]['byteLength'] = len(blob)
js = json.dumps(gl, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
f = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
open(out, 'wb').write(f)
lo, hi = P.min(0), P.max(0)
print('triangles', T0, '->', T1, '(kept', len(I) // 3, ') vertices', len(P), 'size x %.3f..%.3f y %.3f..%.3f z %.3f..%.3f' % (lo[0], hi[0], lo[1], hi[1], lo[2], hi[2]), 'wrote', out, len(f), 'bytes')
