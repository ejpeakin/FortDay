// =====================================================================
//  BIG CHUNGUS, a skin with its own detailed body: a big round white rabbit with long ears (assets/big_bun.glb, made by
//  tools/bunny_model.py from the uploaded rabbit; the character is Big Buck Bunny, (c) Blender Foundation,
//  peach.blender.org, CC BY 3.0, credited in Settings).
//  It works exactly like Juice Earth's body (src/79c_juicemodel.js): its bones copy the hidden normal body's every
//  frame and its hands and feet reach for the normal body's, so it runs, builds and holds guns like everyone else.
//  Its skeleton already uses the normal body's bone names, so `alias` tells the shared code which is which.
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
  wanted(R) { return !R.lite && R.outfitId === 'bigbun'; },
  variant() { return ''; },
});
