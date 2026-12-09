// =====================================================================
//  BIG CHUNGUS, a skin with its own detailed body: a big round white rabbit with long ears (assets/big_bun.glb, made by
//  tools/bunny_model.py from the uploaded rabbit; the character is Big Buck Bunny, (c) Blender Foundation,
//  peach.blender.org, CC BY 3.0, credited in Settings).
//  It works exactly like Juice Earth's body (src/79c_juicemodel.js): its bones copy the hidden normal body's every
//  frame and its hands and feet reach for the normal body's, so it runs, builds and holds guns like everyone else.
//  Its skeleton already uses the normal body's bone names, so `alias` tells the shared code which is which.
//  He also brings a few animations of his own (kept in the same file): they are added to the normal body's clips as
//  'Bun_<name>' and moves() picks them: a big heavy walk, his own crouch, and when he stands still he folds his arms,
//  shakes off, takes a phone call, stomps, looks confused or nods. Left alone (no moving or looking around) for 20
//  seconds he sits down on the ground, and after 40 he falls asleep.
// =====================================================================
const BunnyModel = Object.assign(Object.create(JuiceModel), {
  state: 'idle', geos: [], key: 'bunny', url: 'assets/big_bun.glb', height: 1.78, label: 'BIG CHUNGUS', map: null,
  alias: {
    pelvis: 'Hips', spine_01: 'Spine', spine_02: 'Spine1', spine_03: 'Spine2', neck_01: 'Neck', head: 'Head',
    clavicle_l: 'LeftShoulder', upperarm_l: 'LeftArm', lowerarm_l: 'LeftForeArm', hand_l: 'LeftHand', middle_01_l: 'LeftHandMiddle1',
    clavicle_r: 'RightShoulder', upperarm_r: 'RightArm', lowerarm_r: 'RightForeArm', hand_r: 'RightHand', middle_01_r: 'RightHandMiddle1',
    thigh_l: 'LeftUpLeg', calf_l: 'LeftLeg', foot_l: 'LeftFoot', ball_l: 'LeftToeBase',
    thigh_r: 'RightUpLeg', calf_r: 'RightLeg', foot_r: 'RightFoot', ball_r: 'RightToeBase',
  },
  prepare(g) {
    JuiceModel.prepare.call(this, g);
    this.dropK = this.P[this.hips].y / this.gP.pelvis.y;   // his legs are short: sitting or lying down lowers his hips that much less
    for (const c of g.animations) {
      const L = [], U = [];
      for (const t of c.tracks) (CharModel.UPPER.test(t.name.split('.')[0]) ? U : L).push(t);
      CharModel.clips['Bun_' + c.name] = { L: new THREE.AnimationClip('Bun_' + c.name + '|L', c.duration, L), U: new THREE.AnimationClip('Bun_' + c.name + '|U', c.duration, U), dur: c.duration };
    }
  },
  // [clip, how many times it plays]
  FIDGETS: [['Idle_FoldArms', 2], ['Idle_ShakeOff', 1], ['Idle_TalkingPhone', 2], ['Idle_Listening', 2], ['Angry', 3], ['Confused', 1], ['Head_Nod', 3]],
  // which clips he plays instead of the normal ones (called from CharModel.animate while he is worn)
  moves(R, a, dt, base, full, ts, sp, gun) {
    const o = this.choose(R, a, dt, base, full, ts, sp, gun), J = R.bunny;
    if (J) J.lift = (J.lift || 0) + ((o.base === 'Bun_Sleeping' ? this.SLEEP_LIFT : 0) - (J.lift || 0)) * Math.min(1, dt * 3);   // lying down his big belly would sink into the ground
    return o;
  },
  SLEEP_LIFT: 0.2,
  choose(R, a, dt, base, full, ts, sp, gun) {
    const st = R.st, C = CharModel.clips; let noTool = false;
    st.bunCrouch = false;
    if (full || !a.onGround || a.state !== 'ground' || !C.Bun_Walk_Large) { st.bunStill = 0; st.bunFid = null; return { base, ts, noTool }; }
    if ((a.crouchK || 0) > 0.5) {
      st.bunCrouch = true; st.bunStill = 0; st.bunFid = null;
      return sp > 0.6 ? { base: 'Bun_Crouch_Walk', ts: clamp(sp / 1.6, 0.6, 1.6) * (st.rev ? -1 : 1), noTool } : { base: 'Bun_Crouch_Idle', ts: 1, noTool };
    }
    if (base === 'Walk') return { base: 'Bun_Walk_Large', ts: ts * 0.85, noTool };
    // standing still: anything he does (looking around, swinging, shooting, using an item) wakes him up
    const busy = base !== 'Idle_A' || gun || st.pickT > 0 || a.useT > 0 || a.input && a.input.fire || Match.state !== 'lobby' && (Math.abs((st.bunYaw ?? a.yaw) - a.yaw) > 0.002 || Math.abs((st.bunPitch ?? a.pitch) - (a.pitch || 0)) > 0.002);   // (in the lobby he is turned gently on his own, so only a match counts looking around)
    st.bunYaw = a.yaw; st.bunPitch = a.pitch || 0;
    if (busy) { st.bunStill = 0; st.bunFid = null; return { base, ts, noTool }; }
    const t = st.bunStill = (st.bunStill || 0) + dt;
    if (t > 40) return { base: 'Bun_Sleeping', ts: 1, noTool: true };
    if (t > 20) return { base: 'Bun_Sit_Ground_Idle', ts: 1, noTool: true };
    const f = st.bunFid || (st.bunFid = { name: null, end: 0, next: 3 + Math.random() * 3 });
    if (f.name && t > f.end) { f.name = null; f.next = t + 4 + Math.random() * 4; }
    if (!f.name && t > f.next && t < 17) { const [n, k] = pick(this.FIDGETS); if (C['Bun_' + n]) { f.name = n; f.end = t + C['Bun_' + n].dur * k; } }
    if (f.name) return { base: 'Bun_' + f.name, ts: 1, noTool: f.name !== 'Head_Nod' && f.name !== 'Angry' };
    return { base, ts, noTool };
  },
  wanted(R) { return !R.lite && R.outfitId === 'bigbun'; },
  variant() { return ''; },
});
