"""Moves Mixamo animation clips onto the game's normal body (assets/anims.glb).

usage: <python with bpy> tools/mixamo_clips.py <out.glb> <Name>=<clip.fbx>[@<first>-<last>][!flat] ...
(bpy is Blender as a Python module: `pip install bpy` in a Python 3.11 venv.)

Each clip comes from Mixamo (FBX, any Mixamo skeleton: 'mixamorig:' bone names). For every frame, every bone of the
normal body (src/77b_character_data.js) takes the turn its Mixamo bone makes from its own rest pose, after the rest
poses are lined up bone by bone (each Mixamo bone is first turned so it points the same way as the game's bone, so a
T-pose and the game's pose still match). The hips' rise and fall from the file's own rest pose is kept, scaled by the legs' length in the clip (Mixamo files come at different scales); !flat keeps them at rest height instead (a pose in the air); moving across
the ground is left out (the game moves the players). @first-last keeps only those frames of the FBX.

The glb holds one node per game bone (no mesh) and one animation per clip; GLTFLoader turns them into clips whose
tracks ('pelvis.quaternion', ...) play on the normal body.
"""
import base64, json, re, struct, sys
import numpy as np
import bpy
from mathutils import Matrix, Quaternion, Vector

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
out, jobs = args[0], args[1:]
FPS = 30
MAP = {'Hips': 'pelvis', 'Spine': 'spine_01', 'Spine1': 'spine_02', 'Spine2': 'spine_03', 'Neck': 'neck_01', 'Head': 'head',
       'LeftShoulder': 'clavicle_l', 'LeftArm': 'upperarm_l', 'LeftForeArm': 'lowerarm_l', 'LeftHand': 'hand_l',
       'RightShoulder': 'clavicle_r', 'RightArm': 'upperarm_r', 'RightForeArm': 'lowerarm_r', 'RightHand': 'hand_r',
       'LeftUpLeg': 'thigh_l', 'LeftLeg': 'calf_l', 'LeftFoot': 'foot_l', 'LeftToeBase': 'ball_l',
       'RightUpLeg': 'thigh_r', 'RightLeg': 'calf_r', 'RightFoot': 'foot_r', 'RightToeBase': 'ball_r'}
CHILD = {'Hips': ('Spine', 'spine_01'), 'Spine': ('Spine1', 'spine_02'), 'Spine1': ('Spine2', 'spine_03'), 'Spine2': ('Neck', 'neck_01'), 'Neck': ('Head', 'head'),
         'LeftShoulder': ('LeftArm', 'upperarm_l'), 'LeftArm': ('LeftForeArm', 'lowerarm_l'), 'LeftForeArm': ('LeftHand', 'hand_l'), 'LeftHand': ('LeftHandMiddle1', 'middle_01_l'),
         'RightShoulder': ('RightArm', 'upperarm_r'), 'RightArm': ('RightForeArm', 'lowerarm_r'), 'RightForeArm': ('RightHand', 'hand_r'), 'RightHand': ('RightHandMiddle1', 'middle_01_r'),
         'LeftUpLeg': ('LeftLeg', 'calf_l'), 'LeftLeg': ('LeftFoot', 'foot_l'), 'LeftFoot': ('LeftToeBase', 'ball_l'),
         'RightUpLeg': ('RightLeg', 'calf_r'), 'RightLeg': ('RightFoot', 'foot_r'), 'RightFoot': ('RightToeBase', 'ball_r')}

# ---- the game's normal body: its bones at rest (glTF space, y up)
src = open('src/77b_character_data.js').read()
b64 = re.search(r"CHARACTER_GLB\s*=\s*'([^']+)'", src).group(1)
glb = base64.b64decode(b64); jl, = struct.unpack('<I', glb[12:16]); G = json.loads(glb[20:20 + jl])
nodes = G['nodes']; parent = {}
for i, n in enumerate(nodes):
    for c in n.get('children', []): parent[c] = i
def local(n):
    t = Vector(n.get('translation', [0, 0, 0])); q = n.get('rotation', [0, 0, 0, 1]); s = n.get('scale', [1, 1, 1])
    return Matrix.LocRotScale(t, Quaternion((q[3], q[0], q[1], q[2])), Vector(s))
world = {}
def wm(i):
    if i not in world: world[i] = (wm(parent[i]) if i in parent else Matrix.Identity(4)) @ local(nodes[i])
    return world[i]
byname = {n.get('name'): i for i, n in enumerate(nodes)}
missing = [t for t in MAP.values() if t not in byname]
assert not missing, missing
T_rest = {t: wm(byname[t]) for t in set(MAP.values()) | {c[1] for c in CHILD.values()}}
T_order = sorted(MAP.values(), key=lambda t: len([1 for _ in iter(lambda: None, 1)]) if False else 0)
def depth(i): return 0 if i not in parent else 1 + depth(parent[i])
T_order = sorted(MAP.values(), key=lambda t: depth(byname[t]))
pel = byname['pelvis']; PEL_PARENT = wm(parent[pel]) if pel in parent else Matrix.Identity(4)
T_hips_h = T_rest['pelvis'].translation.y - min(T_rest['ball_l'].translation.y, T_rest['ball_r'].translation.y)

C = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1))); Ci = C.inverted()   # blender (z up) -> glTF (y up)
def rot(m): return m.to_3x3().normalized().to_quaternion()
def arc(a, b):
    a = a.normalized(); b = b.normalized(); return a.rotation_difference(b)

clips = []
for job in jobs:
    name, rest = job.split('=', 1); rng = None; flat = rest.endswith('!flat')
    if flat: rest = rest[:-5]
    if '@' in rest: rest, r = rest.rsplit('@', 1); rng = tuple(int(x) for x in r.split('-'))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=rest)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    pre = next(b.name for b in arm.data.bones if b.name.endswith('Hips'))[:-4]
    bn = lambda m: pre + m
    act = arm.animation_data.action; f0, f1 = int(act.frame_range[0]), int(act.frame_range[1])
    if rng: f0, f1 = max(f0, rng[0]), min(f1, rng[1])
    # rest pose of the source (glTF space), facing checked against the game's body
    S_rest = {m: C @ arm.matrix_world @ arm.data.bones[bn(m)].matrix_local @ Ci for m in set(MAP) | {c[0] for c in CHILD.values()} if bn(m) in arm.data.bones}
    def sp(m, M): return M[m].translation
    turn = Quaternion()
    sx = sp('LeftUpLeg', S_rest).x - sp('RightUpLeg', S_rest).x; tx = T_rest['thigh_l'].translation.x - T_rest['thigh_r'].translation.x
    if sx * tx < 0: turn = Quaternion((0, 1, 0), np.pi)   # faces the other way: turned round
    TM = turn.to_matrix().to_4x4()
    S_rest = {m: TM @ M for m, M in S_rest.items()}
    S_hips_h = sp('Hips', S_rest).y - min(sp('LeftToeBase', S_rest).y, sp('RightToeBase', S_rest).y)
    K = T_hips_h / S_hips_h
    # each bone's lining-up turn A (Mixamo rest direction -> game rest direction)
    A = {}
    for m, t in MAP.items():
        if m in CHILD and CHILD[m][0] in S_rest:
            A[m] = arc(sp(CHILD[m][0], S_rest) - sp(m, S_rest), T_rest[CHILD[m][1]].translation - T_rest[t].translation)
        else: A[m] = Quaternion()
    sc = bpy.context.scene; frames = list(range(f0, f1 + 1)); Q = {t: [] for t in MAP.values()}; PP = []
    # the clip's own size: Mixamo files come at different scales, so the hips' height is measured against the legs as
    # they are in the animation (first frame), with the ground at the file's zero
    sc.frame_set(f0)
    Sw0 = {m: TM @ C @ arm.matrix_world @ arm.pose.bones[bn(m)].matrix @ Ci for m in ('LeftUpLeg', 'LeftLeg', 'LeftFoot')}
    S_leg = (sp('LeftLeg', Sw0) - sp('LeftUpLeg', Sw0)).length + (sp('LeftFoot', Sw0) - sp('LeftLeg', Sw0)).length
    T_leg = (T_rest['calf_l'].translation - T_rest['thigh_l'].translation).length + (T_rest['foot_l'].translation - T_rest['calf_l'].translation).length
    Kp = T_leg / S_leg
    for f in frames:
        sc.frame_set(f)
        Sw = {m: TM @ C @ arm.matrix_world @ arm.pose.bones[bn(m)].matrix @ Ci for m in MAP}
        Tw = {}
        for t in T_order:
            m = next(k for k, v in MAP.items() if v == t)
            q = rot(Sw[m]) @ rot(S_rest[m]).inverted() @ A[m].inverted() @ rot(T_rest[t])
            Tw[t] = q
            # local = parent's world turn^-1 * world turn (parents that aren't mapped keep their rest local turn)
            i = parent.get(byname[t]); chain = []
            while i is not None and nodes[i].get('name') not in Tw: chain.append(i); i = parent.get(i)
            pq = Tw[nodes[i]['name']] if i is not None else Quaternion()
            for j in reversed(chain): pq = pq @ Quaternion(rot(local(nodes[j])))
            Q[t].append(pq.inverted() @ q)
        h = T_rest['pelvis'].translation.copy()   # rise and fall only (no moving across the ground)
        if not flat: h.y += (sp('Hips', Sw).y - sp('Hips', S_rest).y) * Kp
        PP.append(PEL_PARENT.inverted() @ h)
    clips.append((name, [(f - f0) / FPS for f in frames], Q, PP))
    print(name, 'frames', f0, '-', f1, '(%.2f s)' % ((f1 - f0) / FPS), 'scale %.3f' % Kp, 'hips %+.3f' % ((PEL_PARENT @ PP[0]).y - T_rest['pelvis'].translation.y), 'turned' if sx * tx < 0 else '')

# ---- write the glb
blob = bytearray(); views = []; accs = []
def add(arr, typ):
    arr = np.ascontiguousarray(arr, np.float32)
    while len(blob) % 4: blob.append(0)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': arr.nbytes}); blob.extend(arr.tobytes())
    a = {'bufferView': len(views) - 1, 'componentType': 5126, 'count': len(arr), 'type': typ}
    if typ == 'SCALAR': a['min'] = [float(arr.min())]; a['max'] = [float(arr.max())]
    accs.append(a); return len(accs) - 1
names = sorted(set(MAP.values())); nid = {n: i for i, n in enumerate(names)}
anims = []
for name, times, Q, PP in clips:
    ti = add(np.array(times), 'SCALAR'); ch = []; sa = []
    for t in names:
        qs = Q[t]
        for k in range(1, len(qs)):   # keep each turn on the same side as the last, so blending takes the short way
            if qs[k].dot(qs[k - 1]) < 0: qs[k] = -qs[k]
        sa.append({'input': ti, 'output': add(np.array([(q.x, q.y, q.z, q.w) for q in qs]), 'VEC4'), 'interpolation': 'LINEAR'})
        ch.append({'sampler': len(sa) - 1, 'target': {'node': nid[t], 'path': 'rotation'}})
    sa.append({'input': ti, 'output': add(np.array([tuple(p) for p in PP]), 'VEC3'), 'interpolation': 'LINEAR'})
    ch.append({'sampler': len(sa) - 1, 'target': {'node': nid['pelvis'], 'path': 'translation'}})
    anims.append({'name': name, 'channels': ch, 'samplers': sa})
gl = {'asset': {'version': '2.0', 'generator': 'FortDay tools/mixamo_clips.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(names)))}],
      'nodes': [{'name': n} for n in names], 'animations': anims, 'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
while len(blob) % 4: blob.append(0)
gl['buffers'][0]['byteLength'] = len(blob)
js = json.dumps(gl, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
f = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
open(out, 'wb').write(f); print('wrote', out, len(f), 'bytes')
