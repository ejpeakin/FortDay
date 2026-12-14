// =====================================================================
//  Redline, the dev skin (only for the people making FortDay): a detailed character of his own with brown skin, black
//  dreads with golden orange tips, a black goatee and dark glasses, in a black puffer jacket with a black 999 in a white
//  circle on the back over a purple tee, a gold chain, black pants and white sneakers (assets/redline.glb, made by
//  tools/redline_model.py --model --sneakers: the uploaded CC BY models by kylenlanghamrap and SimplHD credited in Settings, moved by the tool onto
//  the skeleton of the uploaded "Realistic Male Character - Survivor" by alveszzf93, whose animations he uses, and
//  coloured; the jacket is a mesh of its own with its own texture). His jacket swings as he moves (swing, swayCoat): its
//  lower half trails behind him, the open front flaps out when he runs, and it sways for a moment after he stops.
//  He moves with his own animations from that file wherever it has one: standing, walking, jogging in eight directions,
//  sprinting, in the air, landing, and falling when he is eliminated. His arms swing with his own run while he carries
//  the pickaxe (it goes along in his hand). With a gun or an item in his hands his arms reach for it the way everyone's do
//  (JuiceModel's way, src/79c_juicemodel.js), and all of him does for what his file has no animation for: swimming,
//  crawling, crouching, climbing, skydiving, gliding, emotes, swinging the pickaxe and the sprint-jump. Between the two
//  he blends in about a fifth of a second.
// =====================================================================
// his jogs, and which way each one travels (degrees from straight ahead, + to his left: the game's atan2(lx, lz))
const RL_JOG = [['Jog Forward', 0], ['Jog Forward Left', 45], ['Jog Left', 90], ['Jog Backward Left', 135], ['Jog Backward', 180], ['Jog Backward Right', -135], ['Jog Right', -90], ['Jog Forward Right', -45]];
const RL_LOCO = ['Walk', 'Walk Backward', 'Sprint'].concat(RL_JOG.map(j => j[0]));
// how much further each run's feet really travel in a step than its measured speed says (the sprint's stride is long for
// how far its hips move): its pace is slowed by this so a planted foot stays put instead of sweeping back along the ground
const RL_STRIDE = { Sprint: 1.42, 'Jog Forward': 1.08, 'Jog Forward Left': 1.08, 'Jog Forward Right': 1.08, 'Jog Backward': 0.86 };
const _rlQ = new THREE.Quaternion(), _rlQ2 = new THREE.Quaternion(), _rlQ3 = new THREE.Quaternion(), _rlV = new THREE.Vector3(), _rlV2 = new THREE.Vector3(), _rlV3 = new THREE.Vector3();
// skydiving: [upper bone, lower bone, end, phase] of each limb that shakes in the air; the bones that leave glowing streaks
// [bone, half width of the glow, strength]; how many points a streak keeps and how long one lasts (seconds)
const RL_FLUTTER = [['LeftArm', 'LeftForeArm', 'LeftHand', 0], ['RightArm', 'RightForeArm', 'RightHand', 1.7], ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 3.1], ['RightUpLeg', 'RightLeg', 'RightFoot', 4.4]];
const RL_TRAILS = [['LeftHand', 0.28, 1], ['RightHand', 0.28, 1], ['LeftFoot', 0.26, 0.9], ['RightFoot', 0.26, 0.9], ['Spine2', 0.7, 0.5]];
const RL_TRAIL_N = 24, RL_TRAIL_LIFE = 0.22, _rlV4 = new THREE.Vector3(), _rlQ4 = new THREE.Quaternion();
const _rlM = new THREE.Matrix4(), _rlM2 = new THREE.Matrix4(), _rlS = new THREE.Vector3(), _rlX = new THREE.Vector3(1, 0, 0), _rlY = new THREE.Vector3(0, 1, 0);
const RedlineModel = Object.assign(Object.create(ElfModel), {
  state: 'idle', geos: [], key: 'redlineBody', url: 'assets/redline.glb', height: 1.9, label: 'Redline', map: null, alias: null, ownFeet: false,
  packScale: 1, packBack: 0.03, packDown: 0, armFwd: 0.2, shFwd: 0.15, hopKeep: RUN_HOP_KEEP,
  wanted(R) { return !R.lite && R.outfitId === 'redline'; },
  prepare(g) {
    JuiceModel.prepare.call(this, g);
    let mesh = null; g.scene.traverse(o => { if (!mesh && o.isSkinnedMesh) mesh = o; });
    const raw = mesh.skeleton.bones, at = {}; raw.forEach((b, i) => { at[b.name] = i; });
    this.rq = raw.map(b => b.quaternion.clone()); this.rp = raw.map(b => b.position.clone());   // each bone as made, on its parent
    // what he wears that has a look of its own (the jacket): more meshes on the same skeleton, each with its own
    // look from the file (a texture, or a colour on every corner) instead of the suit's
    const all = []; g.scene.traverse(o => { if (o.isSkinnedMesh) all.push(o); });
    this.wear = all.map((m, i) => i && m.material ? { map: m.material.map || null, vc: !!m.geometry.attributes.color } : null);
    for (const w of this.wear) if (w && w.map) w.map.encoding = THREE.LinearEncoding;   // (as the suit's texture)
    this.speeds = (g.userData && g.userData.speeds) || {};   // how fast each walk, jog and sprint travels (model heights a second)
    // each clip: a sampler for every bone it turns (and the hips' place)
    this.clips = {};
    for (const c of g.animations) {
      const q = new Array(this.N).fill(null), p = new Array(this.N).fill(null);
      for (const t of c.tracks) {
        const k = t.name.lastIndexOf('.'), i = at[t.name.slice(0, k)], prop = t.name.slice(k + 1); if (i == null) continue;
        if (prop === 'quaternion') q[i] = t.createInterpolant(); else if (prop === 'position') p[i] = t.createInterpolant();
      }
      this.clips[c.name] = { dur: Math.max(0.05, c.duration), q, p };
    }
    this.isArm = this.names.map(n => /Shoulder|Arm|Hand/.test(n));
    this.spine = ['Spine', 'Spine1', 'Spine2'].map(n => this.idx[n]).filter(i => i != null); this.neck = this.idx.Neck;
    // the arms' stretch (JuiceModel makes them longer so both hands reach a gun): how much and along which way, so it can
    // ease off while his own run swings them (stretch = k (I + (s - 1) d d'))
    this.strS = []; this.strD = []; this.strBy = [];
    for (const i in this.stretch) {
      const e = this.stretch[i].elements, k = this.k, s = (e[0] + e[5] + e[10]) / k - 2; if (!(s > 1.0001)) continue;
      let best = 0; for (let c = 1; c < 3; c++) if (e[c * 5] > e[best * 5]) best = c;
      this.strS[i] = s; this.strD[i] = new THREE.Vector3(e[best * 4] / k - (best === 0), e[best * 4 + 1] / k - (best === 1), e[best * 4 + 2] / k - (best === 2)).normalize();
    }
    for (let i = 0; i < this.N; i++) if (this.par[i] >= 0 && this.strS[this.par[i]]) this.strBy[i] = this.par[i];   // (the bone whose stretch moves this one)
    this.feet = ['LeftFoot', 'LeftToeBase', 'RightFoot', 'RightToeBase'].map(n => this.idx[n]).filter(i => i != null);
    this.footY = Math.min(...this.feet.map(i => this.P[i].y));   // (his feet standing as made, on the ground)
    this.coat = this.wear.findIndex(w => w && w.map); if (this.coat > 0) this.swayMarks(this.geos[this.coat]);
  },
  // how much each corner of his jacket swings (its lowest edge most, nothing from the chest up, nothing on the sleeves),
  // and how much it flaps open at the front, - to his right and + to his left (fdSw: [swing, flap])
  swayMarks(g) {
    const ps = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = ps.count, ss = x => x * x * (3 - 2 * x);
    if (!si || !sw) return;
    _rlM.copy(this.inv[this.idx.Spine2]).invert().decompose(_rlV, _rlQ, _rlS);   // (where his chest bone sits, as made)
    const s2 = _rlV.clone(), sa = sw.array, sc = sw.normalized ? (sa instanceof Uint8Array ? 255 : sa instanceof Uint16Array ? 65535 : 1) : 1;
    const armW = v => { let x = 0; for (let k = 0; k < 4; k++) if (this.isArm[si.array[v * 4 + k]]) x += sa[v * 4 + k] / sc; return clamp(x, 0, 1); };
    let y0 = Infinity; for (let v = 0; v < n; v++) if (armW(v) < 0.2) y0 = Math.min(y0, ps.getY(v));
    const out = new Float32Array(n * 2), top = s2.y, span = Math.max(0.02, top - y0);
    for (let v = 0; v < n; v++) {
      const x = ps.getX(v) - s2.x, y = ps.getY(v), z = ps.getZ(v) - s2.z, free = Math.pow(1 - armW(v), 2);
      const k = Math.pow(ss(clamp((top - y) / span, 0, 1)), 1.4) * free;
      const front = ss(clamp((z - 0.01) / 0.06, 0, 1)), open = 1 - ss(clamp(Math.abs(x) / 0.17, 0, 1));
      out[v * 2] = k; out[v * 2 + 1] = k * front * open * Math.sign(x);
    }
    g.setAttribute('fdSw', new THREE.BufferAttribute(out, 2));
  },
  attach(R) {
    JuiceModel.attach.call(this, R);
    const J = R[this.key]; J.mat.side = THREE.DoubleSide;   // (the suit's inside shows black through the old briefs' hairline cracks)
    J.wear = [];
    J.meshes.forEach((m, i) => {
      const w = this.wear && this.wear[i]; if (!w) return;
      m.material = new THREE.MeshLambertMaterial({ map: w.map, vertexColors: w.vc, skinning: true, side: THREE.DoubleSide }); J.wear.push(m.material);
      if (i === this.coat && m.geometry.attributes.fdSw) this.swayCoat(J, m);
    });
    J.w = {}; J.t = {}; J.wo = 0; J.wa = 0; J.ph = 0; J.sprK = 0; J.air = 0; J.land = 0; J.dead = false; J.last = 0; J.yaw = 0;
  },
  // his jacket swings: its lower half is pushed about on top of where his bones put it (on the graphics card, so it costs
  // nothing), and its outline gets the same push so the two stay together
  swayCoat(J, m) {
    const U = J.sw = { o: { value: new THREE.Vector4() }, p: { value: new THREE.Vector3() }, f: { value: 0 }, v: new THREE.Vector4(), yaw: null, ph: 0 };
    const patch = sh => {
      sh.uniforms.fdSwO = U.o; sh.uniforms.fdSwP = U.p; sh.uniforms.fdSwF = U.f;
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'uniform vec4 fdSwO;\nuniform vec3 fdSwP;\nuniform float fdSwF;\nattribute vec2 fdSw;\nvoid main() {')
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
  if ( fdSw.x > 0.0 ) {
    vec2 fdR = transformed.xz - fdSwP.xz; float fdRl = length( fdR ); vec2 fdRh = fdRl > 1e-4 ? fdR / fdRl : vec2( 0.0 );
    float fdOl = length( fdSwO.xz ), fdK = fdSw.x * ( fdOl > 1e-5 ? smoothstep( -0.35, 1.0, dot( fdRh, fdSwO.xz / fdOl ) ) : 0.0 );
    transformed.xz += fdSwO.xz * fdK + fdRh * fdSwO.w * fdSw.x;
    transformed.y += fdOl * 0.45 * fdK + fdSwO.w * 0.4 * fdSw.x + fdSwO.y * fdSw.x;
    transformed.x += fdSw.y * fdSwF; transformed.y += abs( fdSw.y ) * fdSwF * 0.35;
  }`);
    };
    m.material.onBeforeCompile = patch;   // (the cel shading adds its bands on top of this, src/79z_toon.js)
    J.swPatch = patch;   // (Redline's sprint aura swings with it too, src/79i_redlinesprint.js)
    const ink = J.swInk = new THREE.MeshBasicMaterial({ color: TOON_INK, side: THREE.BackSide, skinning: true, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 24 });
    ink.onBeforeCompile = sh => { Toon.ink().onBeforeCompile(sh); patch(sh); };
    ink.customProgramCacheKey = () => 'fdInkSway';
    const h = new THREE.SkinnedMesh(m.geometry, ink); h.bind(m.skeleton, m.bindMatrix);
    h.frustumCulled = false; h.castShadow = false; h.receiveShadow = false; h.userData.fdHullOf = m; h.renderOrder = -1;
    h.onBeforeRender = r => { r.getDrawingBufferSize(Toon._sz); TOON_PX.value.set(TOON_LINE * 2 / Math.max(1, Toon._sz.x), TOON_LINE * 2 / Math.max(1, Toon._sz.y)); };
    m.add(h); m.userData.fdHull = h;
  },
  // the swing itself: a spring that trails behind the way he moves (and flaps the open front out when he runs forward),
  // swings out as he turns, lifts while he falls, sways a little with every stride, and overshoots when he stops
  swing(R, a, J, dt) {
    const U = J.sw; if (!U || !dt) return;
    const st = R.st, vy = st.vy || 0, cy = Math.cos(vy), sy = Math.sin(vy);
    const lx = a.vel.x * cy - a.vel.z * sy, lz = a.vel.x * sy + a.vel.z * cy, sp = Math.hypot(lx, lz);
    const turn = U.yaw == null ? 0 : Math.atan2(Math.sin(vy - U.yaw), Math.cos(vy - U.yaw)) / dt; U.yaw = vy;
    const run = a.alive && a.onGround ? clamp((sp - 1) / 4, 0, 1) : 0, stride = Math.sin(J.ph * Math.PI * 2) * 0.014 * run;
    let tx = 0, tz = 0, ty = 0, tw = 0;
    if (a.alive) {
      const g = 0.0115, l = Math.min(1, 0.11 / Math.max(1e-4, sp * g));
      tx = -lx * g * l + clamp(turn * 0.022, -0.06, 0.06) + stride; tz = -lz * g * l;
      if (!a.onGround) { const fall = clamp(-(a.vel.y || 0), 0, 30); ty = Math.min(0.05, fall * 0.004); tw = Math.min(0.03, fall * 0.002); }
    }
    // (a springy pull toward that, about one swing a second, that settles after a couple)
    const v = U.v, o = U.o.value, kS = 70, kD = 6;
    for (let t = dt; t > 1e-6; t -= 1 / 60) {
      const h = Math.min(t, 1 / 60);
      v.x += ((tx - o.x) * kS - v.x * kD) * h; v.z += ((tz - o.z) * kS - v.z * kD) * h; v.y += ((ty - o.y) * kS - v.y * kD) * h; v.w += ((tw - o.w) * kS - v.w * kD) * h;
      o.x += v.x * h; o.z += v.z * h; o.y += v.y * h; o.w += v.w * h;
    }
    const L = Math.hypot(o.x, o.z); if (L > 0.13) { o.x *= 0.13 / L; o.z *= 0.13 / L; }
    o.y = clamp(o.y, -0.03, 0.06); o.w = clamp(o.w, -0.01, 0.04);
    U.f.value = clamp(-o.z * 0.9, 0, 0.07);   // the open front flaps out as the back trails
    const c = this.idx.Spine1; if (c != null) U.p.value.copy(J.P[c]);
  },
  pose(R, a) {
    const J = R[this.key], now = performance.now(), dt = J.last ? clamp((now - J.last) / 1000, 0, 0.1) : 0; J.last = now;
    this.choose(R, a, J, dt);
    this.blend(R, a, J);
    this.swing(R, a, J, dt);
    this.packFit(R);
    this.carry(R, J);
    this.trail(R, a, J, dt);
    Guard.run('redline sprint aura', () => RedlineSprint.update(R, a, J, dt));   // (src/79i_redlinesprint.js)
    const red = !!(a && a.crawl && a.alive);   // the red glow while knocked down
    for (const m of [J.mat].concat(J.wear)) { m.emissive.setHex(red ? 0x9a0000 : 0); m.emissiveIntensity = red ? 0.55 + 0.35 * Math.sin(now / 180) : 1; }
  },
  // the backpack hangs on the hidden normal body's chest: while his own clips move him, it rides on his own chest instead,
  // where it sits on him when both stand as made (otherwise it leans and twists out of step with his back as he runs,
  // and his elbows swing through it)
  packFit(R) {
    ElfModel.packFit.call(this, R);
    const pk = R.torsoKit && R.torsoKit.userData.pack, J = R[this.key], i = this.idx.Spine2;
    if (!pk || !pk.parent || i == null || !R.B.spine_03) return;
    const u = pk.userData; if (!u.q0) u.q0 = pk.quaternion.clone(); pk.quaternion.copy(u.q0);
    if (!(J.wo > 0.01)) return;
    if (J.pkFor !== pk) { J.pkFor = pk; J.pkOff = this.packRest(R, pk); }
    _rlM.compose(pk.position, pk.quaternion, pk.scale).premultiply(pk.parent.matrixWorld).decompose(_rlV, _rlQ, _rlS);   // where it hangs now
    _rlM2.compose(J.P[i], J.Q[i], _rlV3.set(1, 1, 1)).premultiply(R.body.matrixWorld).multiply(J.pkOff).decompose(_rlV2, _rlQ2, _rlV3);   // on his chest
    _rlV.lerp(_rlV2, J.wo); _rlQ.slerp(_rlQ2, J.wo);
    _rlM.compose(_rlV, _rlQ, _rlS).premultiply(_rlM2.copy(pk.parent.matrixWorld).invert()).decompose(pk.position, pk.quaternion, pk.scale);
  },
  // where the backpack sits on his chest bone: on the normal body standing as made, moved over to his neck and out by
  // packBack (as ElfModel.packFit places it), measured from his chest standing as made
  packRest(R, pk) {
    const u = pk.userData, B = R.B.spine_03, T = CharModel.restRig('average'), n = this.idx.Neck;
    const loc = new THREE.Matrix4().compose(u.p0, u.q0, _rlS.copy(u.s0).multiplyScalar(this.packScale));
    const onChest = new THREE.Matrix4().copy(B.matrixWorld).invert().multiply(pk.parent.matrixWorld).multiply(loc);   // (the pack on the normal chest)
    const m = new THREE.Matrix4().copy(T.B.spine_03.matrixWorld).multiply(onChest);
    _rlV.setFromMatrixPosition(m).add(this.P[n]).sub(this.gP.neck_01); _rlV.z -= this.packBack; m.setPosition(_rlV);
    return new THREE.Matrix4().compose(this.P[this.idx.Spine2], this.Q[this.idx.Spine2], _rlV2.set(1, 1, 1)).invert().multiply(m);
  },
  detach(R) {
    const pk = R.torsoKit && R.torsoKit.userData.pack; if (pk && pk.userData.q0) { pk.quaternion.copy(pk.userData.q0); pk.userData.q0 = null; }
    const J = R[this.key]; if (J && J.wear) J.wear.forEach(m => m.dispose()); if (J && J.swInk) J.swInk.dispose(); this.trailOff(J); RedlineSprint.off(J); ElfModel.detach.call(this, R); },
  // skydiving: the air pushes his arms and legs up and back, and they sway slowly in it (a few times a second, with a
  // faint ripple on top; harder the faster he falls): each upper arm and thigh swings toward the wind with everything below it, and each forearm and shin
  // flutters on top of that, a beat behind
  flutter(R, a, J) {
    const P = J.P, Q = J.Q, fall = clamp(-(a.vel.y || 0) / 45, 0, 1.1); if (fall < 0.02) return;
    if (!this.sub) {   // (each bone with every bone below it)
      this.sub = [];
      for (let i = 0; i < this.N; i++) { const s = []; for (let j = 0; j < this.N; j++) { let p = j; while (p >= 0 && p !== i) p = this.par[p]; if (p === i) s.push(j); } this.sub[i] = s; }
    }
    const wind = _rlV4.set(0, 1, 0).applyQuaternion(R.body.getWorldQuaternion(_rlQ4).invert());   // (the air rushing up past him, as his body sees it)
    const t = performance.now() / 1000;
    const turn = (i, j, ang, side) => {   // swing bone i (and all below it) toward the wind, and a little across it
      const d = _rlV.subVectors(P[j], P[i]); if (d.lengthSq() < 1e-8) return;
      const ax = _rlV2.crossVectors(d.normalize(), wind); if (ax.lengthSq() < 1e-4) return;
      _rlQ3.setFromAxisAngle(ax.normalize(), ang);
      if (side) _rlQ3.premultiply(_rlQ4.setFromAxisAngle(wind, side));
      const o = _rlV3.copy(P[i]);
      for (const k of this.sub[i]) { P[k].sub(o).applyQuaternion(_rlQ3).add(o); Q[k].premultiply(_rlQ3); }
    };
    for (const [u, l, e, ph] of RL_FLUTTER) {
      const iu = this.idx[u], il = this.idx[l], ie = this.idx[e]; if (iu == null || il == null || ie == null) continue;
      const leg = u.includes('Leg'), A = (leg ? 0.75 : 1) * fall;
      turn(iu, il, A * (0.2 + 0.06 * Math.sin(t * 3.1 + ph) + 0.02 * Math.sin(t * 7.3 + ph * 2.3)), A * 0.04 * Math.sin(t * 2.3 + ph * 1.7));
      turn(il, ie, A * ((leg ? -0.04 : 0.08) + 0.045 * Math.sin(t * 3.7 + ph + 1.2) + 0.015 * Math.sin(t * 8.9 + ph)), 0);
    }
  },
  // skydiving: glowing streaks trail up from his hands and feet (and a wide faint one from his chest), white at him,
  // then cyan, then purple, fading away above, like a hero diving in an anime. They fade out when the glider opens.
  trail(R, a, J, dt) {
    const on = a.state === 'sky' && a.alive && !R.lite && !!R.root.parent;
    let T = J.tr; if (!on && !T) return;
    if (!T) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: 'attribute vec4 fdC; varying vec4 vC; void main() { vC = fdC; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec4 vC; void main() { gl_FragColor = vC; }',
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      });
      T = J.tr = { k: 0, dt: 1 / 60, mat, rb: [] };
      for (const [n, w, s] of RL_TRAILS) {
        const i = this.idx[n]; if (i == null) continue;
        const N = RL_TRAIL_N, g = new THREE.BufferGeometry(), ix = [];
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 5 * 3), 3));
        g.setAttribute('fdC', new THREE.BufferAttribute(new Float32Array(N * 5 * 4), 4));
        // each point has five corners across: the glow's two edges and middle (soft: clear at the edges), then the core's two edges
        for (const [x, y] of [[0, 1], [1, 2], [3, 4]]) for (let p = 0; p < N - 1; p++) { const a0 = p * 5 + x, a1 = p * 5 + y; ix.push(a0, a1, a0 + 5, a1, a1 + 5, a0 + 5); }   // (the wide glow first, the bright core over it)
        g.setIndex(ix);
        const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 3; m.visible = false;
        R.root.parent.add(m);
        T.rb.push({ i, w, s, m, pts: [], ts: [] });
      }
    }
    T.k = clamp(T.k + (on ? dt * 5 : -dt * 3), 0, 1);
    if (dt > 0) T.dt += (dt - T.dt) * 0.1;
    const life = Math.max(RL_TRAIL_LIFE, T.dt * 5);   // (a slow computer keeps a few points, so the streaks never vanish)
    if (!on && T.k <= 0) { this.trailOff(J); return; }
    const now = performance.now() / 1000, cam = typeof camera !== 'undefined' && camera ? camera.position : null;
    R.root.updateMatrixWorld(true);
    for (const r of T.rb) {
      // the newest point where the bone is now; the oldest ones drop off
      let p; if (r.pts.length >= RL_TRAIL_N) { p = r.pts.pop(); r.ts.pop(); } else p = new THREE.Vector3();
      J.bones[r.i].getWorldPosition(p); r.pts.unshift(p); r.ts.unshift(now);
      while (r.pts.length > 2 && now - r.ts[r.ts.length - 1] > life) { r.pts.pop(); r.ts.pop(); }
      const n = r.pts.length, pos = r.m.geometry.attributes.position, col = r.m.geometry.attributes.fdC, PA = pos.array, CA = col.array;
      r.m.visible = n > 1;
      for (let q = 0; q < RL_TRAIL_N; q++) {
        const c = Math.min(q, n - 1), P0 = r.pts[c], P1 = r.pts[Math.min(c + 1, n - 1)], P2 = r.pts[Math.max(c - 1, 0)];
        const u = n > 1 ? clamp((now - r.ts[c]) / life, 0, 1) : 1, live = q < n ? 1 : 0;
        // across the streak, facing the camera
        _rlV.subVectors(P2, P1); if (_rlV.lengthSq() < 1e-8) _rlV.set(0, 1, 0);
        if (cam) _rlV2.subVectors(cam, P0); else _rlV2.set(0, 0, 1);
        _rlV3.crossVectors(_rlV, _rlV2); if (_rlV3.lengthSq() < 1e-8) _rlV3.set(1, 0, 0); _rlV3.normalize();
        const taper = (1 - u) * (0.35 + 0.65 * Math.min(1, u * 6));   // (thin at his hand, fullest just behind it, to a point at the end)
        const m = Math.min(1, u * 3), base = q * 5;
        // colour along it: white, cyan, purple, gone (the glow a deeper purple, softer)
        const cr = u < 0.33 ? lerp(1, 0.25, m) : lerp(0.25, 0.75, (u - 0.33) * 1.5), cg = u < 0.33 ? lerp(1, 0.92, m) : lerp(0.92, 0.2, (u - 0.33) * 1.5);
        const gr = lerp(0.35, 0.62, Math.min(1, u * 2)), gg = lerp(0.55, 0.08, Math.min(1, u * 2));
        const ca = live * T.k * r.s * Math.pow(1 - u, 1.1), ga = live * T.k * r.s * 0.62 * Math.pow(1 - u, 1.4);
        const hw = r.w * taper, hc = hw * 0.3;
        for (const [v, off, R0, G0, al] of [[0, -hw, gr, gg, 0], [1, 0, gr, gg, ga], [2, hw, gr, gg, 0], [3, -hc, cr, cg, ca], [4, hc, cr, cg, ca]]) {
          const o = (base + v) * 3, oc = (base + v) * 4;
          PA[o] = P0.x + _rlV3.x * off; PA[o + 1] = P0.y + _rlV3.y * off; PA[o + 2] = P0.z + _rlV3.z * off;
          CA[oc] = R0; CA[oc + 1] = G0; CA[oc + 2] = 1; CA[oc + 3] = al;
        }
      }
      pos.needsUpdate = true; col.needsUpdate = true;
    }
  },
  trailOff(J) {
    const T = J && J.tr; if (!T) return; J.tr = null;
    for (const r of T.rb) { if (r.m.parent) r.m.parent.remove(r.m); r.m.geometry.dispose(); }
    T.mat.dispose();
  },
  // which of his clips play, how much of each, and how far along; and how much of him moves on his own (wo) and his arms (wa)
  choose(R, a, J, dt) {
    const st = R.st, cy = Math.cos(st.vy || 0), sy = Math.sin(st.vy || 0);
    const lx = a.vel.x * cy - a.vel.z * sy, lz = a.vel.x * sy + a.vel.z * cy, sp = Math.hypot(lx, lz);
    const ground = a.alive && a.state === 'ground' && !a.emote && !(a.mantleT > 0) && !a.crawl && !a.inWater && !a.longJ && !(a.winQ > 0) && !(st.landT > 0) && !((st.leap || 0) > 0.01) && (a.crouchK || 0) < 0.05 && !R.bunny;
    const own = !a.alive || ground, sc = R.root.scale.x || 1, k = this.k, T = {};
    let yaw = 0;
    if (!a.alive) {
      if (!J.dead) { J.dead = true; J.t['Death 02'] = 0; for (const n in J.w) J.w[n] = 0; }   // (straight into the fall)
      T['Death 02'] = 1;
    } else {
      J.dead = false;
      if (!a.onGround) { T.Jump = 1; J.air += dt; }
      else {
        if (J.air > 0.3 && sp < 3.5) { J.land = 0.5; J.t['Jump Land'] = 0.04; }   // a landing from a real jump: the knees soak it up
        J.air = 0;
        let loco = {};
        if (sp < 0.5) loco[R.gun.visible ? 'Pistol Idle' : 'Idle'] = 1;
        else {
          let ang = Math.atan2(lx, lz) * 180 / Math.PI;
          const back = J.back = J.back ? Math.abs(ang) > 100 : Math.abs(ang) > 125;
          const walkK = clamp((3.4 - sp) / 0.8, 0, 1);   // walking below 2.6 m/s, jogging above 3.4, both between
          if (walkK > 0) {   // walking: forward or back, the hips turned toward the way he goes (like everyone's legs)
            loco[back ? 'Walk Backward' : 'Walk'] = walkK;
            const a2 = back ? Math.atan2(Math.sin((ang - 180) * Math.PI / 180), Math.cos((ang - 180) * Math.PI / 180)) : ang * Math.PI / 180;
            yaw = clamp(a2, -0.7, 0.7) * walkK;
          }
          if (walkK < 1) {   // jogging: the two jogs either side of the way he goes, or the sprint going forward fast
            for (let j = 0; j < 8; j++) {
              const [n0, a0] = RL_JOG[j], [n1] = RL_JOG[(j + 1) % 8], d = ((ang - a0) % 360 + 360) % 360;
              if (d <= 45) { const u = d / 45; loco[n0] = (loco[n0] || 0) + (1 - u) * (1 - walkK); loco[n1] = (loco[n1] || 0) + u * (1 - walkK); break; }
            }
            J.sprK += (((a.sprinting || sp > 7.6) && Math.abs(ang) < 50 ? 1 : 0) - J.sprK) * Math.min(1, dt * 8);
            if (J.sprK > 0.001) { for (const n in loco) if (n !== 'Walk' && n !== 'Walk Backward') loco[n] *= 1 - J.sprK; loco.Sprint = J.sprK * (1 - walkK); }
          }
        }
        if (J.land > 0) { const lw = Math.min(1, J.land / 0.15); for (const n in loco) loco[n] *= 1 - lw; loco['Jump Land'] = lw; J.land -= dt; }
        Object.assign(T, loco);
      }
    }
    // the walks, jogs and sprint share one step cycle, at the pace that matches how fast he really goes
    let cyc = 0, lw = 0;
    for (const n of RL_LOCO) { const w = T[n] || 0; if (!w || !this.clips[n]) continue; const v = (this.speeds[n] || 3) * (RL_STRIDE[n] || 1) * k * sc; cyc += w * clamp(sp / v, 0.55, 1.9) / this.clips[n].dur; lw += w; }
    if (lw > 0) J.ph = (J.ph + dt * cyc / lw) % 1;
    for (const n of RL_LOCO) if (this.clips[n]) J.t[n] = J.ph * this.clips[n].dur;
    for (const [n, r, once] of [['Idle', 1], ['Pistol Idle', 1], ['Jump', 1], ['Jump Land', 1.3, 1], ['Death 02', 1.2, 1]]) {
      const c = this.clips[n]; if (!c || !(T[n] || J.w[n])) continue;
      const t = (J.t[n] || 0) + dt * r; J.t[n] = once ? Math.min(t, c.dur) : t % c.dur;
    }
    // ease each clip toward where it should be, and how much of him follows his own clips
    const fade = Math.min(1, dt * 11);
    for (const n in this.clips) { const w = J.w[n] || 0, t = T[n] || 0; if (w || t) { const x = w + (t - w) * fade; J.w[n] = x < 1e-3 && !t ? 0 : x; } }
    J.wo += ((own ? 1 : 0) - J.wo) * Math.min(1, dt * 10);
    const armsOwn = own && (!a.alive || (!R.gun.visible && !R.held.visible && !(st.pickT > 0)));
    J.wa += ((armsOwn ? 1 : 0) - J.wa) * Math.min(1, dt * (armsOwn ? 8 : 16));
    J.yaw += (yaw - J.yaw) * Math.min(1, dt * 7);
    if (!a.alive) J.wa = J.wo = Math.max(J.wo, 0.999);
  },
  // his own pose from the clips: every bone's turn on its parent (and the hips' place), each clip by its weight
  sample(J) {
    const N = this.N, lq = J.lq || (J.lq = this.rq.map(q => q.clone())), lp = J.lp || (J.lp = new THREE.Vector3()), acc = J.acc || (J.acc = new Float32Array(N * 4));
    let tot = 0; for (const n in J.w) tot += J.w[n];
    if (tot < 1e-4) { for (let i = 0; i < N; i++) lq[i].copy(this.rq[i]); lp.copy(this.rp[this.hips]); return; }
    acc.fill(0); lp.set(0, 0, 0);
    for (const n in J.w) {
      const w = J.w[n] / tot, c = this.clips[n]; if (w < 1e-3 || !c) continue;
      const t = J.t[n] || 0;
      for (let i = 0; i < N; i++) {
        const ip = c.q[i]; let x, y, z, ww;
        if (ip) { const r = ip.evaluate(t); x = r[0]; y = r[1]; z = r[2]; ww = r[3]; } else { const q = this.rq[i]; x = q.x; y = q.y; z = q.z; ww = q.w; }
        const o = i * 4, f = acc[o] * x + acc[o + 1] * y + acc[o + 2] * z + acc[o + 3] * ww < 0 ? -w : w;   // (both on the same side)
        acc[o] += x * f; acc[o + 1] += y * f; acc[o + 2] += z * f; acc[o + 3] += ww * f;
      }
      const hp = c.p[this.hips]; if (hp) { const r = hp.evaluate(t); lp.x += r[0] * w; lp.y += r[1] * w; lp.z += r[2] * w; } else lp.addScaledVector(this.rp[this.hips], w);
    }
    for (let i = 0; i < N; i++) { const o = i * 4; lq[i].set(acc[o], acc[o + 1], acc[o + 2], acc[o + 3]).normalize(); }
  },
  // every bone: the normal body's way (its turn, arms and legs reaching for its hands and feet) and his own clips' way,
  // mixed by how much of him follows his own clips
  blend(R, a, J) {
    const P = J.P, Q = J.Q, B = R.B, gp = {}, gq = {}, st = R.st, pitch = a.pitch || 0;
    R.body.updateMatrixWorld(true); _jzM2.copy(R.body.matrixWorld).invert();
    const g = n => { if (!gp[n]) { _jzM.multiplyMatrices(_jzM2, B[n].matrixWorld).decompose(gp[n] = new THREE.Vector3(), gq[n] = new THREE.Quaternion(), _jzS); } return n; };
    if (J.wo > 0) this.sample(J);
    for (const i of this.order) {
      const d = this.D[i], p = this.par[i], w = J.wo * (this.isArm[i] ? J.wa : 1);
      // where it sits: on its parent (an arm's length eases from the stretch back to his own as his run takes over)
      if (p < 0 || i === this.hips) {
        if (w < 1) { g('pelvis'); _rlV.copy(this.P[i]).add(_rlV2.subVectors(gp.pelvis, this.gP.pelvis)); }
        if (w > 0) _rlV3.copy(J.lp).multiplyScalar(this.k);
        P[i].copy(w <= 0 ? _rlV : w >= 1 ? _rlV3 : _rlV.lerp(_rlV3, w));
      } else {
        const sb = this.strBy[i], f = sb != null ? (1 + (this.strS[sb] - 1) * (1 - J.wo * J.wa)) / this.strS[sb] : 1;
        P[i].copy(this.off[i]).multiplyScalar(f).applyQuaternion(Q[p]).add(P[p]);
      }
      // the normal body's way
      if (w < 1) {
        if (d) { g(d.bone); _rlQ.multiplyQuaternions(gq[d.bone], d.q); } else if (p < 0) _rlQ.copy(this.Q[i]); else _rlQ.multiplyQuaternions(Q[p], this.E[i]);
        const Lu = this.byU[i], Ll = this.byL[i];
        if (Lu) {   // arms and legs reach for the normal body's hands and feet (as JuiceModel.pose)
          g(Lu.end); g(Lu.pole);
          const H = _rlV3.copy(gp[Lu.end]); if (Lu.leg) H.add(this.footOff[this.names[Lu.e]]);
          const S = P[i], toH = _rlV.subVectors(H, S), dist = toH.length();
          if (dist > 1e-4) {
            const n = toH.divideScalar(dist), d2 = Math.min(dist, Lu.a + Lu.b - 1e-4), x = (Lu.a * Lu.a - Lu.b * Lu.b + d2 * d2) / (2 * d2), h = Math.sqrt(Math.max(0, Lu.a * Lu.a - x * x));
            const u = _rlV2.subVectors(gp[Lu.pole], S); u.addScaledVector(n, -u.dot(n));
            if (u.lengthSq() < 1e-8) u.set(0, 0, Lu.leg ? 1 : -1).addScaledVector(n, -n.z);
            u.normalize();
            const E = J['e' + Lu.l] || (J['e' + Lu.l] = new THREE.Vector3()); E.copy(S).addScaledVector(n, x).addScaledVector(u, h);
            (J['h' + Lu.l] || (J['h' + Lu.l] = new THREE.Vector3())).copy(S).addScaledVector(n, d2);
            const cur = _rlV.copy(this.off[Lu.l]).applyQuaternion(_rlQ).normalize(), want = _rlV2.subVectors(E, S).normalize();
            _rlQ.premultiply(_rlQ3.setFromUnitVectors(cur, want));
          }
        } else if (Ll && J['h' + i]) {
          const cur = _rlV.copy(this.off[Ll.e]).applyQuaternion(_rlQ).normalize(), want = _rlV2.subVectors(J['h' + i], P[i]).normalize();
          _rlQ.premultiply(_rlQ3.setFromUnitVectors(cur, want));
        }
      }
      // his own clips' way: the clip's turn on the parent as it is now
      if (w > 0) {
        if (p < 0) _rlQ2.copy(J.lq[i]); else _rlQ2.multiplyQuaternions(Q[p], J.lq[i]);
        if (i === this.hips && J.yaw) _rlQ2.premultiply(_rlQ3.setFromAxisAngle(_rlY, J.yaw));   // walking sideways: the hips turn toward it
        // his arms hang a little further forward than the clips put them (they were made on a body without his puffer
        // jacket, and on him they hung behind his sides): the shoulders come forward and the upper arms swing forward
        const sh = i === this.idx.LeftShoulder ? 1 : i === this.idx.RightShoulder ? -1 : 0, ua = i === this.idx.LeftArm || i === this.idx.RightArm;
        if ((sh && this.shFwd) || (ua && this.armFwd)) {
          _rlQ3.copy(this.Q[this.idx.Spine2]).invert().premultiply(Q[this.idx.Spine2]);   // (the chest's turn from how it was made)
          _rlV.copy(sh ? _rlY : _rlX).applyQuaternion(_rlQ3);
          _rlQ2.premultiply(_rlQ3.setFromAxisAngle(_rlV, sh ? -sh * this.shFwd : -this.armFwd));
        }
        if (this.spine.includes(i)) {   // the chest follows the aim (with a gun) and leans back into the walk's hip turn, as everyone's does
          const ang = -pitch * 0.33 * (st.aim || 0); if (ang) _rlQ2.premultiply(_rlQ3.setFromAxisAngle(_rlX, ang));
          if (J.yaw) _rlQ2.premultiply(_rlQ3.setFromAxisAngle(_rlY, -J.yaw / 3));
        }
        if (i === this.neck && a.alive) { const ang = -pitch * 0.45 * (1 - (st.aim || 0)); if (ang) _rlQ2.premultiply(_rlQ3.setFromAxisAngle(_rlX, ang)); }   // looking up and down
      }
      if (w <= 0) Q[i].copy(_rlQ); else if (w >= 1) Q[i].copy(_rlQ2); else Q[i].slerpQuaternions(_rlQ, _rlQ2, w);
    }
    if (a.state === 'sky' && a.alive) this.flutter(R, a, J);
    // his run keeps him near the ground: its clips bound high (the hips rise and fall about a quarter of a metre and both
    // feet leave the ground for half of each stride, like a jump on the moon), so while he runs his lowest foot is held
    // down by most of how far it would lift (a little of the hop stays)
    let lw = 0, tw = 0; for (const n in J.w) { tw += J.w[n]; if (RL_LOCO.includes(n)) lw += J.w[n]; }
    const keep = lw > 0 && tw > 0 ? J.wo * lw / tw : 0;
    if (keep > 0.001) {
      let lo = Infinity; for (const f of this.feet) lo = Math.min(lo, P[f].y);
      const drop = Math.max(0, lo - this.footY) * this.hopKeep * keep;
      if (drop > 0) for (let i = 0; i < this.N; i++) P[i].y -= drop;
    }
    // onto the bones (the stretched arm bones carry their stretch in their matrix)
    const ws = 1 - J.wo * J.wa, k = this.k;
    for (let i = 0; i < this.N; i++) {
      const b = J.bones[i], s = this.strS[i];
      if (s) {
        const e = 1 + (s - 1) * ws - 1, dd = this.strD[i], m = _rlM2;
        m.set(k * (1 + e * dd.x * dd.x), k * e * dd.x * dd.y, k * e * dd.x * dd.z, 0, k * e * dd.y * dd.x, k * (1 + e * dd.y * dd.y), k * e * dd.y * dd.z, 0,
              k * e * dd.z * dd.x, k * e * dd.z * dd.y, k * (1 + e * dd.z * dd.z), 0, 0, 0, 0, 1);
        b.matrixAutoUpdate = false; b.matrix.makeRotationFromQuaternion(Q[i]).multiply(m).setPosition(P[i]);
      } else if (this.stretch[i]) { b.matrixAutoUpdate = false; b.matrix.makeRotationFromQuaternion(Q[i]).multiply(this.stretch[i]).setPosition(P[i]); }
      else { b.position.copy(P[i]); b.quaternion.copy(Q[i]); }
    }
  },
  // while his own run swings his right arm, the pickaxe goes with his hand: the hidden normal hand it hangs on is moved
  // to his (put back at the start of the next frame, CharModel.animate, so nothing else ever sees it moved)
  carry(R, J) {
    const w = J.wo * J.wa, i = this.idx.RightHand, hb = R.B.hand_r;
    if (w < 0.01 || !R.pick.visible || i == null || !this.D[i] || !hb || !hb.parent) return;
    R._rlHand = [hb.position.clone(), hb.quaternion.clone(), hb.scale.clone()];
    J.root.updateMatrixWorld(true); hb.updateMatrixWorld(true);
    hb.matrixWorld.decompose(_rlV, _rlQ, _rlS);
    R.body.getWorldQuaternion(_rlQ2); _rlQ2.multiply(Q_RL.copy(J.Q[i])).multiply(_rlQ3.copy(this.D[i].q).invert());   // where the normal hand faces when it holds the same thing he does
    _rlV2.copy(J.P[i]).applyMatrix4(R.body.matrixWorld);
    _rlV.lerp(_rlV2, w); _rlQ.slerp(_rlQ2, w);
    _rlM.compose(_rlV, _rlQ, _rlS); _rlM2.copy(hb.parent.matrixWorld).invert().multiply(_rlM);
    _rlM2.decompose(hb.position, hb.quaternion, hb.scale); hb.updateMatrixWorld(true);
  },
  restoreHand(R) { const h = R._rlHand, hb = R.B.hand_r; R._rlHand = null; if (!h || !hb) return; hb.position.copy(h[0]); hb.quaternion.copy(h[1]); hb.scale.copy(h[2]); },
});
const Q_RL = new THREE.Quaternion();
// Redline is only for the people making FortDay: the owner's account and the admin accounts (the database decides who,
// src/89b_cloudsave.js and src/89e_admin.js). When one of them signs in he goes into their locker for good.
const DevSkins = {
  grant() {
    const d = Profile.d; let n = 0;
    for (const [cat] of COS_CATS) for (const c of COS[cat]) if (c.unlock === 'dev' && !d.owned[cat + ':' + c.id]) { d.owned[cat + ':' + c.id] = true; n++; }
    if (n) { Profile.save(); if (typeof Lobby !== 'undefined' && Lobby.refresh) Lobby.refresh(); }
    return n;
  },
};
