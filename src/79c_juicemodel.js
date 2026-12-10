// =====================================================================
//  Juice Earth's own detailed body (assets/juice_earth.glb, made by tools/juice_model.py).
//  It has its own skeleton, so it rides on top of the normal character: every frame each of its bones copies the
//  turn of the matching bone of the hidden normal body (measured from a rest pose where both point the same way),
//  and its arms and legs reach for where the normal body's hands and feet are, so it holds guns and stands on the
//  ground like everyone else. It is loaded the first time someone wears Juice Earth on a detailed body (your own
//  character and the lobby); bots and far-away players keep the lighter look.
// =====================================================================
const JUICE_URL = 'assets/juice_earth.glb';
const JUICE_MAP = {   // its bones -> the normal body's bones (the rest follow their parent)
  Hips: 'pelvis', Spine: 'spine_01', Spine1: 'spine_02', Spine2: 'spine_03', Neck: 'neck_01', Head: 'head',
  LeftShoulder: 'clavicle_l', LeftArm: 'upperarm_l', LeftForeArm: 'lowerarm_l', LeftHand: 'hand_l',
  RightShoulder: 'clavicle_r', RightArm: 'upperarm_r', RightForeArm: 'lowerarm_r', RightHand: 'hand_r',
  LeftUpLeg: 'thigh_l', LeftLeg: 'calf_l', LeftFoot: 'foot_l', LeftToeBase: 'ball_l',
  RightUpLeg: 'thigh_r', RightLeg: 'calf_r', RightFoot: 'foot_r', RightToeBase: 'ball_r',
};
// bones turned at rest so they point the same way as the normal body's: [its child, the normal bone's child]
const JUICE_ALIGN = {
  Spine: ['Spine1', 'spine_02'], Spine1: ['Spine2', 'spine_03'], Spine2: ['Neck', 'neck_01'], Neck: ['Head', 'head'],
  LeftShoulder: ['LeftArm', 'upperarm_l'], LeftArm: ['LeftForeArm', 'lowerarm_l'], LeftForeArm: ['LeftHand', 'hand_l'], LeftHand: ['LeftHandMiddle1', 'middle_01_l'],
  RightShoulder: ['RightArm', 'upperarm_r'], RightArm: ['RightForeArm', 'lowerarm_r'], RightForeArm: ['RightHand', 'hand_r'], RightHand: ['RightHandMiddle1', 'middle_01_r'],
  LeftUpLeg: ['LeftLeg', 'calf_l'], LeftLeg: ['LeftFoot', 'foot_l'], LeftFoot: ['LeftToeBase', 'ball_l'],
  RightUpLeg: ['RightLeg', 'calf_r'], RightLeg: ['RightFoot', 'foot_r'], RightFoot: ['RightToeBase', 'ball_r'],
};
// two-bone reaches: [upper, lower, end, the normal body's elbow/knee and hand/foot]
const JUICE_LIMBS = [['LeftArm', 'LeftForeArm', 'LeftHand', 'lowerarm_l', 'hand_l'], ['RightArm', 'RightForeArm', 'RightHand', 'lowerarm_r', 'hand_r'],
  ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'calf_l', 'foot_l'], ['RightUpLeg', 'RightLeg', 'RightFoot', 'calf_r', 'foot_r']];
const JUICE_HEIGHT = 1.86;
const JUICE_NO_DRAW = new THREE.MeshBasicMaterial({ visible: false });
const _jzM = new THREE.Matrix4(), _jzM2 = new THREE.Matrix4(), _jzV = new THREE.Vector3(), _jzV2 = new THREE.Vector3(), _jzV3 = new THREE.Vector3(), _jzS = new THREE.Vector3();
const _jzQ = new THREE.Quaternion(), _jzQ2 = new THREE.Quaternion();
const JuiceModel = {
  state: 'idle', geos: [], N: 0, names: [], par: [], order: [], inv: [], k: 1,
  // the same code also puts Maria's body on the boss (src/79d_mariamodel.js): it changes these
  key: 'juice', url: JUICE_URL, height: JUICE_HEIGHT, label: 'Juice Earth', map: null,
  load() {
    if (this.state !== 'idle' || !THREE.GLTFLoader) return;
    this.state = 'loading';
    const done = g => { try { this.prepare(g); this.state = 'ready'; } catch (e) { this.state = 'failed'; console.warn(this.label + ' model unavailable', e); } };
    const fail = e => { this.state = 'failed'; console.warn(this.label + ' model failed to load', e); };
    // hosts that won't serve .glb files get the same model as base64 text (JUICE_URL + '.txt')
    const asText = () => fetch(this.url + '.txt').then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).then(t => {
      const bin = atob(t.trim()), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      new THREE.GLTFLoader().parse(u8.buffer, '', done, fail);
    }).catch(fail);
    new THREE.GLTFLoader().load(this.url, done, undefined, asText);
  },
  prepare(g) {
    const meshes = []; g.scene.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
    if (!meshes.length) throw new Error('no skinned mesh');
    const sk = meshes[0].skeleton, bones = sk.bones, N = this.N = bones.length;
    const al = this.alias; this.names = bones.map(b => { const n = b.name.replace(/^mixamorig:?/, ''); return (al && al[n]) || n; });   // (a body with other bone names says which is which)
    this.inv = sk.boneInverses.map(m => m.clone());
    this.par = bones.map(b => bones.indexOf(b.parent));
    const idx = {}; this.names.forEach((n, i) => { idx[n] = i; }); this.idx = idx;
    const seen = new Uint8Array(N), order = [], visit = i => { if (seen[i]) return; if (this.par[i] >= 0) visit(this.par[i]); seen[i] = 1; order.push(i); };
    for (let i = 0; i < N; i++) visit(i); this.order = order;
    this.geos = meshes.map(m => m.geometry);
    const mp = meshes[0].material && meshes[0].material.map; if (mp) { mp.encoding = THREE.LinearEncoding; this.map = mp; }   // a textured model (Maria)
    // where each bone sits when the model was made (its height runs 0..1)
    const P = [], Q = [];
    for (let i = 0; i < N; i++) { _jzM.copy(this.inv[i]).invert().decompose(_jzV, _jzQ, _jzS); P.push(_jzV.clone()); Q.push(_jzQ.clone()); }
    let top = 0; for (const p of P) top = Math.max(top, p.y);
    this.k = this.height / Math.max(0.5, top);
    const B0 = P.map(p => p.clone()), Q0 = Q.map(q => q.clone());   // as made, before turning
    for (const p of P) p.multiplyScalar(this.k);
    // the normal body at rest (the shape every animation is measured from)
    const T = CharModel.restRig('average'); T.root.updateMatrixWorld(true);
    const gP = {}, gQ = {};
    for (const n in T.B) { T.B[n].matrixWorld.decompose(_jzV, _jzQ, _jzS); gP[n] = _jzV.clone(); gQ[n] = _jzQ.clone(); }
    this.gP = gP;
    // turn its bones (parent first) so each points the same way as the matching normal bone
    const kids = Array.from({ length: N }, () => []); for (let i = 0; i < N; i++) if (this.par[i] >= 0) kids[this.par[i]].push(i);
    const below = i => { const out = [i]; for (let s = 0; s < out.length; s++) out.push(...kids[out[s]]); return out; };
    for (const i of order) {
      const al = JUICE_ALIGN[this.names[i]], gn = JUICE_MAP[this.names[i]]; if (!al || !gP[gn] || !gP[al[1]] || idx[al[0]] == null || (this.ownSpine && this.ownSpine.includes(this.names[i]))) continue;
      const a = _jzV.subVectors(P[idx[al[0]]], P[i]).normalize(), b = _jzV2.subVectors(gP[al[1]], gP[gn]).normalize();
      const s = _jzQ.setFromUnitVectors(a, b);
      for (const d of below(i)) { if (d !== i) P[d].sub(P[i]).applyQuaternion(s).add(P[i]); Q[d].premultiply(s); }
    }
    // a body whose toe bones sit higher or lower in the boot than the normal body's would have its boots tipped toes-up by
    // that lining up: it keeps its feet (and toes) turned as they were made, flat on the ground, in the same place on the leg
    if (this.ownFeet) for (const n of ['LeftFoot', 'RightFoot']) {
      const i = idx[n]; if (i == null) continue; const c = Q0[i].clone().multiply(Q[i].clone().invert());
      for (const d of below(i)) { if (d !== i) P[d].sub(P[i]).applyQuaternion(c).add(P[i]); Q[d].premultiply(c); }
    }
    this.P = P; this.Q = Q;
    // what each bone keeps: mapped bones keep their turn relative to the normal bone, the others keep their place on the parent
    // (a body that keeps its own straight back measures its back, neck and head from the normal body standing in its idle:
    //  at rest the normal neck is bent forward and to one side, and straightening that bend would tip their heads over)
    const ref = this.ownSpine ? this.idleRef(T) : null;
    this.D = []; this.off = []; this.E = [];
    for (let i = 0; i < N; i++) {
      const gn = JUICE_MAP[this.names[i]], p = this.par[i], g0 = ref && ref[gn] || gQ[gn];
      this.D[i] = gn && gQ[gn] ? { bone: gn, q: g0.clone().invert().multiply(Q[i]) } : null;
      if (p >= 0) { const qi = Q[p].clone().invert(); this.off[i] = P[i].clone().sub(P[p]).applyQuaternion(qi); this.E[i] = qi.multiply(Q[i]); }
    }
    this.hips = idx.Hips; this.footOff = {};
    for (const L of JUICE_LIMBS) this.footOff[L[2]] = P[idx[L[2]]].clone().sub(gP[L[4]]);
    this.limbs = JUICE_LIMBS.map(L => ({ u: idx[L[0]], l: idx[L[1]], e: idx[L[2]], pole: L[3], end: L[4], leg: /Leg/.test(L[0]), a: P[idx[L[1]]].distanceTo(P[idx[L[0]]]), b: P[idx[L[2]]].distanceTo(P[idx[L[1]]]) }));
    // its arms are a little shorter than the normal body's: stretch them along their length so both hands still reach the gun
    this.stretch = [];
    for (const L of this.limbs) {
      if (L.leg) continue;
      const ga = gP[L.pole].distanceTo(gP[JUICE_MAP[this.names[L.u]]]), gb = gP[L.end].distanceTo(gP[L.pole]), s = clamp((ga + gb) / (L.a + L.b), 1, 1.25);
      L.a *= s; L.b *= s; this.off[L.l].multiplyScalar(s); this.off[L.e].multiplyScalar(s);
      for (const [i, c] of [[L.u, L.l], [L.l, L.e]]) {   // stretch along the bone as it was made (the model's own bones are not turned)
        const d = _jzV.copy(B0[c]).sub(B0[i]).normalize(), m = new THREE.Matrix4(), k = this.k;
        m.set(k * (1 + (s - 1) * d.x * d.x), k * (s - 1) * d.x * d.y, k * (s - 1) * d.x * d.z, 0,
              k * (s - 1) * d.y * d.x, k * (1 + (s - 1) * d.y * d.y), k * (s - 1) * d.y * d.z, 0,
              k * (s - 1) * d.z * d.x, k * (s - 1) * d.z * d.y, k * (1 + (s - 1) * d.z * d.z), 0, 0, 0, 0, 1);
        this.stretch[i] = m;
      }
    }
    this.byU = {}; this.byL = {}; for (const L of this.limbs) { this.byU[L.u] = L; this.byL[L.l] = L; }
  },
  // how the normal body's back, neck and head turn when it stands in its idle (averaged over the clip), measured once
  idleRef(T) {
    if (JuiceModel._idle !== undefined) return JuiceModel._idle;
    const c = CharModel.clips.Idle_A; if (!c || !T.mixer) return (JuiceModel._idle = null);
    const keep = []; T.root.traverse(o => keep.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]));
    const mx = new THREE.AnimationMixer(T.mixer.getRoot()), acts = [mx.clipAction(c.L), mx.clipAction(c.U)], names = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'], sum = {};
    acts.forEach(x => x.play());
    for (let k = 0; k < 8; k++) {
      acts.forEach(x => { x.time = k / 8 * c.dur; }); mx.update(0); T.root.updateMatrixWorld(true);
      for (const n of names) {
        T.B[n].matrixWorld.decompose(_jzV, _jzQ, _jzS); const s = sum[n] || (sum[n] = new THREE.Vector4());
        const f = s.x * _jzQ.x + s.y * _jzQ.y + s.z * _jzQ.z + s.w * _jzQ.w < 0 ? -1 : 1;
        s.x += f * _jzQ.x; s.y += f * _jzQ.y; s.z += f * _jzQ.z; s.w += f * _jzQ.w;
      }
    }
    mx.stopAllAction(); mx.uncacheRoot(mx.getRoot());
    for (const [o, p, q, s] of keep) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); }
    T.root.updateMatrixWorld(true);
    const out = {}; for (const n of names) { const s = sum[n].normalize(); out[n] = new THREE.Quaternion(s.x, s.y, s.z, s.w); }
    return (JuiceModel._idle = out);
  },
  wanted(R) { return !R.lite && (R.outfitId === 'nova' || R.outfitId === 'novax' || R.outfitId === 'moonwalk'); },
  // which colours the body wears: '' as made, 'x' the Holiday Edition (Christmas Takeover)
  variant(R) { return R.outfitId === 'novax' ? 'x' : R.outfitId === 'moonwalk' ? 'm' : ''; },
  geosFor(v) {
    if (!v) return this.geos;
    if (v === 'm') {   // his own hair instead of the dreads (the mesh that sits only on top of the head)
      if (!this._gm) this._gm = this.geos.filter(g => { if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; return !(b.min.y > 0.84 && b.max.y > 0.98 && g.attributes.position.count > 2000); }).map(g => this.moonwalker(g));
      return this._gm;
    }
    if (!this._gx) this._gx = this.geos.map(g => this.holiday(g));
    return this._gx;
  },
  // The Moonwalker: the jacket becomes black sequins with long sleeves to the wrist, the undershirt (and the chain over
  // it) a silver sequined shirt, the left hand a white sequined glove, the boots black loafers with white socks above
  // them. Sequins are single vertices picked out brighter, so the jacket and shirt glitter. Only the colours change.
  moonwalker(g) {
    const c = g.attributes.color, p = g.attributes.position; if (!c || !p) return g;
    const n = new THREE.BufferGeometry(); for (const k in g.attributes) n.setAttribute(k, g.attributes[k]); n.setIndex(g.index); n.groups = g.groups; n.boundingSphere = g.boundingSphere;
    const A = new Uint8Array(c.array), is = (i, r, gg, b) => A[i] === r && A[i + 1] === gg && A[i + 2] === b, rnd = seededRand(1958);
    const set = (i, r, gg, b) => { A[i] = r; A[i + 1] = gg; A[i + 2] = b; };
    const jacket = i => { const q = rnd(); if (q < 0.07) set(i, 96, 98, 108); else if (q < 0.16) set(i, 40, 40, 46); else set(i, 13, 13, 16); };
    const silver = i => { const q = rnd(); if (q < 0.12) set(i, 232, 235, 242); else if (q < 0.24) set(i, 128, 132, 142); else set(i, 166, 170, 180); };
    const glove = i => { const q = rnd(); if (q < 0.25) set(i, 255, 255, 255); else if (q < 0.4) set(i, 196, 198, 206); else set(i, 236, 237, 241); };
    let body = false; for (let i = 0; i < A.length; i += 3) if (is(i, 27, 27, 30)) { body = true; break; }
    for (let v = 0, i = 0; v < c.count; v++, i += 3) {
      const x = p.getX(v), y = p.getY(v), ax = Math.abs(x);
      if (is(i, 27, 27, 30)) jacket(i);                                                     // jacket
      else if (is(i, 244, 243, 239)) { if (ax > 0.105) jacket(i); else silver(i); }        // undershirt: its short sleeves go under the jacket's
      else if (body && is(i, 210, 214, 220)) { if (y > 0.5) silver(i); else set(i, 14, 14, 17); }   // the chain blends into the shirt, the wallet chain into the trousers
      else if (body && is(i, 138, 86, 52)) {                                                // arms: sleeves to the wrist, a shirt cuff, then the hands
        if (y > 0.634 || ax < 0.25) jacket(i); else if (y > 0.622) silver(i); else if (x > 0) glove(i); else set(i, 172, 118, 84);
      }
      else if (!body && is(i, 138, 86, 52)) set(i, 172, 118, 84);                          // his face: a lighter skin tone than Juice Earth's
      else if (!body && is(i, 90, 51, 34)) set(i, 132, 74, 64);                            // lips
      else if (!body && (is(i, 22, 16, 12) || is(i, 26, 18, 12))) set(i, 10, 8, 7);       // hairline and brows: jet black
      else if (body && is(i, 29, 29, 32)) set(i, 14, 14, 17);                              // trousers
      else if (body && (is(i, 18, 18, 20) || is(i, 58, 58, 62))) { if (y > 0.074) set(i, 14, 14, 17); else if (y > 0.05) set(i, 238, 238, 240); else set(i, 8, 8, 10); }   // trouser hems, white socks, loafers
    }
    n.setAttribute('color', new THREE.BufferAttribute(A, 3, true)); return n;
  },
  // The Moonwalker's hair: glossy black jheri curls. Small round curls cover the top of the head with some volume,
  // fall around the sides and the back to the jaw, and a few hang over the forehead; the face stays clear. It is made
  // in the model's own units (height 0..1) and rides the Head bone.
  curls() {
    if (this._curls) return this._curls;
    const rnd = seededRand(1979), pos = [], nor = [], hb = this.idx.Head || 0;
    const ball = new THREE.IcosahedronGeometry(1, 1), bp = ball.attributes.position;
    const curl = (x, y, z, r) => {
      const sx = r * (0.85 + rnd() * 0.3), sy = r * (0.9 + rnd() * 0.35), sz = r * (0.85 + rnd() * 0.3);
      for (let i = 0; i < bp.count; i++) { const a = bp.getX(i), b = bp.getY(i), c = bp.getZ(i); pos.push(x + a * sx, y + b * sy, z + c * sz); const l = Math.hypot(a / sx, b / sy, c / sz) || 1; nor.push(a / sx / l, b / sy / l, c / sz / l); }
    };
    const C = [0, 0.893, -0.006];   // the middle of his head
    // the top and the crown: an even shell over the scalp, a little fuller on top
    for (let i = 0; i < 520; i++) {
      const u = rnd() * 2 - 1, th = rnd() * TAU, s = Math.sqrt(1 - u * u), dx = s * Math.cos(th), dy = u, dz = s * Math.sin(th);
      if (dy < -0.05) continue;
      if (dz > 0.25 && dy < 0.55) continue;                                // the forehead and the face
      const ry = 0.066 + 0.012 * Math.max(0, dy), r = 1 + rnd() * 0.08;
      curl(C[0] + dx * 0.061 * r, C[1] + dy * ry * r, C[2] + dz * 0.066 * r, 0.0105 + rnd() * 0.004);
    }
    // the sides and the back, falling to the jaw and a little wider at the ends
    for (let i = 0; i < 620; i++) {
      const th = rnd() * TAU, t = rnd(), y = 0.905 - t * 0.085, dx = Math.sin(th), dz = Math.cos(th);
      if (dz > 0.3) continue;                                              // in front of the ears: keep the face clear
      const out = 1 + t * 0.12 + rnd() * 0.06;
      curl(dx * 0.062 * out, y, -0.006 + dz * 0.068 * out, 0.0105 + rnd() * 0.005);
    }
    // a few loose curls over the forehead
    for (let i = 0; i < 9; i++) curl((rnd() - 0.5) * 0.06, 0.93 + rnd() * 0.012, 0.047 + rnd() * 0.008, 0.009 + rnd() * 0.003);
    const g = new THREE.BufferGeometry(), n = pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = hb; sw[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    ball.dispose();
    return (this._curls = g);
  },
  // the Holiday Edition: the jacket turns into a red coat with long sleeves down to the watch, and the white
  // undershirt into a grey knit sweater. Only the colours change; the shape and the bones are the same.
  holiday(g) {
    const c = g.attributes.color, p = g.attributes.position; if (!c || !p) return g;
    const n = new THREE.BufferGeometry(); for (const k in g.attributes) n.setAttribute(k, g.attributes[k]); n.setIndex(g.index); n.groups = g.groups; n.boundingSphere = g.boundingSphere;
    const A = new Uint8Array(c.array), hx = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255], is = (i, r, gg, b) => A[i] === r && A[i + 1] === gg && A[i + 2] === b;
    const coat = hx(XMAS_JUICE.coat), cuff = hx(XMAS_JUICE.cuff), knit = hx(XMAS_JUICE.knit);
    let body = false; for (let i = 0; i < A.length; i += 3) if (is(i, 27, 27, 30)) { body = true; break; }
    for (let v = 0, i = 0; v < c.count; v++, i += 3) {
      let to = null;
      if (is(i, 27, 27, 30)) to = coat;                                  // jacket
      else if (is(i, 244, 243, 239)) to = Math.abs(p.getX(v)) > 0.105 ? coat : knit;   // undershirt: its short sleeves go under the coat's
      else if (body && is(i, 138, 86, 52)) { const ax = Math.abs(p.getX(v)), y = p.getY(v); to = y > 0.634 || ax < 0.25 ? coat : y > 0.622 ? cuff : null; }   // arms, down to just above the watch
      if (to) { A[i] = to[0]; A[i + 1] = to[1]; A[i + 2] = to[2]; }
    }
    n.setAttribute('color', new THREE.BufferAttribute(A, 3, true)); return n;
  },
  // every frame, after the normal body has been posed
  sync(R, a) {
    const want = this.wanted(R);
    if (!want) { if (R[this.key]) this.detach(R); return; }
    if (this.state === 'idle') this.load();
    if (this.state !== 'ready') return;
    if (R[this.key] && R[this.key].v !== this.variant(R)) this.detach(R);   // changed between Juice Earth and its Holiday Edition
    if (!R[this.key]) this.attach(R);
    this.pose(R, a);
  },
  attach(R) {
    const root = new THREE.Group(), bones = [];
    for (let i = 0; i < this.N; i++) { const b = new THREE.Bone(); b.scale.setScalar(this.k); root.add(b); bones.push(b); }
    const skel = new THREE.Skeleton(bones, this.inv), mat = this.map ? new THREE.MeshLambertMaterial({ map: this.map, skinning: true }) : new THREE.MeshLambertMaterial({ vertexColors: true, skinning: true });
    const v = this.variant(R), meshes = this.geosFor(v).map(geo => { const m = new THREE.SkinnedMesh(geo, mat); m.bind(skel, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = true; root.add(m); return m; });
    let hairMat = null;
    if (v === 'm') { hairMat = new THREE.MeshPhongMaterial({ color: 0x0d0b0a, specular: 0x34343a, shininess: 28, skinning: true }); const h = new THREE.SkinnedMesh(this.curls(), hairMat); h.bind(skel, new THREE.Matrix4()); h.frustumCulled = false; h.castShadow = true; root.add(h); meshes.push(h); }
    R.body.add(root);
    R[this.key] = { v, root, bones, meshes, mat, hairMat, P: Array.from({ length: this.N }, () => new THREE.Vector3()), Q: Array.from({ length: this.N }, () => new THREE.Quaternion()) };
    this.hideNormal(R, true);
  },
  detach(R) { R.body.remove(R[this.key].root); R[this.key].mat.dispose(); if (R[this.key].hairMat) R[this.key].hairMat.dispose(); R[this.key] = null; this.hideNormal(R, false); },
  // the normal body and everything worn on it go away while the detailed body is on (the backpack stays)
  hideNormal(R, off) {
    // (the normal body can't simply be hidden: its bones carry the backpack, so it gets a material that draws nothing)
    if (off) { if (!R._preJuice) R._preJuice = R.mesh.material; R.mesh.material = R.shirt.material = JUICE_NO_DRAW; }
    else if (R._preJuice) { if (R.mesh.material === JUICE_NO_DRAW) R.mesh.material = R.shirt.material = R._preJuice; R._preJuice = null; }   // (a pooled body may have been dressed again meanwhile)
    for (const c of R.mHead.children) c.visible = !off;
    if (R.lite) { R.face.visible = !off && !R.kit; R.pack.visible = !off; }   // nearby bots' lighter body: its face and backpack
    const pack = R.torsoKit && R.torsoKit.userData.pack;
    if (R.torsoKit) for (const c of R.torsoKit.children) { let keep = false; for (let p = pack; p; p = p.parent) if (p === c) keep = true; c.visible = !off || keep; }
    for (const m of [R.chain, R.backPrint, ...(R.cargo || [])]) if (m) m.visible = !off;
  },
  pose(R, a) {
    const J = R[this.key], P = J.P, Q = J.Q, B = R.B, gp = {}, gq = {};
    R.body.updateMatrixWorld(true);
    _jzM2.copy(R.body.matrixWorld).invert();
    const g = n => { if (!gp[n]) { _jzM.multiplyMatrices(_jzM2, B[n].matrixWorld).decompose(gp[n] = new THREE.Vector3(), gq[n] = new THREE.Quaternion(), _jzS); } return n; };
    for (const i of this.order) {
      const d = this.D[i], p = this.par[i];
      if (d) { g(d.bone); Q[i].multiplyQuaternions(gq[d.bone], d.q); } else if (p < 0) Q[i].copy(this.Q[i]); else Q[i].multiplyQuaternions(Q[p], this.E[i]);   // (an extra top bone with no match keeps its rest turn)
      if (p < 0 || i === this.hips) { g('pelvis'); P[i].copy(this.P[i]).add(_jzV.subVectors(gp.pelvis, this.gP.pelvis)); }
      else P[i].copy(this.off[i]).applyQuaternion(Q[p]).add(P[p]);
      // arms and legs reach for the normal body's hands and feet
      const Lu = this.byU[i], Ll = this.byL[i];
      if (Lu) {
        g(Lu.end); g(Lu.pole);
        const H = _jzV3.copy(gp[Lu.end]); if (Lu.leg) H.add(this.footOff[this.names[Lu.e]]);
        const S = P[i], toH = _jzV.subVectors(H, S), dist = toH.length(); if (dist < 1e-4) continue;
        const n = toH.divideScalar(dist), d2 = Math.min(dist, Lu.a + Lu.b - 1e-4), x = (Lu.a * Lu.a - Lu.b * Lu.b + d2 * d2) / (2 * d2), h = Math.sqrt(Math.max(0, Lu.a * Lu.a - x * x));
        const u = _jzV2.subVectors(gp[Lu.pole], S); u.addScaledVector(n, -u.dot(n));
        if (u.lengthSq() < 1e-8) u.set(0, 0, Lu.leg ? 1 : -1).addScaledVector(n, -n.z);
        u.normalize();
        const E = J['e' + Lu.l] || (J['e' + Lu.l] = new THREE.Vector3()); E.copy(S).addScaledVector(n, x).addScaledVector(u, h);
        (J['h' + Lu.l] || (J['h' + Lu.l] = new THREE.Vector3())).copy(S).addScaledVector(n, d2);
        const cur = _jzV.copy(this.off[Lu.l]).applyQuaternion(Q[i]).normalize(), want = _jzV2.subVectors(E, S).normalize();
        Q[i].premultiply(_jzQ.setFromUnitVectors(cur, want));
      } else if (Ll) {
        const cur = _jzV.copy(this.off[Ll.e]).applyQuaternion(Q[i]).normalize(), want = _jzV2.subVectors(J['h' + i], P[i]).normalize();
        Q[i].premultiply(_jzQ.setFromUnitVectors(cur, want));
      }
    }
    for (let i = 0; i < this.N; i++) {
      const b = J.bones[i], m = this.stretch[i];
      if (m) { b.matrixAutoUpdate = false; b.matrix.makeRotationFromQuaternion(Q[i]).multiply(m).setPosition(P[i]); }
      else { b.position.copy(P[i]); b.quaternion.copy(Q[i]); }
    }
    // the red glow while knocked down
    const red = !!(a && a.crawl && a.alive);
    J.mat.emissive.setHex(red ? 0x9a0000 : 0); J.mat.emissiveIntensity = red ? 0.55 + 0.35 * Math.sin(performance.now() / 180) : 1;
  },
};
