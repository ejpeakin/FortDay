// =====================================================================
//  Character model: the uploaded rigged figure, painted per skin and driven by its own animation clips.
//  Accessories (hair, hats, face, chains, backpacks, pickaxes, guns) ride on its bones.
//  Falls back to the procedural rig (buildCharacter) if the model cannot load.
// =====================================================================
// chains on the skinned character: collar = how far down from the top of the collar it sits at the back, low = height
// (model units) of the bottom of the front dip, p = how quickly it drops toward the front, drop = pendant below the dip,
// lift = gap off the shirt, pitch = link spacing, size = link scale
const CHAIN_SKN = { collar: 0.15, low: 1.41, p: 3, drop: 0.9, lift: 0.007, pitch: 0.017, size: 0.7 };
// the big back print on the skinned character (model units): width, height, centre height, only the back (z < zc), gap off the shirt
const BACK_PRINT_SKN = { w: 0.3, h: 0.15, y: 1.3, zc: -0.03, lift: 0.002 };
const CharModel = {
  ready: false, gltf: null, clips: {}, K: 1, mats: new Map(), frames: {},
  // Regions of the body and where each one lives in the 256px skin atlas: [x, y, w, h]
  AT: { torso: [0, 0, 128, 128], hips: [128, 0, 128, 64], head: [128, 128, 128, 64], hand: [160, 64, 32, 32], shoe: [192, 64, 32, 32], neck: [224, 64, 32, 32],
        upper: [0, 128, 128, 32], fore: [0, 160, 128, 32], thigh: [0, 192, 128, 32], calf: [0, 224, 128, 32],
        belt: [128, 96, 128, 16], cuff: [128, 112, 32, 16], sock: [160, 112, 32, 16], boot: [128, 192, 128, 64] },
  UPPER: /^(spine_0[123]|neck_01|head|head_leaf|clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/,
  load() {
    if (typeof CHARACTER_GLB === 'undefined' || !THREE.GLTFLoader || !THREE.SkeletonUtils) return;
    const bin = atob(CHARACTER_GLB), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    new THREE.GLTFLoader().parse(u8.buffer, '', g => {
      try { this.prepare(g); this.ready = true; if (typeof Lobby !== 'undefined' && Lobby.scene) Lobby.rebuild(); }
      catch (e) { console.warn('Character model unavailable, using built-in bodies', e); }
    }, e => console.warn('Character model failed to load', e));
  },
  prepare(g) {
    let mesh = null; g.scene.traverse(o => { if (o.isSkinnedMesh && !mesh) mesh = o; });
    if (!mesh) throw new Error('no skinned mesh');
    const geo = mesh.geometry, P = geo.attributes.position, SI = geo.attributes.skinIndex.array, SW = geo.attributes.skinWeight.array, bones = mesh.skeleton.bones;
    let top = 0; for (let i = 0; i < P.count; i++) top = Math.max(top, P.getY(i));
    this.K = 1.945 / top;   // match the height of the built-in bodies so hit boxes, cameras and gliders still line up
    // ---- repaint: sort every vertex into a body region, then give it a UV inside that region of the atlas.
    // Triangles that straddle two regions get their own copies of the odd vertices so colours never smear across the atlas.
    const AT = this.AT, cl = (v, m = 0.03) => Math.min(1 - m, Math.max(m, v)), ang = (a, b) => (Math.atan2(a, b) / Math.PI + 1) / 2;
    const sym = (x, z) => Math.abs(Math.atan2(x, z)) / Math.PI;   // 0 at the front centre, 1 at the back, same on both sides
    const reg = new Array(P.count), idx = geo.index.array, UV0 = geo.attributes.uv, NRM = geo.attributes.normal, ringV = new Uint8Array(P.count);
    for (let i = 0; i < P.count; i++) {
      let bi = 0, bw = -1; for (let k = 0; k < 4; k++) if (SW[i * 4 + k] > bw) { bw = SW[i * 4 + k]; bi = SI[i * 4 + k]; }
      const n = bones[bi].name, y = P.getY(i);
      reg[i] = n === 'head' || n === 'head_leaf' ? 'head' : n === 'neck_01' ? (y < 1.5 || (y < 1.548 && Math.abs(P.getX(i)) > 0.064) ? 'torso' : 'neck')   // the bottom of the neck and the slope of the shoulders beside it count as chest, so the shirt covers them (no skin poking up through the neckline)
        : /^(spine|clavicle|pelvis)/.test(n) ? (y < 1.0 ? 'hips' : 'torso') : n.startsWith('upperarm') ? 'upper' : n.startsWith('lowerarm') ? 'fore'
        : n.startsWith('thigh') ? 'thigh' : n.startsWith('calf') ? 'calf' : n.startsWith('foot') || n.startsWith('ball') ? 'shoe' : 'hand';
    }
    // The figure is built from separate pieces (pelvis, abdomen, chest+head, limbs) with joint rings between them.
    // Each piece takes one region (except chest+head), and the rings become the belt, cuffs, ankles and neck.
    const par = Int32Array.from({ length: P.count }, (_, i) => i), root = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    for (let t = 0; t < idx.length; t += 3) { const a = root(idx[t]); par[root(idx[t + 1])] = a; par[root(idx[t + 2])] = a; }
    const comps = new Map();
    for (let i = 0; i < P.count; i++) { const c = root(i); let e = comps.get(c); if (!e) comps.set(c, e = { v: [], blue: 0, y: 0, cnt: {} }); e.v.push(i); if (UV0.getX(i) > 0.75) e.blue++; e.y += P.getY(i); e.cnt[reg[i]] = (e.cnt[reg[i]] || 0) + 1; }
    for (const e of comps.values()) {
      const n = e.v.length, my = e.y / n, top = Object.keys(e.cnt).sort((a, b) => e.cnt[b] - e.cnt[a])[0];
      let r = null;
      if (e.blue > n / 2) {
        if (e.cnt.head || e.cnt.neck) r = 'neck';
        else if (top === 'hips' || top === 'torso') r = my > 1.15 ? 'torso' : my > 1.015 ? 'belt' : 'thigh';
        else if (e.cnt.hand && (e.cnt.fore || 0) > 4) r = 'cuff';
        else if (top === 'upper' || top === 'fore') r = 'fore';
        else if (e.cnt.shoe && e.cnt.calf) r = 'sock';
        else if (top === 'calf' || top === 'thigh') r = 'calf';
        else r = top;
      } else if (!e.cnt.head) r = top;
      if (r) for (const i of e.v) reg[i] = r;
      if (e.blue > n / 2) for (const i of e.v) ringV[i] = 1;
    }
    this.shellGeo = this.buildShirt(P, reg, SI, SW, bones, idx);
    this._shellArgs = { P, reg, SI, SW, bones, idx };   // kept to make looser trousers (baggy outfits) on demand
    // other builds (woman, slim, average, heavy): the same rig with a reshaped figure, and clothes measured from that figure
    this.variants = { muscular: { shell: this.shellGeo } };
    for (const name in this.BUILDS) {
      const f = this.shapeOf(this.BUILDS[name]), Pf = new THREE.Float32BufferAttribute(new Float32Array(P.array), 3);
      for (let i = 0; i < P.count; i++) { const q = f(P.getX(i), P.getY(i), P.getZ(i), reg[i]); Pf.setXYZ(i, q[0], q[1], q[2]); }
      // the chest is measured flat and shaped on the shirt afterwards: measuring it would fill it out into a shelf
      const B = this.BUILDS[name];
      if (B.bust) { const f0 = this.shapeOf(Object.assign({}, B, { bust: 0 })); for (let i = 0; i < P.count; i++) { const q = f0(P.getX(i), P.getY(i), P.getZ(i), reg[i]); Pf.setXYZ(i, q[0], q[1], q[2]); } }
      const shell = this.buildShirt(Pf, reg, SI, SW, bones, idx, { bust: B.bust });
      this.variants[name] = { shell };
    }
    // Clothes should not show the mannequin's joint grooves: blend each clothed vertex's normal with its neighbours'
    // (across pieces, never with surfaces facing the other way) so the creases at hips, knees and elbows shade smoothly.
    {
      const CLOTH = new Set(['hips', 'belt', 'thigh', 'calf', 'sock', 'torso', 'upper', 'fore', 'hand', 'cuff']), RAD = 0.032, cell = new Map(), key = (x, y, z) => Math.floor(x / RAD) + ',' + Math.floor(y / RAD) + ',' + Math.floor(z / RAD);
      const list = []; for (let i = 0; i < P.count; i++) if (CLOTH.has(reg[i])) { list.push(i); const k = key(P.getX(i), P.getY(i), P.getZ(i)); (cell.get(k) || cell.set(k, []).get(k)).push(i); }
      const nn = new Float32Array(P.count * 3);
      for (const i of list) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = NRM.getX(i), ny = NRM.getY(i), nz = NRM.getZ(i), cx = Math.floor(x / RAD), cy = Math.floor(y / RAD), cz = Math.floor(z / RAD);
        let sx = 0, sy = 0, sz = 0;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
          const L = cell.get((cx + a) + ',' + (cy + b) + ',' + (cz + c)); if (!L) continue;
          for (const j of L) {
            const d = Math.hypot(P.getX(j) - x, P.getY(j) - y, P.getZ(j) - z); if (d > RAD) continue;
            const mx = NRM.getX(j), my = NRM.getY(j), mz = NRM.getZ(j); if (mx * nx + my * ny + mz * nz < -0.35) continue;
            const w = 1 - d / RAD; sx += mx * w; sy += my * w; sz += mz * w;
          }
        }
        const l = Math.hypot(sx, sy, sz) || 1; nn[i * 3] = sx / l; nn[i * 3 + 1] = sy / l; nn[i * 3 + 2] = sz / l;
      }
      for (const i of list) NRM.setXYZ(i, nn[i * 3], nn[i * 3 + 1], nn[i * 3 + 2]);
    }
    const project = (x, y, z, r) => {
      const ax = Math.abs(x); let u = 0.5, v = 0.5;
      if (r === 'torso') { u = sym(x, z); v = (y - 1.0) / 0.53; }
      else if (r === 'hips') { u = sym(x, z); v = (y - 0.84) / 0.24; }
      else if (r === 'upper') { u = ang(z + 0.065, y - 1.447); v = (ax - 0.18) / 0.29; }
      else if (r === 'fore') { u = ang(z + 0.071, y - 1.433); v = (ax - 0.468) / 0.292; }
      else if (r === 'thigh') { u = ang(ax - 0.09, z); v = (y - 0.525) / 0.393; }
      else if (r === 'calf') { u = ang(ax - 0.095, z + 0.026); v = (y - 0.047) / 0.472; }
      else if (r === 'shoe') v = y / 0.2;
      else if (r === 'belt') u = sym(x, z);
      else if (r === 'head') { u = sym(x, z); v = (y - 1.541) / 0.288; }
      const c = AT[r], m = r === 'torso' || r === 'hips' ? 0.012 : r === 'belt' || r === 'head' ? 0.004 : 0.03;   // torso and hips sit side by side in the atlas: keep clear of the shared edge
      return [(c[0] + cl(u, m) * c[2]) / 256, (c[1] + (1 - cl(v)) * c[3]) / 256];
    };
    const src = { position: P, normal: geo.attributes.normal, skinIndex: geo.attributes.skinIndex, skinWeight: geo.attributes.skinWeight };
    const out = {}; for (const k in src) out[k] = Array.from(src[k].array);
    const uvs = [], vr = reg.slice(), orig = Array.from({ length: P.count }, (_, i) => i), dup = new Map(), nIdx = [];   // orig: the vertex each copy came from
    // body parts now covered by the shirt and trousers are dropped so they can never poke through the cloth
    // (the belt, the rings at the tops of the legs, wrists and ankles stay to close any gaps)
    const COVERED = new Set(['torso', 'upper', 'fore', 'calf', 'shoe', 'sock', 'hand']), covered = (tr, a, b, c) => COVERED.has(tr) || (tr === 'thigh' && !(ringV[a] && ringV[b] && ringV[c])) || (tr === 'neck' && (reg[a] === 'torso' || reg[b] === 'torso' || reg[c] === 'torso'));   // neck triangles that reach down onto the chest would poke out of the collar
    for (let i = 0; i < P.count; i++) uvs.push(...project(P.getX(i), P.getY(i), P.getZ(i), reg[i]));
    for (let t = 0; t < idx.length; t += 3) {
      const r0 = reg[idx[t]], r1 = reg[idx[t + 1]], r2 = reg[idx[t + 2]], tr = r0 === r1 || r0 === r2 ? r0 : r1 === r2 ? r1 : r0;
      if (covered(tr, idx[t], idx[t + 1], idx[t + 2])) continue;
      for (let k = 0; k < 3; k++) {
        const vi = idx[t + k]; if (reg[vi] === tr) { nIdx.push(vi); continue; }
        const key = vi + ':' + tr; let ni = dup.get(key);
        if (ni == null) {
          ni = vr.length; vr.push(tr); orig.push(vi); dup.set(key, ni);
          for (const a in src) { const s = src[a].itemSize; for (let j = 0; j < s; j++) out[a].push(src[a].array[vi * s + j]); }
          uvs.push(...project(P.getX(vi), P.getY(vi), P.getZ(vi), tr));
        }
        nIdx.push(ni);
      }
    }
    this.gltfGeo = geo;
    geo.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out.skinIndex, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(out.skinWeight, 4));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(new THREE.BufferAttribute(new Uint32Array(nIdx), 1));
    geo.computeBoundingSphere();
    this.variants.muscular.geo = geo;
    for (const name in this.BUILDS) {
      const f = this.shapeOf(this.BUILDS[name]), g = geo.clone(), pa = g.attributes.position;
      for (let i = 0; i < pa.count; i++) { const q = f(pa.getX(i), pa.getY(i), pa.getZ(i), reg[orig[i]]); pa.setXYZ(i, q[0], q[1], q[2]); }   // copies move with their original, so pieces never split apart
      g.computeBoundingSphere(); this.variants[name].geo = g;
    }
    // ---- mount frames: map the built-in body's head / chest / hand spaces onto this model's bones (bind pose)
    const bind = {}; bones.forEach((b, i) => { bind[b.name] = mesh.skeleton.boneInverses[i].clone().invert(); });
    const mk = (bone, pos, scl, rot) => {
      const F = new THREE.Matrix4().compose(new THREE.Vector3(...pos), rot || new THREE.Quaternion(), new THREE.Vector3(...scl));
      const M = bind[bone].clone().invert().multiply(F), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      M.decompose(p, q, s); return { bone, p, q, s };
    };
    const ik = 1 / this.K, handRot = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)));
    const handRotL = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1)));
    this.frames = {
      head: mk('head', [0, 1.688, 0.006], [0.087 / 0.125, 0.146 / 0.155, 0.118 / 0.14]),
      torso: mk('spine_03', [0, 0.885, 0.004], [0.7, 0.94, 0.97]),
      handR: mk('hand_r', [-0.8, 1.425, -0.055], [ik, ik, ik], handRot),
      handL: mk('hand_l', [0.8, 1.425, -0.055], [ik, ik, ik], handRotL),
    };
    // leg mounts in the figure's own space (cargo pockets ride on the thighs, bunched hems on the calves)
    for (const b of ['thigh_l', 'thigh_r', 'calf_l', 'calf_r']) { this.frames[b] = mk(b, [0, 0, 0], [1, 1, 1]); this.frames[b].side = Math.sign(bind[b].elements[12]) || (b.endsWith('_l') ? 1 : -1); }
    // ---- split every clip into a lower-body and an upper-body half so guns and swings can play over running legs
    for (const c of g.animations) {
      const L = [], U = [];
      for (const t of c.tracks) (this.UPPER.test(t.name.split('.')[0]) ? U : L).push(t);
      this.clips[c.name] = { L: new THREE.AnimationClip(c.name + '|L', c.duration, L), U: new THREE.AnimationClip(c.name + '|U', c.duration, U), dur: c.duration };
    }
    this.gltf = g;
  },
  // ---- woman figure: a little smaller (k), narrower waist and shoulders, fuller hips, seat and chest, slimmer arms (bind pose, model units)
  // ---- body builds: the same rig reshaped. Numbers are scale factors on the figure (1 = the uploaded model).
  BUILDS: {
    woman:   { waist: 0.8, waistZ: 0.88, hips: 1.25, shoulders: 0.76, chestX: 0.92, chestZ: 0.9, neck: 0.86, arms: 0.79, inset: 0.034, hands: 0.88, thigh: 1.0, calf: 0.95, legOut: 0.04, bust: 0.075, seat: 0.032, belly: 0, k: 0.9 },
    slim:    { waist: 0.84, waistZ: 0.8, hips: 0.96, shoulders: 0.8, chestX: 0.85, chestZ: 0.78, neck: 0.86, arms: 0.7, inset: 0.042, hands: 0.9, thigh: 0.8, calf: 0.84, legOut: 0, bust: 0, seat: 0, belly: 0, k: 0.985 },
    average: { waist: 0.93, waistZ: 0.92, hips: 1.0, shoulders: 0.88, chestX: 0.91, chestZ: 0.85, neck: 0.93, arms: 0.81, inset: 0.026, hands: 0.94, thigh: 0.9, calf: 0.92, legOut: 0, bust: 0, seat: 0, belly: 0, k: 1 },
    heavy:   { waist: 1.24, waistZ: 1.3, hips: 1.1, shoulders: 1.02, chestX: 1.06, chestZ: 1.12, neck: 1.12, arms: 1.06, inset: -0.012, hands: 1.05, thigh: 1.1, calf: 1.05, legOut: 0.016, bust: 0, seat: 0.012, belly: 0.05, k: 1 },
  },
  shapeOf(B) { return (x, y, z, r) => this.reshape(x, y, z, r, B); },
  reshape(x, y, z, r, B) {
    const bell = t => Math.exp(-t * t), sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, ax = Math.abs(x), sx = Math.sign(x) || 1;
    if (r === 'torso' || r === 'belt' || r === 'hips' || r === 'neck') {
      const zc = -0.015, wb = bell((y - 1.13) / 0.12), cb = bell((y - 1.33) / 0.11);
      let kx = 1 - (1 - B.waist) * wb, kz = 1 - (1 - B.waistZ) * wb;
      kx *= 1 + (B.chestX - 1) * cb; kz *= 1 + (B.chestZ - 1) * cb;   // chest
      kx *= 1 + (B.hips - 1) * bell((y - 0.93) / 0.09);                 // hips
      kx *= 1 - (1 - B.shoulders) * sm(1.25, 1.5, y);                    // shoulders
      if (r === 'neck') { const nk = B.neck + (1 - B.neck) * sm(1.5, 1.56, y); kx *= nk; kz *= nk; }   // eases back to full width where the neck meets the head (no gap under the jaw)
      x *= kx; z = zc + (z - zc) * kz;
      if (B.bust && r === 'torso' && z > 0) { const q = this.bust(x, y, z, B.bust); x = q[0]; z = q[1]; }
      if (B.belly && (r === 'torso' || r === 'belt' || r === 'hips') && z > 0) z += B.belly * bell((y - 1.08) / 0.12) * bell(ax / 0.14) * Math.min(1, z / 0.06);
      if (B.seat && r === 'hips' && z < -0.02) z -= B.seat * bell((y - 0.9) / 0.06) * bell((ax - 0.07) / 0.06);
    } else if (r === 'upper' || r === 'fore' || r === 'cuff' || r === 'hand') {
      const k = r === 'hand' ? B.hands : B.arms, yc = 1.44, zc = -0.068;
      y = yc + (y - yc) * k; z = zc + (z - zc) * k; x -= sx * B.inset;
    } else if (r === 'thigh' || r === 'calf') {
      const k = r === 'thigh' ? B.thigh : B.calf, xc = 0.092, zc = r === 'thigh' ? 0.005 : -0.024;
      x = sx * (xc + (ax - xc) * k + (B.legOut ? 0.43 * B.legOut * (1 - sm(0.55, 0.9, y)) : 0)); z = zc + (z - zc) * k;
      if (r === 'thigh') x += sx * B.legOut * sm(0.6, 0.92, y);
    }
    return [x, y, z];
  },
  // the Woman body's chest: two rounded breasts, each with a gentle slope above and a fuller, rounder curve
  // underneath, a little apart with a soft dip between them (not one wide shelf across the chest)
  bust(x, y, z, amt) {
    const ax = Math.abs(x), sx = Math.sign(x) || 1, dy = y - 1.34, dx = (ax - 0.09) / 0.085, ey = dy / (dy > 0 ? 0.125 : 0.07);
    const r2 = dx * dx + ey * ey; if (r2 >= 1) return [x, z];
    const k = amt * Math.pow(1 - r2, 0.9) * Math.min(1, z / 0.08);   // a round dome, not a peak
    return [x + sx * k * 0.3, z + k];
  },
  womanShape(x, y, z, r) { return this.reshape(x, y, z, r, this.BUILDS.woman); },
  // ---- a smooth shirt that stretches over the figure's chest, shoulders and arms, hiding the joint grooves.
  // Its shape is measured from the body (largest radius around each slice, then filled across the grooves and smoothed);
  // its bone weights are blended from the nearest body vertices so it bends with the spine and arms like cloth.
  buildShirt(P, reg, SI, SW, bones, idx, opt = {}) {
    const AT = this.AT, pos = [], uvs = [], sIdx = [], sWt = [], index = [];
    const ang = (a, b) => (Math.atan2(a, b) / Math.PI + 1) / 2, sym = (x, z) => Math.abs(Math.atan2(x, z)) / Math.PI;
    const toUV = (r, u, v, m) => { const c = AT[r]; u = Math.min(1 - m, Math.max(m, u)); v = Math.min(0.97, Math.max(0.03, v)); return [(c[0] + u * c[2]) / 256, (c[1] + (1 - v) * c[3]) / 256]; };
    const bi = n => bones.findIndex(b => b.name === n);
    const TORSO_B = new Set(['pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r'].map(bi));
    const ARM_B = new Set(['clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r'].map(bi));
    // radius grid: rows along the axis, columns around it (last column repeats the first so UVs never wrap)
    const grid = (rows, cols, pts, dh, win, blur = 2) => {
      const R = rows.map(() => new Float32Array(cols + 1).fill(-1));
      for (const [h, th, rho] of pts) {
        const cj = Math.round((th / (2 * Math.PI) + 0.5) * cols);
        for (let i = 0; i < rows.length; i++) { if (Math.abs(h - rows[i]) > dh) continue; for (let dj = -1; dj <= 1; dj++) { const j = ((cj + dj) % cols + cols) % cols; if (rho > R[i][j]) R[i][j] = rho; } }
      }
      for (let pass = 0; pass < 12; pass++) for (let i = 0; i < rows.length; i++) for (let j = 0; j < cols; j++) if (R[i][j] < 0) {   // fill holes from neighbours
        let s = 0, n = 0; for (const [a, b] of [[i - 1, j], [i + 1, j], [i, (j + 1) % cols], [i, (j + cols - 1) % cols]]) if (R[a] && R[a][b] >= 0) { s += R[a][b]; n++; }
        if (n) R[i][j] = s / n;
      }
      const M = R.map((row, i) => row.map((_, j) => { let m = 0; for (let a = Math.max(0, i - win); a <= Math.min(rows.length - 1, i + win); a++) m = Math.max(m, R[a][j]); return m; }));
      for (let pass = 0; pass < blur; pass++) for (let i = 0; i < rows.length; i++) { const row = M[i].slice(); for (let j = 0; j < cols; j++) { const up = M[Math.min(rows.length - 1, i + 1)][j], dn = M[Math.max(0, i - 1)][j]; M[i][j] = (row[j] * 2 + row[(j + 1) % cols] + row[(j + cols - 1) % cols] + up + dn) / 6; } }
      for (const row of M) row[cols] = row[0];
      return M;
    };
    // points spread over the body's triangles (the figure has few vertices on its limbs, so vertices alone give a lumpy outline)
    const surface = cand => {
      const on = new Uint8Array(P.count), out = []; for (const i of cand) on[i] = 1;
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t], b = idx[t + 1], c = idx[t + 2]; if (!on[a] || !on[b] || !on[c]) continue;
        const A = [P.getX(a), P.getY(a), P.getZ(a)], B = [P.getX(b), P.getY(b), P.getZ(b)], C = [P.getX(c), P.getY(c), P.getZ(c)];
        const e = Math.max(Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]), Math.hypot(B[0] - C[0], B[1] - C[1], B[2] - C[2]), Math.hypot(C[0] - A[0], C[1] - A[1], C[2] - A[2]));
        const n = Math.min(10, Math.max(1, Math.ceil(e / 0.008)));
        for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, v = j / n, w = 1 - u - v; out.push([A[0] * u + B[0] * v + C[0] * w, A[1] * u + B[1] * v + C[1] * w, A[2] * u + B[2] * v + C[2] * w]); }
      }
      return out;
    };
    const weights = (x, y, z, cand, allowed) => {
      const best = [];
      for (const i of cand) { const d = (P.getX(i) - x) ** 2 + (P.getY(i) - y) ** 2 + (P.getZ(i) - z) ** 2; if (best.length < 8 || d < best[7][0]) { best.push([d, i]); best.sort((a, b) => a[0] - b[0]); if (best.length > 8) best.pop(); } }
      const acc = new Map();
      for (const [d, i] of best) { const w0 = 1 / (Math.sqrt(d) + 0.01); for (let k = 0; k < 4; k++) { const b = SI[i * 4 + k], w = SW[i * 4 + k] * w0; if (w > 0 && allowed.has(b)) acc.set(b, (acc.get(b) || 0) + w); } }
      let top = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4); if (!top.length) top = [[[...allowed][0], 1]];
      const t = top.reduce((s, e) => s + e[1], 0); while (top.length < 4) top.push([0, 0]);
      sIdx.push(...top.map(e => e[0])); sWt.push(...top.map(e => e[1] / t));
    };
    const tube = (verts, rowsN, cols, flip) => {   // verts already pushed row by row: (cols + 1) per row
      const base = pos.length / 3 - rowsN * (cols + 1);
      for (let i = 0; i < rowsN - 1; i++) for (let j = 0; j < cols; j++) {
        const a = base + i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1;
        if (flip) index.push(a, c, b, b, c, d); else index.push(a, b, c, b, d, c);
      }
    };
    // ---- torso: hem just over the belt, up to the shoulders, then in to a collar around the neck
    const ZC = -0.015, TC = 40, rows = [], tPts = [], tCand = [], nPts = [], nCand = [];
    for (let y = 1.062; y <= 1.505; y += opt.bust ? 0.0123 : 0.0246) rows.push(y);   // the Woman body's shirt gets twice the rows, so the chest is round
    for (let i = 0; i < P.count; i++) {
      const r = reg[i], x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const inTorso = r === 'torso' || r === 'belt' || (r === 'upper' && Math.abs(x) < 0.205) || (r === 'neck' && y < 1.53) || (r === 'hips' && y > 1.0);
      if (!inTorso) continue;
      tCand.push(i); if (r === 'neck' && y > 1.47) nPts.push([y, Math.atan2(x, z - ZC), Math.hypot(x, z - ZC)]);
      if (r === 'neck' || (r === 'head' && y < 1.58)) nCand.push(i);   // at the back the neck belongs to the head piece
    }
    for (const [x, y, z] of surface(tCand)) if (Math.abs(x) < 0.21) tPts.push([y, Math.atan2(x, z - ZC), Math.hypot(x, z - ZC)]);
    const TR = grid(rows, TC, tPts, opt.bust ? 0.012 : 0.016, opt.bust ? 4 : 2);
    // the collar: two rings that hug the neck at their own heights (measured over the neck's surface, evened out without shrinking)
    const nSurf = surface(nCand).filter(p => p[1] > 1.49 && p[1] < 1.57).map(([x, y, z]) => [y, Math.atan2(x, z - ZC), Math.hypot(x, z - ZC)]);
    const NRr = grid([1.518, 1.536], TC, nSurf.length ? nSurf : nPts, 0.01, 0).map(row => { const o = row.map((r, j) => Math.max(r, (row[(j + TC - 1) % TC] + r + row[(j + 1) % TC]) / 3)); o[TC] = o[0]; return o; });
    const ringsY = [...rows, 1.518, 1.536], RN = ringsY.length;   // the collar stops just under the jaw
    for (let i = 0; i < RN; i++) for (let j = 0; j <= TC; j++) {
      const th = (j / TC - 0.5) * 2 * Math.PI, y = ringsY[i], rr = i < rows.length ? TR[i][j] + 0.013 : NRr[i - rows.length][j] + (i === rows.length ? 0.011 : 0.006);
      const x = Math.sin(th) * rr, z = ZC + Math.cos(th) * rr;
      pos.push(x, y, z); uvs.push(...toUV('torso', sym(x, z), (y - 1.0) / 0.53, 0.012)); weights(x, y, z, tCand, TORSO_B);
    }
    tube(null, RN, TC, false);
    // ---- sleeves: from inside the chest out to the wrist, in two parts so the upper/fore textures line up
    for (const side of [1, -1]) {
      const aPts = [], aCand = [], AC = 22;
      for (let i = 0; i < P.count; i++) { const r = reg[i], x = P.getX(i) * side; if (x < 0.1 || !(r === 'upper' || r === 'fore' || r === 'cuff')) continue; aCand.push(i); }
      const axis = ax => [lerp(1.447, 1.433, clamp((ax - 0.18) / 0.56, 0, 1)), lerp(-0.065, -0.071, clamp((ax - 0.18) / 0.56, 0, 1))];
      for (const [px, py, pz] of surface(aCand)) { const ax = px * side, [yc, zc] = axis(ax), dy = py - yc, dz = pz - zc; aPts.push([ax, Math.atan2(dz, dy), Math.hypot(dy, dz)]); }
      const xs = []; for (let ax = 0.14; ax <= 0.7501; ax += 0.0255) xs.push(ax);
      const AR = grid(xs, AC, aPts, 0.016, 2, 3);
      for (const [cell, x0, x1, len] of [['upper', 0.14, 0.468, 0.29], ['fore', 0.468, 0.751, 0.292]]) {
        const segRows = xs.map((ax, i) => [ax, i]).filter(([ax]) => ax >= x0 - 0.013 && ax <= x1 + 0.013);
        for (const [ax, ri] of segRows) for (let j = 0; j <= AC; j++) {
          const ph = (j / AC - 0.5) * 2 * Math.PI, [yc, zc] = axis(ax), tuck = ax < 0.24 ? 0.78 + 0.22 * Math.max(0, (ax - 0.14) / 0.1) : 1, rr = (AR[ri][j] + 0.01) * tuck, y = yc + Math.cos(ph) * rr, z = zc + Math.sin(ph) * rr, x = ax * side;
          pos.push(x, y, z); uvs.push(...toUV(cell, ang(z - zc, y - yc), (ax - (cell === 'upper' ? 0.18 : 0.468)) / len, 0.03)); weights(x, y, z, aCand, ARM_B);
        }
        tube(null, segRows.length, AC, side < 0);
      }
    }
    // ---- trouser legs: from the hip down over the knee to the ankle, centred on each leg slice by slice
    const LEG_B = new Set(['pelvis', 'spine_01', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'].map(bi));
    for (const side of [1, -1]) {
      const lCand = [], LC = 24, ys = [];
      for (let i = 0; i < P.count; i++) { const r = reg[i]; if ((r === 'thigh' || r === 'calf' || r === 'sock') && P.getX(i) * side > 0) lCand.push(i); }
      for (let y = 0.105; y <= 0.9801; y += 0.0255) ys.push(y);
      const S = surface(lCand).map(([x, y, z]) => [x * side, y, z]);
      // centre line: hip, knee and ankle centres joined by straight lines
      const mid = (y0, y1) => { let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (const [x, y, z] of S) if (y > y0 && y < y1) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return [(x0 + x1) / 2, (z0 + z1) / 2]; };
      const K = [[0.13, mid(0.1, 0.16)], [0.52, mid(0.47, 0.57)], [0.86, mid(0.8, 0.9)]];
      const at = y => { const [a, b] = y < 0.52 ? [K[0], K[1]] : [K[1], K[2]], k = (y - a[0]) / (b[0] - a[0]); return [lerp(a[1][0], b[1][0], k), lerp(a[1][1], b[1][1], k)]; };
      const lPts = S.map(([x, y, z]) => { const [xc, zc] = at(y), dx = x - xc, dz = z - zc; return [y, Math.atan2(dx, dz), Math.hypot(dx, dz)]; });
      const LR = grid(ys, LC, lPts, 0.016, 2, 4);
      for (const [cell, y0, y1] of [['calf', 0.047, 0.525], ['thigh', 0.525, 1.0]]) {
        const segRows = ys.map((y, i) => [y, i]).filter(([y]) => y >= y0 - 0.013 && y <= y1 + 0.013);
        for (const [y, ri] of segRows) for (let j = 0; j <= LC; j++) {
          const th = (j / LC - 0.5) * 2 * Math.PI, [xc, zc] = at(y), sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, bag = opt.baggy ? (0.017 + 0.019 * sm(0.62, 0.32, y) + 0.012 * sm(0.3, 0.12, y)) * (1 - sm(0.84, 0.97, y)) : 0, rr = (LR[ri][j] + 0.008 + bag) * (1 - 0.34 * Math.pow(clamp((y - 0.86) / 0.12, 0, 1), 1.5)), xl = xc + Math.sin(th) * rr, z = zc + Math.cos(th) * rr, x = xl * side;   // baggy: loose thighs, wide from the knee down, stacking at the ankle, fitted at the waist
          pos.push(x, y, z); uvs.push(...toUV(cell, ang(xl - (cell === 'thigh' ? 0.09 : 0.095), z + (cell === 'thigh' ? 0 : 0.026)), (y - y0) / (y1 - y0), 0.03)); weights(x, y, z, lCand, LEG_B);
        }
        tube(null, segRows.length, LC, side < 0);
      }
      // ---- boot: one surface around a vertical axis (foot oval at the bottom, ankle and shaft above), closed by a flat sole
      const bCand = []; for (let i = 0; i < P.count; i++) { const r = reg[i]; if (P.getX(i) * side > 0 && (r === 'shoe' || r === 'sock' || (r === 'calf' && P.getY(i) < 0.4))) bCand.push(i); }
      const BS = surface(bCand).map(([x, y, z]) => [x * side, y, z]), BY = [0, 0.011, 0.022, 0.034, 0.048, 0.064, 0.082, 0.1, 0.12, 0.145, 0.17, 0.2, 0.23, 0.26, 0.29, 0.315, 0.34];
      const footC = (() => { let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (const [x, y, z] of BS) if (y < 0.06) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return [(x0 + x1) / 2, (z0 + z1) / 2]; })();
      const bc = y => { const k = clamp((y - 0.07) / 0.08, 0, 1), a = at(Math.max(0.11, y)); return [lerp(footC[0], a[0], k), lerp(footC[1], a[1], k)]; };
      const bPts = BS.map(([x, y, z]) => { const [xc, zc] = bc(y), dx = x - xc, dz = z - zc; return [y, Math.atan2(dx, dz), Math.hypot(dx, dz)]; });
      const BR = grid(BY, LC, bPts, 0.014, 1, 2);
      const legR = (y, j) => { const f = clamp((y - ys[0]) / 0.0255, 0, ys.length - 1.001), i = Math.floor(f), k = f - i; return lerp(LR[i][j], LR[i + 1][j], k) + 0.008; };
      const B_B = new Set(['calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r'].map(bi));
      for (let i = 0; i < BY.length; i++) for (let j = 0; j <= LC; j++) {
        const y = BY[i], th = (j / LC - 0.5) * 2 * Math.PI, [xc, zc] = bc(y);
        let rr = BR[i][j] + (i <= 1 ? 0.016 : 0.011);                         // sole sticks out a little
        if (y >= 0.1) rr = Math.max(rr, legR(y, j) + 0.012 + (i === BY.length - 1 ? 0.004 : 0));   // shaft goes over the trousers
        const xl = xc + Math.sin(th) * rr, z = zc + Math.cos(th) * rr, x = xl * side, yy = Math.max(0, y);
        pos.push(x, yy, z); uvs.push(...toUV('boot', Math.abs(th) / Math.PI, y / 0.34, 0.004)); weights(x, yy, z, bCand, B_B);
      }
      tube(null, BY.length, LC, side < 0);
      { // flat sole under the boot
        const ring0 = pos.length / 3 - BY.length * (LC + 1), c = pos.length / 3, [xc, zc] = bc(0);
        pos.push(xc * side, 0, zc); uvs.push(...toUV('boot', 0.5, 0.01, 0.004)); weights(xc * side, 0, zc, bCand, B_B);
        for (let j = 0; j < LC; j++) { if (side > 0) index.push(c, ring0 + j + 1, ring0 + j); else index.push(c, ring0 + j, ring0 + j + 1); }
      }
    }
    // ---- hands: one smooth surface over the palm and four fingers, and a separate thumb, in place of the stick fingers.
    // They follow the finger bones, so they still curl around grips and open for waves.
    {
      const dom = i => { let b = 0, w = -1; for (let k = 0; k < 4; k++) if (SW[i * 4 + k] > w) { w = SW[i * 4 + k]; b = SI[i * 4 + k]; } return bones[b].name; };
      const setOf = re => new Set(bones.map((b, i) => re.test(b.name) ? i : -1).filter(i => i >= 0));
      const HAND_B = setOf(/^(hand|index|middle|ring|pinky|lowerarm)/), THUMB_B = setOf(/^(hand|thumb)/);
      const ctr = {};   // axis point for each vertex added here (by vertex number), to point every triangle outward
      const addTube = (rings, cand, allowed, capDir) => {
        const base = pos.length / 3, C = rings[0].pts.length;
        for (const r of rings) for (const p of r.pts) { ctr[pos.length / 3] = r.c; pos.push(p[0], p[1], p[2]); uvs.push(...toUV('hand', 0.5, 0.5, 0.03)); weights(p[0], p[1], p[2], cand, allowed); }
        const tri = (a, b, c) => {
          const A = pos.slice(a * 3, a * 3 + 3), Bv = pos.slice(b * 3, b * 3 + 3), Cv = pos.slice(c * 3, c * 3 + 3), m = ctr[a];
          const ux = Bv[0] - A[0], uy = Bv[1] - A[1], uz = Bv[2] - A[2], vx = Cv[0] - A[0], vy = Cv[1] - A[1], vz = Cv[2] - A[2];
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const gx = (A[0] + Bv[0] + Cv[0]) / 3 - m[0], gy = (A[1] + Bv[1] + Cv[1]) / 3 - m[1], gz = (A[2] + Bv[2] + Cv[2]) / 3 - m[2];
          if (nx * gx + ny * gy + nz * gz >= 0) index.push(a, b, c); else index.push(a, c, b);
        };
        for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < C - 1; j++) { const a = base + i * C + j, b = a + 1, c = a + C, d = c + 1; tri(a, b, c); tri(b, d, c); }
        // rounded cap at the far end
        const last = rings[rings.length - 1], tipC = last.c, tip = [tipC[0] + capDir[0], tipC[1] + capDir[1], tipC[2] + capDir[2]], back = [tipC[0] - capDir[0] * 3, tipC[1] - capDir[1] * 3, tipC[2] - capDir[2] * 3];
        const ti = pos.length / 3; ctr[ti] = back; pos.push(...tip); uvs.push(...toUV('hand', 0.5, 0.5, 0.03)); weights(tip[0], tip[1], tip[2], cand, allowed);
        const l0 = base + (rings.length - 1) * C; for (let j = 0; j < C - 1; j++) tri(ti, l0 + j, l0 + j + 1);
      };
      // a ring of points around an axis point c, in the plane spanned by unit vectors e1, e2, radii from a grid row
      const ring = (c, e1, e2, R, k) => { const pts = []; const C = R.length - 1; for (let j = 0; j <= C; j++) { const ph = (j / C - 0.5) * 2 * Math.PI, rr = R[j] * k; pts.push([c[0] + (Math.cos(ph) * e1[0] + Math.sin(ph) * e2[0]) * rr, c[1] + (Math.cos(ph) * e1[1] + Math.sin(ph) * e2[1]) * rr, c[2] + (Math.cos(ph) * e1[2] + Math.sin(ph) * e2[2]) * rr]); } return { c, pts }; };
      for (const side of [1, -1]) {
        const palm = [], thumb = [];
        for (let i = 0; i < P.count; i++) { if (reg[i] !== 'hand' || P.getX(i) * side < 0.6) continue; (/^thumb/.test(dom(i)) ? thumb : palm).push(i); }
        if (palm.length < 10) continue;
        // palm + fingers: rings along the arm direction (x), centred slice by slice
        const S = surface(palm).map(([x, y, z]) => [x * side, y, z]);
        let xmax = 0; for (const p of S) xmax = Math.max(xmax, p[0]);
        const AC = 22, xs = []; for (let k = 0; k <= 11; k++) xs.push(lerp(0.728, xmax - 0.006, k / 11));
        const cen = xs.map(x0 => { let y0 = 9, y1 = -9, z0 = 9, z1 = -9; for (const [x, y, z] of S) if (Math.abs(x - x0) < 0.014) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return y0 < 9 ? [(y0 + y1) / 2, (z0 + z1) / 2] : null; });
        for (let i = 0; i < cen.length; i++) if (!cen[i]) cen[i] = cen[i - 1] || [1.437, -0.06];
        for (let i = 1; i < cen.length - 1; i++) cen[i] = [(cen[i - 1][0] + cen[i][0] * 2 + cen[i + 1][0]) / 4, (cen[i - 1][1] + cen[i][1] * 2 + cen[i + 1][1]) / 4];
        const at = x => { const f = clamp((x - xs[0]) / (xs[1] - xs[0]), 0, xs.length - 1.001), i = Math.floor(f), k = f - i; return [lerp(cen[i][0], cen[i + 1][0], k), lerp(cen[i][1], cen[i + 1][1], k)]; };
        const pts = S.map(([x, y, z]) => { const [yc, zc] = at(x), dy = y - yc, dz = z - zc; return [x, Math.atan2(dz, dy), Math.hypot(dy, dz)]; });
        const HR = grid(xs, AC, pts, 0.012, 1, 3);
        const rings = xs.map((x, i) => { const [yc, zc] = at(x), taper = 1 - 0.18 * Math.pow(i / (xs.length - 1), 3); return ring([x * side, yc, zc], [0, 1, 0], [0, 0, 1], HR[i], taper * 1.0 + 0.0); });
        for (const r of rings) for (const p of r.pts) { const dx = p[0] - r.c[0], dy = p[1] - r.c[1], dz = p[2] - r.c[2], l = Math.hypot(dx, dy, dz) || 1; p[0] += dx / l * 0.003; p[1] += dy / l * 0.003; p[2] += dz / l * 0.003; }
        addTube(rings, palm, HAND_B, [side * 0.014, 0, 0]);
        // thumb: rings along its own length (principal direction of its points)
        if (thumb.length > 8) {
          const T = surface(thumb); let cx = 0, cy = 0, cz = 0; for (const p of T) { cx += p[0]; cy += p[1]; cz += p[2]; } cx /= T.length; cy /= T.length; cz /= T.length;
          let d = [side, -0.4, 0.6]; for (let it = 0; it < 12; it++) { const nd = [0, 0, 0]; for (const p of T) { const q = [p[0] - cx, p[1] - cy, p[2] - cz], t = q[0] * d[0] + q[1] * d[1] + q[2] * d[2]; nd[0] += q[0] * t; nd[1] += q[1] * t; nd[2] += q[2] * t; } const l = Math.hypot(...nd) || 1; d = nd.map(v => v / l); }
          // point the axis from the palm out to the tip
          { let far = 0, near = 0; for (const p of T) { const t = (p[0] - cx) * d[0] + (p[1] - cy) * d[1] + (p[2] - cz) * d[2]; const r = Math.abs(p[0]) ; if (t > 0) far += r; else near += r; } if (far < near) d = d.map(v => -v); }
          let t0 = 1e9, t1 = -1e9; for (const p of T) { const t = (p[0] - cx) * d[0] + (p[1] - cy) * d[1] + (p[2] - cz) * d[2]; t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
          const up = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], e1 = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]; { const l = Math.hypot(...e1); e1.forEach((v, i) => e1[i] = v / l); }
          const e2 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
          const ts = []; for (let k = 0; k <= 6; k++) ts.push(lerp(t0 + 0.004, t1 - 0.004, k / 6));
          const tc = ts.map(t0_ => { let a = [0, 0, 0], n = 0; for (const p of T) { const t = (p[0] - cx) * d[0] + (p[1] - cy) * d[1] + (p[2] - cz) * d[2]; if (Math.abs(t - t0_) < 0.01) { a[0] += p[0]; a[1] += p[1]; a[2] += p[2]; n++; } } return n ? a.map(v => v / n) : [cx + d[0] * t0_, cy + d[1] * t0_, cz + d[2] * t0_]; });
          const tp = T.map(p => { let best = 0, bd = 1e9; for (let i = 0; i < ts.length; i++) { const t = (p[0] - cx) * d[0] + (p[1] - cy) * d[1] + (p[2] - cz) * d[2], dd = Math.abs(t - ts[i]); if (dd < bd) { bd = dd; best = i; } } const c = tc[best], q = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], a = q[0] * e1[0] + q[1] * e1[1] + q[2] * e1[2], b = q[0] * e2[0] + q[1] * e2[1] + q[2] * e2[2]; return [best, Math.atan2(b, a), Math.hypot(a, b)]; });
          const TR = grid(ts.map((_, i) => i), 14, tp, 0.5, 1, 3);
          const trings = ts.map((_, i) => ring(tc[i], e1, e2, TR[i].map(r => r + 0.003), 1 - 0.2 * Math.pow(i / (ts.length - 1), 3)));
          addTube(trings, thumb, THUMB_B, d.map(v => v * 0.009));
        }
      }
    }
    if (opt.bust) for (let i = 0; i < pos.length; i += 3) {   // the Woman body's chest, shaped on the shirt itself (see bust)
      const x = pos[i], y = pos[i + 1], z = pos[i + 2]; if (z <= 0 || y < 1.2 || y > 1.5 || Math.abs(x) > 0.2) continue;
      const q = this.bust(x, y, z, opt.bust); pos[i] = q[0]; pos[i + 2] = q[1];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sIdx, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sWt, 4));
    g.setIndex(index); g.computeVertexNormals(); g.computeBoundingSphere();
    { const N = g.attributes.normal, seam = new Map(); for (let i = 0; i < pos.length / 3; i++) { const k = Math.round(pos[i * 3] * 1e4) + ',' + Math.round(pos[i * 3 + 1] * 1e4) + ',' + Math.round(pos[i * 3 + 2] * 1e4); (seam.get(k) || seam.set(k, []).get(k)).push(i); }
      for (const L of seam.values()) if (L.length > 1) { let x = 0, y = 0, z = 0; for (const i of L) { x += N.getX(i); y += N.getY(i); z += N.getZ(i); } const l = Math.hypot(x, y, z) || 1; for (const i of L) N.setXYZ(i, x / l, y / l, z / l); } }
    g.userData.torso = { RN, TC, ys: ringsY };   // the first RN x (TC + 1) vertices are the torso rings (chains and back prints sit on them)
    return g;
  },
  // ---- skin atlas painting
  material(o, key) {
    key = key || o.id; if (this.mats.has(key)) return this.mats.get(key);
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; this.paint(cv.getContext('2d'), o);
    const tex = new THREE.CanvasTexture(cv); tex.flipY = false; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter;
    const m = new THREE.MeshLambertMaterial({ map: tex, skinning: true, side: THREE.DoubleSide }); this.mats.set(key, m); return m;   // both sides: a hairline gap between body pieces shows skin, not the sky
  },
  paint(x, o) {
    const AT = this.AT, C = new THREE.Color();
    const hex = (h, k = 1) => '#' + C.setHex(h).multiplyScalar(k).getHexString();
    const fill = (n, col) => { const r = AT[n]; x.fillStyle = col; x.fillRect(r[0], r[1], r[2], r[3]); };
    const rect = (n, u0, v0, u1, v1, col) => { const r = AT[n]; x.fillStyle = col; x.fillRect(r[0] + u0 * r[2], r[1] + (1 - v1) * r[3], (u1 - u0) * r[2], (v1 - v0) * r[3]); };
    const dot = (n, u, v, rad, col) => { const r = AT[n]; x.fillStyle = col; x.beginPath(); x.arc(r[0] + u * r[2], r[1] + (1 - v) * r[3], rad, 0, TAU); x.fill(); };
    const line = (n, pts, w, col) => { const r = AT[n]; x.strokeStyle = col; x.lineWidth = w; x.beginPath(); pts.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo'](r[0] + u * r[2], r[1] + (1 - v) * r[3])); x.stroke(); };
    const poly = (n, pts, col) => { const r = AT[n]; x.fillStyle = col; x.beginPath(); pts.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo'](r[0] + u * r[2], r[1] + (1 - v) * r[3])); x.closePath(); x.fill(); };
    const sleeve = o.leather ? o.jacket : (o.sleeve ?? o.shirt), shoes = o.shoes ?? 0x22222a, torsoC = o.leather ? o.jacket : o.shirt;
    fill('torso', hex(torsoC)); fill('hips', hex(o.pants)); fill('thigh', hex(o.pants)); fill('calf', hex(o.pants));
    fill('upper', hex(sleeve)); fill('fore', hex(sleeve));
    for (const n of ['head', 'neck', 'hand']) fill(n, hex(o.skin));
    // hair painted on the scalp: hairline high over the forehead, lower over the ears and nape
    if (o.shiesty) {   // knit ski mask over the whole head and neck, open only across the eyes
      fill('head', hex(o.shiesty)); fill('neck', hex(o.shiesty));
      for (let v = 0.04; v < 1; v += 0.045) line('head', [[0, v], [1, v]], 1, 'rgba(255,255,255,0.05)');
      for (let u = 0.02; u < 1; u += 0.03) line('head', [[u, 0], [u, 1]], 0.6, 'rgba(0,0,0,0.35)');
      rect('head', 0, 0.515, 0.2, 0.635, hex(o.skin)); line('head', [[0, 0.512], [0.205, 0.512], [0.205, 0.638], [0, 0.638]], 2, hex(o.shiesty, 1.4));
    } else if (!o.head) {
      const hc = o.hat === 'dreads' ? o.hatC : (o.hair ?? 0x2a1a10), pts = [];
      if (o.lineup) {   // sharp shape-up: straight across the forehead, square corners at the temples, clean sideburns
        pts.push([0, 0.74], [0.17, 0.74], [0.175, 0.64], [0.33, 0.64], [0.335, 0.49], [0.42, 0.49], [0.5, 0.6], [0.75, 0.48], [1, 0.38]);
      } else for (let i = 0; i <= 30; i++) { const d = i / 30; pts.push([d, d < 0.5 ? 0.77 - 0.28 * Math.pow(d / 0.5, 1.1) * 0.5 : 0.63 - 0.26 * (d - 0.5) / 0.5]); }
      poly('head', [[0, 1.02], ...pts, [1, 1.02]], hex(hc));
      if (o.lineup) line('head', [[0, 0.74], [0.17, 0.74], [0.175, 0.64], [0.33, 0.64], [0.335, 0.49], [0.42, 0.49]], 1.5, hex(hc, 0.6));
      if (o.hat === 'slick') { line('head', [[0, 0.9], [0.42, 0.9]], 3, 'rgba(255,255,255,0.18)'); line('head', [[0.1, 0.99], [0.16, 0.8]], 1.5, hex(hc, 0.6)); }
    }
    if (o.beard && !o.shiesty) {   // facial hair painted onto the face so it sits flat: light stubble, a chinstrap along the jaw, moustache and a small goatee
      const bc = hex(o.beardC ?? 0x17100b), r = AT.head, u = n => r[0] + n * r[2], v = n => r[1] + (1 - n) * r[3];
      x.save(); x.beginPath(); x.rect(r[0], r[1], r[2], r[3]); x.clip();
      const sg = x.createLinearGradient(0, v(0.42), 0, v(0.02)); sg.addColorStop(0, 'rgba(20,12,8,0)'); sg.addColorStop(1, 'rgba(20,12,8,0.22)');
      x.fillStyle = sg; x.beginPath(); x.moveTo(u(0), v(0.3)); x.lineTo(u(0.3), v(0.36)); x.lineTo(u(0.46), v(0.5)); x.lineTo(u(0.46), v(0.02)); x.lineTo(u(0), v(0.02)); x.closePath(); x.fill();   // stubble shadow
      x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = bc;
      x.lineWidth = 3; x.beginPath(); x.moveTo(u(0.44), v(0.5)); x.quadraticCurveTo(u(0.41), v(0.27), u(0.3), v(0.2)); x.quadraticCurveTo(u(0.15), v(0.15), u(0), v(0.14)); x.stroke();   // chinstrap along the jaw
      x.lineWidth = 1.6; x.beginPath(); x.moveTo(u(0), v(0.35)); x.quadraticCurveTo(u(0.05), v(0.352), u(0.088), v(0.335)); x.stroke();   // moustache
      x.fillStyle = bc; x.beginPath(); x.ellipse(u(0), v(0.2), r[2] * 0.026, r[3] * 0.06, 0, 0, TAU); x.fill();   // goatee
      x.restore();
    }
    fill('shoe', hex(shoes)); rect('shoe', 0, 0, 1, 0.24, o.boots ? '#24160c' : '#ececee');
    if (o.tiedye) { const img = tieDyeMat().map.image; for (const n of ['torso', 'upper', 'fore']) { const r = AT[n]; x.drawImage(img, r[0], r[1], r[2], r[3]); } }
    if (o.print) {   // silk shirt printed with little gold crescent moons and stars
      const g = hex(o.print), base = hex(o.shirt), gd = hex(o.print, 0.75);
      for (const n of ['torso', 'upper', 'fore']) {
        const r = AT[n], st = 15; x.save(); x.beginPath(); x.rect(r[0], r[1], r[2], r[3]); x.clip();
        for (let j = 0, row = 0; j < r[3] + st; j += st, row++) for (let i = (row % 2) * st / 2; i < r[2] + st; i += st) {
          const px = r[0] + i, py = r[1] + j, k = (i * 7 + j * 13) % 3;
          if (k === 0) { x.fillStyle = g; x.beginPath(); x.arc(px, py, 3.6, 0, TAU); x.fill(); x.fillStyle = base; x.beginPath(); x.arc(px + 1.7, py - 0.9, 3.1, 0, TAU); x.fill(); }
          else if (k === 1) { x.strokeStyle = g; x.lineWidth = 1.1; x.beginPath(); x.moveTo(px - 2.6, py); x.lineTo(px + 2.6, py); x.moveTo(px, py - 2.6); x.lineTo(px, py + 2.6); x.stroke(); }
          else { x.fillStyle = gd; x.beginPath(); x.arc(px, py, 1, 0, TAU); x.fill(); }
        }
        x.fillStyle = 'rgba(255,255,255,0.05)'; for (let i = 0; i < r[2]; i += 6) x.fillRect(r[0] + i, r[1], 2, r[3]);   // silk sheen
        x.restore();
      }
      line('torso', [[0, 0.995], [0.2, 0.96], [0.42, 0.99]], 3, gd);   // collar edge
    }
    if (o.plaid) {   // red-and-black buffalo plaid flannel
      for (const n of ['torso', 'upper', 'fore']) {
        const r = AT[n], st = 10; x.save(); x.beginPath(); x.rect(r[0], r[1], r[2], r[3]); x.clip();
        for (let i = 0; i < r[2]; i += st * 2) { x.fillStyle = 'rgba(10,8,10,0.55)'; x.fillRect(r[0] + i, r[1], st, r[3]); }
        for (let j = 0; j < r[3]; j += st * 2) { x.fillStyle = 'rgba(10,8,10,0.55)'; x.fillRect(r[0], r[1] + j, r[2], st); }
        x.strokeStyle = 'rgba(255,255,255,0.10)'; x.lineWidth = 1; for (let i = st / 2; i < r[2]; i += st * 2) { x.beginPath(); x.moveTo(r[0] + i, r[1]); x.lineTo(r[0] + i, r[1] + r[3]); x.stroke(); }
        x.restore();
      }
      // open front: white tee with a small print, button plackets on both edges
      rect('torso', 0, 0, 0.16, 0.97, hex(o.tee)); line('torso', [[0.16, 0], [0.16, 1]], 2.5, '#5a0a10');
      for (let v = 0.12; v < 0.95; v += 0.13) dot('torso', 0.185, v, 1.6, '#f2e8d0');
      line('torso', [[0.17, 0.995], [0.42, 0.99]], 3, '#8a0e16');   // collar
    }
    // soft light from above, cuffs, hem and a belt so plain outfits still read as clothes
    { const r = AT.torso, gr = x.createLinearGradient(0, r[1], 0, r[1] + r[3]); gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(0.6, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.16)'); x.fillStyle = gr; x.fillRect(r[0], r[1], r[2], r[3]); }
    fill('belt', o.studBelt ? '#101013' : hex(o.pants, 0.5)); fill('cuff', o.tiedye ? '#2a2a30' : hex(sleeve, 0.72)); fill('sock', o.boots ? hex(shoes, 0.8) : hex(o.pants, 0.75));
    if (o.studBelt) for (let i = 0; i < 12; i++) dot('belt', (i + 0.5) / 12, 0.5, 1.8, '#dfe3ea');
    else rect('belt', 0, 0.15, 0.05, 0.85, o.id === 'tycoon' ? '#d4a72c' : '#c9ccd2');
    rect('fore', 0, 0.9, 1, 1, o.tiedye ? 'rgba(0,0,0,0.25)' : hex(sleeve, 0.78));
    // trouser details: fly, slash pockets, back pockets, side seams
    { const sd = hex(o.pants, 0.72);
      line('hips', [[0.035, 0.97], [0.035, 0.42], [0, 0.3]], 1.5, sd);
      line('hips', [[0.2, 0.97], [0.27, 0.78], [0.36, 0.66]], 1.5, sd);
      rect('hips', 0.8, 0.45, 0.93, 0.82, hex(o.pants, 0.9)); line('hips', [[0.8, 0.82], [0.8, 0.45], [0.93, 0.45], [0.93, 0.82], [0.8, 0.82]], 1, sd);
      if (!o.cargo) { line('thigh', [[0.75, 0], [0.75, 1]], 1, hex(o.pants, 0.82)); line('calf', [[0.75, 0], [0.75, 1]], 1, hex(o.pants, 0.82)); } }
    if (o.cargo) {
      rect('thigh', 0.68, 0.3, 0.82, 0.62, hex(o.pants, 0.8)); rect('thigh', 0.67, 0.56, 0.83, 0.66, hex(o.pants, 0.7)); dot('thigh', 0.75, 0.59, 1.6, '#2a2a2e');
      line('thigh', [[0.25, 0], [0.25, 1]], 1, hex(o.pants, 0.85)); line('calf', [[0.25, 0], [0.25, 1]], 1, hex(o.pants, 0.85));
    }
    // black leather boots for everyone: heavy sole with a stitched welt, toe cap, heel, laces up the front, padded collar
    { const B = AT.boot, gr = x.createLinearGradient(B[0], 0, B[0] + B[2], 0);
      fill('boot', '#18181b');
      gr.addColorStop(0, 'rgba(255,255,255,0.05)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.11)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.02)'); gr.addColorStop(1, 'rgba(0,0,0,0.1)');
      x.fillStyle = gr; x.fillRect(B[0], B[1], B[2], B[3]);
      rect('boot', 0, 0.3, 0.2, 0.36, '#121214'); rect('boot', 0, 0.075, 0.24, 0.3, '#1f1f23');            // toe cap
      rect('boot', 0.8, 0.075, 1, 0.24, '#101012');                                                      // heel counter
      rect('boot', 0, 0, 1, 0.075, '#0b0b0c'); line('boot', [[0, 0.085], [1, 0.085]], 1.2, '#4a4a52');   // sole + welt stitch
      for (let i = 0; i < 7; i++) { const v = 0.38 + i * 0.075; line('boot', [[0, v], [0.075, v + 0.04]], 1.6, '#5a5a62'); dot('boot', 0.08, v + 0.02, 1.3, '#a8acb4'); }
      rect('boot', 0, 0.36, 0.035, 0.93, '#101012');                                                     // tongue
      rect('boot', 0, 0.93, 1, 1, '#2a2a30');                                                            // padded collar
      for (let i = 0; i < 24; i++) line('boot', [[(i + 0.5) / 24, 0.012], [(i + 0.5) / 24, 0.06]], 1, '#151517');   // tread edge
    }
    if (o.sneakers) {   // low white sneakers: jeans hang over the top of the shoe
      const W0 = hex(o.sneakers);
      rect('boot', 0, 0, 1, 1, hex(o.pants)); rect('boot', 0, 0.355, 1, 0.385, hex(o.pants, 0.7));                   // jean hem over the shoe
      rect('boot', 0, 0.075, 1, 0.355, W0);                                                                          // upper
      rect('boot', 0, 0, 1, 0.075, '#cfcfca'); line('boot', [[0, 0.075], [1, 0.075]], 2, '#9a9a96');                // sole
      rect('boot', 0, 0.075, 0.2, 0.18, '#ececea'); rect('boot', 0.82, 0.075, 1, 0.3, '#ececea');                      // toe cap, heel counter
      for (let i = 0; i < 4; i++) { const v = 0.2 + i * 0.035; line('boot', [[0, v], [0.07, v + 0.015]], 1.6, '#a8acb4'); }   // laces
      line('boot', [[0.32, 0.12], [0.5, 0.2], [0.68, 0.26]], 3, '#aeb2bc');                                        // side stripe
      line('boot', [[0.88, 0.3], [0.88, 0.36]], 2, '#d0d0d6');                                                       // heel tab
    }
    rect('calf', 0, 0, 1, 0.06, hex(o.pants, 0.82));
    if (o.jeans) {   // dark denim: faint diagonal weave, orange-brown stitching down the outer seams
      for (const n of ['thigh', 'calf', 'hips']) { const r = AT[n]; x.save(); x.beginPath(); x.rect(r[0], r[1], r[2], r[3]); x.clip(); x.strokeStyle = 'rgba(120,140,190,0.08)'; x.lineWidth = 1; for (let i = -r[3]; i < r[2]; i += 3) { x.beginPath(); x.moveTo(r[0] + i, r[1]); x.lineTo(r[0] + i + r[3], r[1] + r[3]); x.stroke(); } x.restore(); }
      for (const n of ['thigh', 'calf']) line(n, [[0.75, 0], [0.75, 1]], 1, 'rgba(176,112,58,0.7)');
      line('hips', [[0.2, 0.97], [0.27, 0.78], [0.36, 0.66]], 1, 'rgba(176,112,58,0.7)');
    }
    if (o.suit) {
      poly('torso', [[0, 1], [0.17, 1], [0, 0.5]], '#f2f2f4');
      poly('torso', [[0, 0.93], [0.026, 0.93], [0.034, 0.55], [0, 0.5]], hex(o.tieC)); rect('torso', 0, 0.92, 0.036, 0.98, hex(o.tieC, 0.8));
      line('torso', [[0.21, 1], [0, 0.47]], 3, '#08080b');
      for (const v of [0.4, 0.28]) dot('torso', 0, v, 2.4, '#050507');
    }
    if (o.leather) {
      rect('torso', 0, 0, 0.12, 1, hex(o.shirt)); line('torso', [[0.12, 0], [0.12, 1]], 2, '#c8ccd4');
      for (let i = 0; i < 4; i++) dot('torso', 0.4 + i * 0.06, 0.9, 1.6, '#dfe3ea');
      line('upper', [[0, 0.02], [1, 0.02]], 2, '#2a2a30');
    }
    if (o.hoodie) {
      line('torso', [[0.06, 0.95], [0.065, 0.66]], 3, '#f4f4f4'); rect('torso', 0.05, 0.62, 0.08, 0.66, '#c8ccd4');   // drawstrings with metal tips
      rect('torso', 0, 0.06, 0.2, 0.32, 'rgba(0,0,0,0.18)'); line('torso', [[0, 0.32], [0.2, 0.32]], 1.5, 'rgba(0,0,0,0.35)');
    }
    if (o.rockstar) {   // red winged emblem across the chest, red stripes down the sleeves and red side stripes on the jeans
      const rc = hex(o.rockstar), rd = hex(o.rockstar, 0.6);
      poly('torso', [[0, 0.8], [0.05, 0.84], [0.12, 0.86], [0.2, 0.9], [0.26, 0.86], [0.22, 0.83], [0.27, 0.8], [0.2, 0.78], [0.23, 0.74], [0.14, 0.75], [0.08, 0.7], [0.03, 0.66], [0, 0.6]], rc);   // spread wing
      poly('torso', [[0, 0.77], [0.04, 0.78], [0.08, 0.76], [0.045, 0.72], [0, 0.66]], hex(o.shirt));                                                         // cut-out in the middle
      line('torso', [[0, 0.8], [0.05, 0.84], [0.12, 0.86], [0.2, 0.9], [0.26, 0.86]], 1.2, rd);
      for (const n of ['upper', 'fore']) { line(n, [[0.72, 0], [0.72, 1]], 3, rc); line(n, [[0.78, 0], [0.78, 1]], 1.2, rc); }
      for (const n of ['thigh', 'calf']) line(n, [[0.75, 0], [0.75, 1]], 2.5, rc);
      line('torso', [[0, 0.995], [0.45, 0.99]], 2.5, rd);   // collar
    }
    if (o.stripes) {   // track stripes down the outside of the sleeves and trouser legs
      const sc = hex(o.stripes);
      for (const n of ['upper', 'fore']) { line(n, [[0.455, 0], [0.455, 1]], 2.4, sc); line(n, [[0.545, 0], [0.545, 1]], 2.4, sc); }
      for (const n of ['thigh', 'calf']) { line(n, [[0.71, 0], [0.71, 1]], 2.4, sc); line(n, [[0.79, 0], [0.79, 1]], 2.4, sc); }
    }
    if (o.badge) {   // a small shield badge on the chest, and a pocket under it
      const bc = hex(o.badge), r = AT.torso, cx = r[0] + 0.15 * r[2], cy = r[1] + (1 - 0.8) * r[3];
      x.fillStyle = hex(o.shirt, 0.78); x.fillRect(cx - 7, cy + 7, 14, 12); x.strokeStyle = hex(o.shirt, 0.6); x.lineWidth = 1; x.strokeRect(cx - 7, cy + 7, 14, 12);
      x.fillStyle = bc; x.beginPath(); x.moveTo(cx - 5, cy - 6); x.lineTo(cx + 5, cy - 6); x.lineTo(cx + 5, cy + 1); x.quadraticCurveTo(cx, cy + 6, cx - 5, cy + 1); x.closePath(); x.fill();
      x.fillStyle = '#fff3d6'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 1.2 : 2.8; x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q, cy - 1.5 + Math.sin(a) * q); } x.closePath(); x.fill();
    }
    if (o.drip) {   // a dripping logo on the chest
      const dc = hex(o.drip), r = AT.torso, cx = r[0] + 0.13 * r[2], cy = r[1] + (1 - 0.8) * r[3];
      x.fillStyle = dc; x.beginPath(); x.arc(cx, cy, 5.5, 0, TAU); x.fill();
      for (const [dx, len] of [[-3, 7], [0.5, 10], [3.5, 6]]) { x.fillRect(cx + dx - 1, cy, 2, len); x.beginPath(); x.arc(cx + dx, cy + len, 1.4, 0, TAU); x.fill(); }
      x.fillStyle = hex(o.shirt); x.beginPath(); x.arc(cx - 1.5, cy - 1.5, 1.6, 0, TAU); x.fill();
    }
    if (o.id === 'tycoon') poly('torso', [[0, 0.98], [0.024, 0.98], [0.032, 0.45], [0, 0.4]], '#1a1a1a');
    // neckline: the top of the shirt (stretched over the shoulders up to the collar) is a plain ribbed band, so nothing smears there
    if (!o.suit) { const nc = o.tiedye ? '#2a2a30' : hex(torsoC, 0.82); rect('torso', 0, 0.958, 1, 1, nc); line('torso', [[0, 0.958], [1, 0.958]], 1, hex(torsoC, 0.68)); }
  },
  // ---- build a full character (player, lobby) with every accessory from the built-in rig mounted on bones
  make(eq) {
    const o = cosById('outfit', eq.outfit), R = this.base(this.material(o), true);
    this.setBody(R, this.buildFor(o, eq.body || 'woman'), o);
    const A = buildCharacter(eq, true);
    R.eq = A.eq; R.gunKey = null; R.heldKey = null; R.outfitId = o.id; R.torsoKit = A.torso; A.torso.userData.pack = A.pack;
    A.head.position.set(0, 0, 0); R.mHead.add(A.head);
    A.torso.position.set(0, 0, 0); R.mTorso.add(A.torso); A.pack.position.y -= 0.06; A.pack.position.z += 0.035;
    A.pick.position.set(0, -0.005, 0.02); A.pick.rotation.x = 1.3; R.mHandR.add(A.pick); R.pick = A.pick;
    A.held.position.set(0, -0.015, 0.07); R.mHandL.add(A.held); R.held = A.held;
    R.body.add(A.gun); R.gun = A.gun; R.body.add(A.glider); R.glider = A.glider;
    if (o.chain) this.chainOn(R, o);
    if (o.back) this.backDecal(R, o);
    this.cargoOn(R, o, R.build);
    // box-headed skins (Sir Toastworth): tuck the real head away inside the box
    if (cosById('outfit', eq.outfit).head) { const k = 0.3; R.B.head.scale.setScalar(k); R.mHead.position.multiplyScalar(1 / k); R.mHead.scale.multiplyScalar(1 / k); }
    R.root.traverse(m => { if (m.isMesh) m.castShadow = true; });
    return R;
  },
  // ---- things that sit on the shirt, measured from the shirt itself at rest
  // the torso rings of the shirt in world space: P[row][col], rows up the body (the last two are the collar), cols around it
  shirtGrid(R) {
    const T = R.shirt.geometry.userData.torso; if (!T) return null;
    R.root.updateMatrixWorld(true); R.shirt.skeleton.update();
    const P = [];
    for (let i = 0; i < T.RN; i++) { const row = []; for (let j = 0; j <= T.TC; j++) { const v = new THREE.Vector3(); R.shirt.boneTransform(i * (T.TC + 1) + j, v); row.push(v.applyMatrix4(R.shirt.matrixWorld)); } P.push(row); }
    const cen = P.map(row => row.slice(0, T.TC).reduce((a, v) => a.add(v), new THREE.Vector3()).multiplyScalar(1 / T.TC));   // each ring's middle
    return { P, cen, RN: T.RN, TC: T.TC, ys: T.ys };
  },
  // a point on the shirt at (row r, col c), both fractional, and the way out from the body there
  shirtAt(G, r, c, out, nrm) {
    const TC = G.TC; c = ((c % TC) + TC) % TC; r = Math.max(0, Math.min(G.RN - 1.0001, r));
    const i = Math.floor(r), j = Math.floor(c), fr = r - i, fc = c - j, P = G.P;
    const a = P[i][j], b = P[i][j + 1], d = P[i + 1][j], e = P[i + 1][j + 1];
    out.set(0, 0, 0).addScaledVector(a, (1 - fr) * (1 - fc)).addScaledVector(b, (1 - fr) * fc).addScaledVector(d, fr * (1 - fc)).addScaledVector(e, fr * fc);
    if (nrm) {
      const du = new THREE.Vector3().subVectors(b, a).add(new THREE.Vector3().subVectors(e, d)), dv = new THREE.Vector3().subVectors(d, a).add(new THREE.Vector3().subVectors(e, b));
      nrm.crossVectors(du, dv).normalize();
      const cc = new THREE.Vector3().lerpVectors(G.cen[i], G.cen[i + 1], fr); if (nrm.dot(out.clone().sub(cc)) < 0) nrm.negate();
    }
    return out;
  },
  // a chain that goes round the neck on the collar, over the tops of the shoulders and down onto the chest
  chainOn(R, o) { const g = this.chainGroup(R, o); if (g) { R.mTorso.add(g); R.chain = g; } },
  chainGroup(R, o) {
    const G = this.shirtGrid(R); if (!G) return null;
    const C = CHAIN_SKN, s = this.K * C.size, N = 120, pts = [], nrms = [];
    const rBack = G.RN - 1 - C.collar, rowAt = y => { let i = 0; while (i < G.ys.length - 2 && G.ys[i + 1] < y) i++; return i + (y - G.ys[i]) / (G.ys[i + 1] - G.ys[i]); }, rFront = rowAt(C.low);
    for (let k = 0; k < N; k++) {
      const th = k / N * TAU, f = Math.pow((1 + Math.cos(th)) / 2, C.p);   // th 0 = front, f: 1 at the front, 0 at the back
      const p = new THREE.Vector3(), n = new THREE.Vector3();
      this.shirtAt(G, rBack - (rBack - rFront) * f, (th / TAU + 0.5) * G.TC, p, n);
      pts.push(p.addScaledVector(n, C.lift * s)); nrms.push(n);
    }
    const curve = new THREE.CatmullRomCurve3(pts, true), M_ = Math.round(curve.getLength() / (C.pitch * s)), links = [];
    const t = new THREE.Vector3(), n = new THREE.Vector3(), bn = new THREE.Vector3(), w = new THREE.Vector3(), mtx = new THREE.Matrix4();
    for (let i = 0; i < M_; i++) {
      const u = i / M_, p = curve.getPointAt(u); curve.getTangentAt(u, t);
      n.copy(nrms[Math.round(u * N) % N]); bn.crossVectors(t, n).normalize(); n.crossVectors(bn, t).normalize();
      const g = new THREE.TorusGeometry(0.0105 * s, 0.0045 * s, 5, 8); g.scale(1.35, 1, 1);
      if (i % 2) mtx.makeBasis(t, n, w.crossVectors(t, n)); else mtx.makeBasis(t, bn, n);   // links alternate flat and edge-on
      g.applyMatrix4(mtx); g.translate(p.x, p.y, p.z);
      links.push([g, o.chain === 'gold' ? (i % 2 ? 0xc9962a : 0xf2d27a) : (i % 2 ? 0xc4cad2 : 0xeef1f5)]);
    }
    const grp = new THREE.Group(); grp.add(mergedColored(links));
    // the pendant hangs from the bottom of the loop, lying on the chest
    const p0 = new THREE.Vector3(), n0 = new THREE.Vector3(); this.shirtAt(G, rFront - C.drop, G.TC / 2, p0, n0);
    const pg = new THREE.Group(); chainPendant(o, pg, 0, 0); pg.scale.setScalar(s); pg.position.copy(p0).addScaledVector(n0, C.lift * s * 0.6);
    pg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n0); grp.add(pg);
    grp.traverse(m => { if (m.isMesh) m.castShadow = true; });
    // built in world space at rest: hang it on the torso mount so it moves with the chest
    R.mTorso.updateMatrixWorld(true); grp.matrixAutoUpdate = false; grp.matrix.copy(R.mTorso.matrixWorld).invert(); return grp;
  },
  // the big print across the back, printed onto the shirt: a patch cut from the shirt itself, so it bends with it
  backDecal(R, o) { const pt = this.backDecalParts(R.shirt.geometry, o); if (pt) R.backPrint = this.addSkinned(R, pt.geo, pt.mat); },
  addSkinned(R, geo, mat) { const m = new THREE.SkinnedMesh(geo, mat); m.bind(R.mesh.skeleton, R.mesh.bindMatrix); m.frustumCulled = false; R.mesh.parent.add(m); return m; },
  backDecalParts(g, o) {
    const T = g.userData.torso; if (!T) return null;
    const P = g.attributes.position, Nm = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, BP = BACK_PRINT_SKN;
    const pos = [], uv = [], nrm = [], si = [], sw = [], index = [], seen = new Map();
    const inside = k => P.getZ(k) < BP.zc && Math.abs(P.getX(k)) < BP.w * 0.62 && Math.abs(P.getY(k) - BP.y) < BP.h * 0.62;
    const vid = k => {
      if (seen.has(k)) return seen.get(k);
      const x = P.getX(k), y = P.getY(k), z = P.getZ(k), nx = Nm.getX(k), ny = Nm.getY(k), nz = Nm.getZ(k), sg = nz < 0 ? 1 : -1;   // push out the back
      pos.push(x + nx * sg * BP.lift, y + ny * sg * BP.lift, z + nz * sg * BP.lift); nrm.push(nx * sg, ny * sg, nz * sg);
      uv.push(0.5 - x / BP.w, (y - BP.y) / BP.h + 0.5);
      si.push(SI.getX(k), SI.getY(k), SI.getZ(k), SI.getW(k)); sw.push(SW.getX(k), SW.getY(k), SW.getZ(k), SW.getW(k));
      seen.set(k, pos.length / 3 - 1); return pos.length / 3 - 1;
    };
    const W1 = T.TC + 1;
    for (let i = 0; i < T.RN - 1; i++) for (let j = 0; j < T.TC; j++) {
      const a = i * W1 + j, b = a + 1, c = a + W1, d = c + 1;
      if (![a, b, c, d].every(inside)) continue;
      const A = vid(a), B = vid(b), C = vid(c), D = vid(d); index.push(A, C, B, B, C, D);
    }
    if (!index.length) return null;
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); dg.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); dg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    dg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); dg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); dg.setIndex(index);
    const tex = new THREE.CanvasTexture(backPrintCanvas(o.back, o.backFill || '#111114', o.backEdge || '#e8731e')); tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    const mat = new THREE.MeshLambertMaterial({ map: tex, skinning: true, transparent: true, alphaTest: 0.04, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    return { geo: dg, mat };
  },
  // ---- outfit pieces for the light bodies of nearby bots and players, built once per outfit and shared:
  // the whole head (hair, hats, horns, helmet, eyes, glasses) merged into a couple of meshes, the chain, the back print
  _kits: new Map(),
  headKit(outfit, body) {
    const key = outfit + ':' + body; if (this._kits.has(key)) return this._kits.get(key);
    let kit = null;
    try {
      const A = buildCharacter({ outfit, body, backpack: 'none', pickaxe: 'pick', glider: 'sail', wrap: 'none' }, true), head = A.head;
      head.position.set(0, 0, 0); head.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(head.matrixWorld).invert(), opaque = [], glow = [], keep = [];
      head.traverse(m => {
        if (!m.isMesh || !m.visible) return;
        const mat = m.material, rel = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), plain = mat && !Array.isArray(mat) && !mat.map && !mat.transparent;
        if (plain && mat.vertexColors) { keep.push([m, rel]); return; }   // already merged with its own colours (dreads, spikes)
        if (plain && (mat.isMeshLambertMaterial || mat.isMeshPhongMaterial)) opaque.push([m.geometry.clone().applyMatrix4(rel), mat.color.getHex()]);
        else if (plain && mat.isMeshBasicMaterial) glow.push([m.geometry.clone().applyMatrix4(rel), mat.color.getHex()]);
        else keep.push([m, rel]);
      });
      kit = new THREE.Group();
      if (opaque.length) kit.add(mergedColored(opaque));
      if (glow.length) { const gm = mergedColored(glow); gm.material = new THREE.MeshBasicMaterial({ vertexColors: true }); gm.castShadow = false; kit.add(gm); }
      for (const [m, rel] of keep) { const c = new THREE.Mesh(m.geometry, m.material); c.matrixAutoUpdate = false; c.matrix.copy(rel); c.renderOrder = m.renderOrder; c.castShadow = m.castShadow; kit.add(c); }
    } catch (e) { console.warn('FortDay head kit', outfit, e); kit = null; }
    this._kits.set(key, kit); return kit;
  },
  _chains: new Map(), _prints: new Map(), _cargo: new Map(),
  // cargo pants: a pocket with a flap and two buttons on the outside of each thigh, and bunched hems above the boots
  cargoParts(o, build) {
    const key = o.id + ':' + build; if (this._cargo.has(key)) return this._cargo.get(key);
    const S = this.shellOf(build, o).attributes.position, pc = new THREE.Color(o.pants);
    const tone = k => pc.clone().multiplyScalar(k).getHex();
    const slice = (side, y0) => { let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (let i = 0; i < S.count; i++) { const x = S.getX(i) * side, y = S.getY(i); if (x < 0.02 || Math.abs(y - y0) > 0.014 || y > 1.0) continue; const z = S.getZ(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { x0, x1, z0, z1, xc: (x0 + x1) / 2, zc: (z0 + z1) / 2, rx: (x1 - x0) / 2, rz: (z1 - z0) / 2 }; };
    const out = {};
    for (const b of ['thigh_l', 'thigh_r', 'calf_l', 'calf_r']) {
      const side = this.frames[b].side, L = [];
      if (b.startsWith('thigh')) {
        const py = 0.6, sl = slice(side, py), x = side * (sl.x1 + 0.011), z = sl.zc + 0.004;
        L.push([new THREE.BoxGeometry(0.026, 0.13, 0.115).translate(x, py, z), tone(0.92)]);                       // pocket
        L.push([new THREE.BoxGeometry(0.03, 0.036, 0.124).translate(x + side * 0.003, py + 0.06, z), tone(0.78)]);  // flap
        for (const dz of [-0.032, 0.032]) L.push([new THREE.SphereGeometry(0.008, 8, 6).translate(x + side * 0.02, py + 0.055, z + dz), 0x2a2018]);   // snap buttons
        L.push([new THREE.BoxGeometry(0.006, 0.09, 0.004).translate(x + side * 0.014, py - 0.005, z), tone(0.7)]); // pleat down the middle
      } else {
        const sl = slice(side, 0.372), r = (sl.rx + sl.rz) / 2;
        for (const [hy, k, c] of [[0.352, 1.16, 0.84], [0.385, 1.1, 0.9]]) { const g = new THREE.TorusGeometry(r * k, 0.017, 6, 24).rotateX(Math.PI / 2); g.scale(sl.rx / r, 1, sl.rz / r); g.translate(side * sl.xc, hy, sl.zc); L.push([g, tone(c)]); }
      }
      out[b] = mergedColored(L);
    }
    this._cargo.set(key, out); return out;
  },
  cargoOn(R, o, build) {
    for (const m of R.cargo || []) m.parent && m.parent.remove(m); R.cargo = [];
    if (!o.cargo) return;
    const parts = this.cargoParts(o, build);
    for (const b in parts) { const m = parts[b].clone(); R.mLeg[b].add(m); R.cargo.push(m); }
  },
  restRig(build) { const T = this._rest || (this._rest = this.base(this.material(COS.outfit[0]), false)); this.setBody(T, build); T.root.updateMatrixWorld(true); return T; },
  dressLite(R, o, look) {
    const build = this.buildFor(o, look.body), pf = Perf.on;
    if (R.kit) { R.mHead.remove(R.kit); R.kit = null; }
    if (R.chain) { R.mTorso.remove(R.chain); R.chain = null; }
    if (R.backPrint) { R.backPrint.parent && R.backPrint.parent.remove(R.backPrint); R.backPrint = null; }
    // box-headed outfits tuck the real head away inside the box (as on the full body)
    if (!R._mh0) R._mh0 = { p: R.mHead.position.clone(), s: R.mHead.scale.clone() };
    R.B.head.scale.setScalar(1); R.mHead.position.copy(R._mh0.p); R.mHead.scale.copy(R._mh0.s);
    if (o.head) { const k = 0.3; R.B.head.scale.setScalar(k); R.mHead.position.multiplyScalar(1 / k); R.mHead.scale.multiplyScalar(1 / k); }
    const kit = pf && !o.head ? null : this.headKit(o.id, look.body === 'man' ? 'man' : 'woman');
    if (kit) { R.kit = kit.clone(); R.mHead.add(R.kit); }
    R.face.visible = !R.kit;
    this.cargoOn(R, pf ? {} : o, build);
    if (pf) return;
    if (o.chain) { const k = o.id + ':' + build; if (!this._chains.has(k)) this._chains.set(k, this.chainGroup(this.restRig(build), o)); const c = this._chains.get(k); if (c) { R.chain = c.clone(); R.mTorso.add(R.chain); } }
    if (o.back) { const k = o.id + ':' + build; if (!this._prints.has(k)) this._prints.set(k, this.backDecalParts(this.shellOf(build, o), o)); const p = this._prints.get(k); if (p) R.backPrint = this.addSkinned(R, p.geo, p.mat); }
  },
  // ---- light character for nearby bots: body, face, hair, backpack, plain gun, glider
  makeLite() {
    const G = rigGeo(), R = this.base(this.material(COS.outfit[0]), false);
    R.lite = true;
    R.face = new THREE.Mesh(G.face, lam(0x1c1612)); R.mHead.add(R.face);
    R.pack = new THREE.Mesh(G.pack, lam(0x6b5a3a)); R.pack.position.set(0, -0.05, 0.01); R.mTorso.add(R.pack);
    R.gun = new THREE.Group(); R.gunBox = new THREE.Mesh(G.gun, GUN_MAT); R.gunBox.scale.setScalar(0.85); R.gun.add(R.gunBox); R.body.add(R.gun);
    R.glider = new THREE.Group(); R.glider.position.set(0, 3.2, 0); R.glider.rotation.x = 0.12; R.gliderMesh = new THREE.Mesh(G.glider, lam(0x3aa8ff)); R.glider.add(R.gliderMesh); R.body.add(R.glider);
    R.pick = new THREE.Group(); R.held = new THREE.Group();
    for (const m of [R.face, R.pack, R.gunBox]) m.castShadow = true;
    return R;
  },
  _gliderMats: {},
  buildFor(o, body) { return !o.personal && body === 'woman' ? 'woman' : (o.build || 'average'); },
  shellOf(build, o) {
    const v = this.variants[build] || this.variants.average; if (!(o && o.baggy) || !this._shellArgs) return v.shell;
    if (!v.baggy) { const A = this._shellArgs, B = this.BUILDS[build]; let P = A.P;
      if (B) { const f = this.shapeOf(Object.assign({}, B, { bust: 0 })); P = new THREE.Float32BufferAttribute(new Float32Array(A.P.array), 3); for (let i = 0; i < P.count; i++) { const q = f(P.getX(i), P.getY(i), P.getZ(i), A.reg[i]); P.setXYZ(i, q[0], q[1], q[2]); } }
      v.baggy = this.buildShirt(P, A.reg, A.SI, A.SW, A.bones, A.idx, { baggy: true, bust: B && B.bust }); }
    return v.baggy;
  },
  setBody(R, build, o) { const v = this.variants[build] || this.variants.average; R.mesh.geometry = v.geo; R.shirt.geometry = this.shellOf(build, o); R.bodyK = (this.BUILDS[build] || {}).k || 1; R.build = build; },
  setLook(R, look) {
    const o = look.vaerius ? Vaerius.outfit() : look.hench ? Vaerius.henchOutfit() : cosById('outfit', look.outfit || 'ranger'); R.outfitId = o.id;   // Vaerius wears his own black and purple (src/86c_voidgauntlets.js)
    this.setBody(R, this.buildFor(o, look.body), o);
    R.mesh.material = R.shirt.material = this.material(o);
    if (R.lite) this.dressLite(R, o, look);
    R.pack.material = lam(look.pack ?? 0x6b5a3a);
    const gc = look.glider ?? 0x3aa8ff; R.gliderMesh.material = this._gliderMats[gc] || (this._gliderMats[gc] = new THREE.MeshLambertMaterial({ color: gc, side: THREE.DoubleSide }));
  },
  base(mat, full) {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const model = THREE.SkeletonUtils.clone(this.gltf.scene); model.scale.setScalar(this.K); body.add(model);
    const R = { root, body, model, skinned: true, B: {}, eq: {} };
    model.traverse(o => { if (o.isBone) R.B[o.name] = o; if (o.isSkinnedMesh) { R.mesh = o; o.material = mat; o.frustumCulled = false; o.castShadow = true; } });
    const mount = f => { const g = new THREE.Group(); g.position.copy(f.p); g.quaternion.copy(f.q); g.scale.copy(f.s); R.B[f.bone].add(g); return g; };
    R.mHead = mount(this.frames.head); R.mTorso = mount(this.frames.torso); R.mHandR = mount(this.frames.handR); R.mHandL = mount(this.frames.handL);
    R.mLeg = {}; for (const b of ['thigh_l', 'thigh_r', 'calf_l', 'calf_r']) R.mLeg[b] = mount(this.frames[b]);
    R.shirt = new THREE.SkinnedMesh(this.shellGeo, mat); R.shirt.bind(R.mesh.skeleton, R.mesh.bindMatrix); R.shirt.frustumCulled = false; R.shirt.castShadow = true; R.mesh.parent.add(R.shirt);
    R.mixer = new THREE.AnimationMixer(model);
    R.L = { set: 'L', cur: null, act: null, acts: {} }; R.U = { set: 'U', cur: null, act: null, acts: {} };
    R.st = { legYaw: 0, lastShot: -99, shootT: 0, pickT: 0, lastPick: 0, aim: 0, fresh: true };
    return R;
  },
  play(R, layer, name, o = {}) {
    const c = this.clips[name]; if (!c) return null;
    let act = layer.acts[name];
    if (!act) { act = layer.acts[name] = R.mixer.clipAction(c[layer.set]); }
    act.timeScale = o.ts ?? 1;
    if (layer.cur === name && !o.restart) return act;
    const prev = layer.act;
    act.reset(); act.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); act.clampWhenFinished = !!o.once;
    act.time = (o.t0 || 0) * c.dur; act.play();
    const fade = R.st.fresh ? 0 : (o.fade ?? 0.18);
    if (prev && prev !== act) { if (fade > 0) act.crossFadeFrom(prev, fade, false); else prev.stop(); }
    layer.cur = name; layer.act = act; return act;
  },
  TWIST: ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'],   // re-set every frame (procedural turns and the two-hand grip)
  reset(R) { if (R.pure) this.TWIST.forEach((n, i) => R.B[n].quaternion.copy(R.pure[i])); R.mixer.stopAllAction(); R.L.cur = R.U.cur = null; R.L.act = R.U.act = null; R.st.fresh = true; R.st.legYaw = 0; R.st.rev = false; R.st.vy = null; },
  emoteClip: { hiphop: 'HipHop', groove: 'Dance_Body_Roll', robot: 'Dance_Charleston', jacks: 'Jumping_Jacks', wave: 'Greeting', airguitar: 'Dance_Simple', micdrop: 'Victory',
    spin: 'Dance_Simple', bounce: 'Dance_Simple', headbang: 'Dance_Charleston', flex: 'Victory', slowmo: 'Dance_Body_Roll', tornado: 'Dance_Charleston', spitbars: 'Idle_A' },
  emoteSpeed: { bounce: 1.6, headbang: 1.35, flex: 0.55, slowmo: 0.32, tornado: 1.5, spin: 1.1, spitbars: 0.6 },
  // the move layered on top of an emote's clip: turn (yaw), lift (height) and bends at the spine, neck and arms
  emoteMove(id, t) {
    const m = { yaw: 0, lift: 0, spine: 0, neck: 0, armL: 0, armR: 0, foreL: 0, foreR: 0 };
    if (id === 'spin') { const k = (t % 2.4) / 2.4; m.yaw = k < 0.5 ? (1 - Math.cos(k * 2 * Math.PI)) * Math.PI : TAU; m.lift = k < 0.5 ? Math.sin(k * 2 * Math.PI) * 0.12 : 0; }
    else if (id === 'bounce') { const b = Math.abs(Math.sin(t * Math.PI * 2.1)); m.lift = b * 0.16; m.spine = -0.12 + b * 0.18; m.armL = -0.5 * b; m.armR = -0.5 * b; }
    else if (id === 'headbang') { const b = Math.sin(t * Math.PI * 4); m.neck = 0.25 + b * 0.38; m.spine = 0.2 + b * 0.15; }
    else if (id === 'flex') { const k = Math.min(1, t * 2); m.armL = -1.4 * k; m.armR = -1.4 * k; m.spine = -0.12 * k; m.yaw = Math.sin(t * 1.2) * 0.35; }
    else if (id === 'slowmo') { m.yaw = Math.sin(t * 0.7) * 0.5; m.lift = Math.sin(t * 0.9) * 0.05 + 0.04; }
    else if (id === 'spitbars') {   // rapping: mic hand up at the mouth, the other hand pointing and pumping on the beat, head nodding, a little bounce and sway
      const bt = t * Math.PI * 3, beat = Math.pow(Math.abs(Math.sin(bt)), 2), bar = Math.floor(t / 2.7) % 2;
      m.armR = -1.25; m.foreR = -1.9;
      m.armL = -0.9 - beat * 0.55 - (bar ? 0.3 : 0); m.foreL = -0.3 - beat * 0.55;
      m.neck = 0.1 + beat * 0.28; m.spine = 0.06 + beat * 0.05; m.lift = beat * 0.04; m.yaw = Math.sin(t * 1.15) * 0.32;
    }
    else if (id === 'tornado') { m.yaw = t * 5.5; m.lift = Math.abs(Math.sin(t * 5.5)) * 0.1; m.armL = -1.2; m.armR = -1.2; }
    return m;
  },
  // a crawling player glows red so everyone can see they are hurt
  redTint(R, a) {
    if (R.juice || R.maria || R.wardenBody || R.bunny || R.elf || R.santaBody) return;   // the detailed bodies (Juice Earth, Maria, the Warden, BIG CHUNGUS, Santa's Slave, Santa) glow on their own
    const want = !!(a.crawl && a.alive);
    if (want) {
      const base = R._redBase && R.mesh.material === R._redMat ? R._redBase : R.mesh.material;
      if (!R._redMat || R._redBase !== base) { if (R._redMat) R._redMat.dispose(); R._redBase = base; R._redMat = base.clone(); R._redMat.emissive = new THREE.Color(0x9a0000); }
      R._redMat.emissiveIntensity = 0.55 + 0.35 * Math.sin(performance.now() / 180);
      if (R.mesh.material !== R._redMat) R.mesh.material = R.shirt.material = R._redMat;
    } else if (R._redMat && R.mesh.material === R._redMat) { R.mesh.material = R.shirt.material = R._redBase; }
  },
  animate(R, a, dt) {
    const st = R.st, L = R.L, U = R.U;
    Guard.run('mixamo clips', () => ExtraClips.track(R, a, dt));   // drops, hits and blades coming out (src/79n_mixclips.js)
    Guard.run('cel shading', () => Toon.rig(R));   // flat bands of light and a dark outline (src/79z_toon.js)
    // bots turn smoothly instead of snapping to a new target; the player's body follows the aim exactly
    if (st.vy == null || a.isPlayer || st.fresh) st.vy = a.yaw;
    else { const d = Math.atan2(Math.sin(a.yaw - st.vy), Math.cos(a.yaw - st.vy)); st.vy += d * Math.min(1, dt * 12); }
    if (a.winQ > 0 && a.winYaw != null) st.vy = a.winYaw;   // diving through a window: the body faces the way through (src/34k_cabinwindows.js)
    R.root.position.set(a.pos.x, a.pos.y, a.pos.z); R.root.rotation.y = st.vy; R.root.scale.setScalar((a.scale || 1) * BODY_SCALE * (R.bodyK || 1));
    const cy = Math.cos(st.vy), sy = Math.sin(st.vy), lx = a.vel.x * cy - a.vel.z * sy, lz = a.vel.x * sy + a.vel.z * cy, sp = Math.hypot(lx, lz);
    const it = a.inv[a.slot], gun = !!it && it.kind === 'weapon', held = (it && it.hid) || null;
    let base = 'Idle_A', ts = 1, full = null, legYaw = 0, aim = false, showGun = false, showPick = false, showHeld = false, glider = false, oy = 0;
    if (!a.alive) full = 'Death_A';
    else if (a.state === 'sky') full = 'Flying_Forward';
    else if (a.state === 'glide') { full = 'Glide'; glider = true; oy = 0.04; }
    else if (a.emote) { full = this.emoteClip[a.emote] || 'Dance_Simple'; if (!this.clips[full]) full = 'Dance_Simple'; ts = this.emoteSpeed[a.emote] || 1; }
    else if (a.mantleT > 0) full = 'ClimbUp_1m_RM';
    else if (a.crawl && !a.inWater) { const mx = ExtraClips.ok('Crawl_Low'); full = mx ? 'Crawl_Low' : 'Crawl'; ts = sp > 0.3 ? clamp(sp / (mx ? MX_CRAWL_PACE : 1.2), 0.6, mx ? 2.6 : 1.5) : 0.08; showHeld = !!held && held === 'medkit'; }
    else if (a.hardT > Match.time && a.onGround && ExtraClips.ok('HardLand')) { full = 'HardLand'; showGun = !!gun; showPick = !it || it.kind === 'pick'; }   // crumpled from a hard landing, getting up
    else if (st.mxLand > 0 && a.onGround && !a.inWater && ExtraClips.ok('JumpDown_Land')) { full = 'JumpDown_Land'; showGun = !!gun; showPick = !it || it.kind === 'pick'; aim = gun; }   // landing a drop
    else if (st.mxGrab > 0 && a.onGround && !a.inWater && sp < 2.5 && ExtraClips.ok('Grab_Mx')) { full = 'Grab_Mx'; ts = MX_GRAB_TS; showGun = !!gun; showPick = !it || it.kind === 'pick'; }   // picking something up off the floor
    else if (a.inWater) { full = sp > 1 ? 'Swim_Fwd' : 'Swim_Idle'; ts = sp > 1 ? clamp(sp / 2.5, 0.7, 1.6) : 1; oy = sp > 1 ? -0.1 : -0.55; }
    else {
      if (!a.onGround) { if (a.longJ || a.winQ > 0) { base = 'Idle_A'; ts = 0.2; } else if (ExtraClips.dropping(R, a)) { base = 'JumpDown_Air'; ts = 0.35; } else if (st.mxJump && ExtraClips.ok('Jump_Mx')) { base = 'Jump_Mx'; ts = MX_JUMP_TS; } else base = 'Jump_air'; }   // a sprint-jump poses from a neutral stance (the jump clip throws the arms out sideways)
      else if ((st.landT || 0) > 0.14) { base = 'Idle_A'; ts = 0.2; }   // landing it: both feet down for a moment, then run on
      else if (sp > 0.6) {
        // legs lean toward the run direction (at most ~40 degrees); running backwards switches with hysteresis so it never flip-flops
        let ph = Math.atan2(lx, lz);
        st.rev = st.rev ? Math.abs(ph) > Math.PI / 2 + 0.1 : Math.abs(ph) > Math.PI / 2 + 0.6;
        const rev = st.rev; if (rev) ph = Math.atan2(Math.sin(ph - Math.PI), Math.cos(ph - Math.PI));
        legYaw = clamp(ph, -0.7, 0.7);
        const mxW = ExtraClips.ok('Walk_Mx'), mxR = ExtraClips.ok('Run_Mx');   // the uploaded walk and run (src/79n_mixclips.js)
        if (sp < 2.6) { base = mxW ? 'Walk_Mx' : 'Walk'; ts = clamp(sp / (mxW ? MX_WALK_PACE : 1.2), 0.7, 1.7); } else if (sp < 5.0) { base = 'Jog'; ts = clamp(sp / 3.6, 0.7, 1.6); }
        else if (sp < 8 && mxR) { base = 'Run_Mx'; ts = clamp(sp / MX_RUN_PACE, 0.9, 1.8); } else { base = 'Sprint'; ts = clamp(sp / 5.4, 0.8, 2.0); }
        if (rev) ts = -ts;
      }
      else if (!R.bunny && ExtraClips.ok('Idle_Mx')) base = 'Idle_Mx';   // standing still: the uploaded idle (src/79n_mixclips.js)
      showGun = !!gun; showPick = !it || it.kind === 'pick'; showHeld = !gun && !showPick && !!held;
      aim = gun;
    }
    {   // sprinting with a gun: held up in the right hand, muzzle to the sky (st.sprUp decides; R.sprK eases in and out)
      const w = gun && WEAPONS[it.wid], ty = w && w.type;
      const fast = sp > (st.sprUp ? 7.0 : 7.5) && !st.rev && a.onGround && a.state === 'ground' && !a.inWater && !a.crawl && !a.crouch && !full;
      st.sprUp = !!(fast && w && !w.melee && !w.voidg && ty !== 'rocket' && ty !== 'katana' && !(a.input && a.input.ads) && !(a.reloadT > 0) && !((st.shootT || 0) > 0) && !(R.drawT > 0) && !a.emote && !R.bunny);
      R.sprK = clamp((R.sprK || 0) + (st.sprUp ? dt * 7 : -dt * 10), 0, 1);
    }
    if (R.bunny) { const o = BunnyModel.moves(R, a, dt, base, full, ts, sp, gun); base = o.base; ts = o.ts; if (o.noTool) showPick = showHeld = false; }   // BIG CHUNGUS's own walk, crouch and idles
    this.redTint(R, a);
    // ---- lower body
    const once = full === 'ClimbUp_1m_RM' || full === 'Death_A' || full === 'JumpDown_Land' || full === 'HardLand' || full === 'Grab_Mx'; if (full === 'Death_A') ts = 1.5;
    const mxSl = !full && st.mxSlash > 0 && gun && ExtraClips.ok('SwordAttack'), mxSlRe = mxSl && st.mxSlashNew; if (mxSl) st.mxSlashNew = false;   // a blade's swing (src/79n_mixclips.js)
    if (mxSl && sp < 1.5 && a.onGround) { base = 'SwordAttack'; ts = MX_SLASH_TS; }
    const mxJRe = base === 'Jump_Mx' && st.mxJumpNew; if (base === 'Jump_Mx') st.mxJumpNew = false;   // (each jump starts the clip again)
    const mxRe = (full === 'JumpDown_Land' && st.mxLandNew) || (full === 'HardLand' && st.mxHardN !== a.hardN) || (full === 'Grab_Mx' && st.mxGrabNew); if (full === 'JumpDown_Land') st.mxLandNew = false; if (full === 'Grab_Mx') st.mxGrabNew = false; if (full === 'HardLand') st.mxHardN = a.hardN;
    if (full) { this.play(R, L, full, { ts, once, restart: mxRe, fade: full === 'JumpDown_Land' || full === 'HardLand' || full === 'Grab_Mx' ? 0.08 : 0.15 }); }
    else this.play(R, L, base, { ts, once: base === 'JumpDown_Air' || base === 'SwordAttack' || base === 'Jump_Mx', restart: (base === 'SwordAttack' && mxSlRe) || mxJRe, fade: base === 'Jump_air' || base === 'Jump_Mx' || base === 'JumpDown_Air' || a.longJ ? 0.1 : 0.2 });
    if (L.act && !full) L.act.timeScale = ts;
    // ---- upper body
    if (full) { const ua = this.play(R, U, full, { ts, once, restart: mxRe, fade: 0.15 }); if (ua && L.act) ua.time = L.act.time; }
    else if (mxSl) { const ua = this.play(R, U, 'SwordAttack', { once: true, restart: mxSlRe, ts: MX_SLASH_TS, fade: 0.05 }); if (ua && base === 'SwordAttack' && L.act) ua.time = L.act.time; }
    else if (st.mxDraw > 0 && gun && ExtraClips.ok('DrawSword')) { this.play(R, U, 'DrawSword', { once: true, restart: st.mxDrawNew, fade: 0.06 }); st.mxDrawNew = false; }   // a blade comes out
    else if (st.mxHit > 0 && !(st.shootT > 0) && !(a.reloadT > 0) && ExtraClips.ok('HitReact')) { this.play(R, U, 'HitReact', { once: true, restart: st.mxHitNew, ts: 1.6, fade: 0.06 }); st.mxHitNew = false; }   // a flinch when hit
    else if (gun) {
      if (a.lastShotT !== st.lastShot) { if (!st.fresh) { st.shootT = 0.24; this.play(R, U, 'Pistol_Shoot', { once: true, restart: true, ts: 1.6, fade: 0.05 }); } st.lastShot = a.lastShotT; }
      st.shootT -= dt;
      if (a.reloadT > 0) this.play(R, U, 'Pistol_Reload', { ts: 1.25 });
      else if (st.shootT <= 0) this.play(R, U, 'Pistol_Idle', { fade: 0.15 });
    } else if (showPick && a.pickAnim > st.lastPick + 0.01) {
      st.pickT = 0.44; this.play(R, U, 'Chop_Tree', { once: true, restart: true, ts: 2.1, t0: 0.08, fade: 0.06 });
    } else if (showHeld && a.useT > 0) this.play(R, U, 'Consume', { fade: 0.2 });
    st.lastPick = a.pickAnim; st.pickT -= dt;
    if (!full && !gun && st.pickT <= 0 && !(showHeld && a.useT > 0) && !(st.mxHit > 0 && ExtraClips.ok('HitReact'))) {
      const ua = this.play(R, U, base, { ts, fade: a.longJ ? 0.1 : 0.2 }); if (ua && L.act) { ua.time = L.act.time; ua.timeScale = L.act.timeScale; }
    }
    // The mixer only rewrites a bone when its animated value changes, so a held pose (gun stances) would keep last
    // frame's extra twist and bend and pile them up every frame. Put back the pure animation pose first, then animate.
    const TW = this.TWIST;
    if (R.pure) for (let i = 0; i < TW.length; i++) R.B[TW[i]].quaternion.copy(R.pure[i]);
    R.mixer.update(dt); st.fresh = false;
    if (!R.pure) R.pure = TW.map(() => new THREE.Quaternion());
    for (let i = 0; i < TW.length; i++) R.pure[i].copy(R.B[TW[i]].quaternion);
    // ---- turn the legs toward the run direction, keep the chest on the aim, bend the spine to the aim pitch
    st.legYaw += (legYaw - st.legYaw) * Math.min(1, dt * 7);
    st.aim += ((aim ? 1 : 0) - st.aim) * Math.min(1, dt * 12);
    const B = R.B, pitch = a.pitch || 0, Q = _cmQ.copy(B.root.quaternion);
    const turn = (bone, axis, ang) => { if (Math.abs(ang) < 1e-4) return; _cmV.copy(axis).applyQuaternion(_cmQi.copy(Q).conjugate()); _cmQ2.setFromAxisAngle(_cmV, ang); bone.quaternion.premultiply(_cmQ2); };
    turn(B.pelvis, Y_AXIS, st.legYaw); Q.multiply(B.pelvis.quaternion);
    turn(B.spine_01, Y_AXIS, -st.legYaw * 0.5); turn(B.spine_01, X_AXIS, -pitch * 0.34 * st.aim); Q.multiply(B.spine_01.quaternion);
    turn(B.spine_02, Y_AXIS, -st.legYaw * 0.3); turn(B.spine_02, X_AXIS, -pitch * 0.33 * st.aim); Q.multiply(B.spine_02.quaternion);
    turn(B.spine_03, Y_AXIS, -st.legYaw * 0.2); turn(B.spine_03, X_AXIS, -pitch * 0.33 * st.aim); Q.multiply(B.spine_03.quaternion);
    if (!full) turn(B.neck_01, X_AXIS, -pitch * 0.45 * (1 - st.aim));
    // skydiving: lie flat, or tip nose-down into a dive (turning about the chest, not the feet)
    // ---- crouch: bend at the hips and knees (feet stay under the hips and flat), lean forward a little, and drop the body
    const ck = !full && a.state === 'ground' && !st.bunCrouch ? a.crouchK || 0 : 0;   // (BIG CHUNGUS crouches with his own clips)
    if (ck > 0.01) {
      R.root.updateMatrixWorld(true);
      if (!R.legLen) { const p1 = B.thigh_l.getWorldPosition(new THREE.Vector3()), p2 = B.calf_l.getWorldPosition(new THREE.Vector3()), p3 = B.foot_l.getWorldPosition(new THREE.Vector3()); R.legLen = (p1.distanceTo(p2) + p2.distanceTo(p3)) / R.root.scale.y; }
      const right = _cmV2.copy(X_AXIS).applyQuaternion(R.root.getWorldQuaternion(_cmQ3));   // the character's right, in the world
      const bend = (bone, ang) => { bone.parent.getWorldQuaternion(_cmQ3).invert(); _cmV.copy(right).applyQuaternion(_cmQ3); _cmQ2.setFromAxisAngle(_cmV, ang); bone.quaternion.premultiply(_cmQ2); bone.updateMatrixWorld(true); };
      const th = 0.9 * ck;
      bend(B.spine_01, 0.28 * ck);
      for (const sd of ['_l', '_r']) { bend(B['thigh' + sd], -th); bend(B['calf' + sd], 2 * th); bend(B['foot' + sd], -th); }
      oy -= R.legLen * (1 - Math.cos(th));
    }
    // ---- running stays on the ground: the walk, jog and sprint clips bound high (the hips rise and fall up to a quarter of
    // a metre and both feet leave the ground for much of each stride, like a jump on the moon), so while running the lower
    // foot is held down by most of how far it lifts (a little of the hop stays). BIG CHUNGUS runs on his own model.
    {
      const run = !full && a.alive && a.state === 'ground' && a.onGround && !a.longJ && !(a.winQ > 0) && !(st.landT > 0) && !R.bunny && (base === 'Walk' || base === 'Jog' || base === 'Sprint' || base === 'Walk_Mx' || base === 'Run_Mx');
      st.runK = (st.runK || 0) + ((run ? 1 : 0) - (st.runK || 0)) * Math.min(1, dt * 8);
      const k = st.runK * RUN_HOP_KEEP;
      if (k > 0.005 && B.foot_l && B.foot_r) {
        R.body.position.set(0, oy, 0); R.body.rotation.x = 0; R.root.updateMatrixWorld(true);
        const sc = R.root.scale.y, ground = R.root.matrixWorld.elements[13] + LEAP_ANKLE * sc;
        const lift = Math.min(B.foot_l.getWorldPosition(_cmV).y, B.foot_r.getWorldPosition(_cmV2).y) - ground;
        if (lift > 0) oy -= lift / sc * k;
      }
    }
    // ---- emote moves layered on the clip (spins, hops, head nods, flexes)
    if (a.emote && a.alive && this.emoteSpeed[a.emote] != null) {
      const mv = this.emoteMove(a.emote, a.emoteT || 0); R.root.updateMatrixWorld(true);
      const right = _cmV2.copy(X_AXIS).applyQuaternion(R.root.getWorldQuaternion(_cmQ3));
      const bend = (bone, ang) => { if (!bone || Math.abs(ang) < 1e-4) return; bone.parent.getWorldQuaternion(_cmQ3).invert(); _cmV.copy(right).applyQuaternion(_cmQ3); _cmQ2.setFromAxisAngle(_cmV, ang); bone.quaternion.premultiply(_cmQ2); bone.updateMatrixWorld(true); };
      bend(B.spine_02, mv.spine); bend(B.neck_01, mv.neck); bend(B.upperarm_l, mv.armL); bend(B.upperarm_r, mv.armR); bend(B.lowerarm_l, mv.foreL); bend(B.lowerarm_r, mv.foreR);
      R.root.rotation.y += mv.yaw; oy += mv.lift;
    }
    // ---- sprint-jump: a long-jumper's leap that moves through the whole flight.
    // u runs from take-off (0) through the top of the jump (0.5) to touch-down (1), read from how fast you're rising or falling,
    // and the body flows through five poses (LEAP_KEYS): lean in off the take-off with one knee driven up and the push leg
    // straight back; a wide split stride through the air; the hang at the top (chest open, both arms swept up and out, the
    // back leg swinging through); arms and legs swinging forward on the way down; legs under the body at touch-down.
    // The feet are pulled down to meet the ground as you come in, then the knees soak up the landing and you rise again.
    const lt = !full && a.state === 'ground' && a.longJ && !a.onGround ? 1 : 0;
    if (lt && !st.leapOn) { st.leapOn = true; st.leapT = 0; }
    if (!lt && st.leapOn) { st.leapOn = false; if (a.onGround && a.alive && !full) st.landT = LEAP_LAND; }
    if (lt) { st.leapT += dt; st.leapU = clamp((JUMP * 1.08 - a.vel.y) / (2 * JUMP * 1.08), 0, 1); }
    st.leap = (st.leap || 0) + (lt - (st.leap || 0)) * Math.min(1, dt * (lt ? 18 : 14));
    st.landT = Math.max(0, (st.landT || 0) - dt);
    const lss = x => x * x * (3 - 2 * x), lk = 1 - st.landT / LEAP_LAND;
    const landK = st.landT > 0 ? (lk < 0.22 ? lss(lk / 0.22) : 1 - lss((lk - 0.22) / 0.78)) : 0;   // a quick squash, a slower rise
    let leapPitch = 0;
    if (st.leap > 0.01 || landK > 0.01) {
      R.body.position.set(0, oy, 0); R.body.rotation.x = 0; R.root.updateMatrixWorld(true);   // (measure the feet without last frame's tip and drop)
      const rq = R.root.getWorldQuaternion(_cmQ3), right = _cmV2.copy(X_AXIS).applyQuaternion(rq), fwd = _lpV.set(0, 0, 1).applyQuaternion(rq);
      const turnW = (bone, axis, ang) => { if (!bone || Math.abs(ang) < 1e-4) return; bone.parent.getWorldQuaternion(_lpQ).invert(); _cmV.copy(axis).applyQuaternion(_lpQ); _cmQ2.setFromAxisAngle(_cmV, ang); bone.quaternion.premultiply(_cmQ2); bone.updateMatrixWorld(true); };
      const bend = (bone, ang) => turnW(bone, right, ang), out = (bone, sd, ang) => turnW(bone, fwd, sd === '_l' ? ang : -ang);
      // how far the lower foot is above where it would stand on the ground (the run clip itself has moments with both feet up)
      const sc = R.root.scale.y, ground = R.root.matrixWorld.elements[13] + LEAP_ANKLE * sc;
      const footY = () => Math.min(B.foot_l.getWorldPosition(_lpV2).y, B.foot_r.getWorldPosition(_lpV3).y) - ground;
      const [L, T] = a.leapSide ? ['_l', '_r'] : ['_r', '_l'];
      let plant = 0;
      if (st.leap > 0.01) {
        // the pose at u: a smooth curve through the five key poses (Catmull-Rom)
        const u = st.leapU || 0, K = LEAP_KEYS, U = LEAP_U; let j = 0; while (j < U.length - 2 && u > U[j + 1]) j++;
        const t = clamp((u - U[j]) / (U[j + 1] - U[j]), 0, 1), t2 = t * t, t3 = t2 * t, k = st.leap;
        const P0 = K[Math.max(0, j - 1)], P1 = K[j], P2 = K[j + 1], P3 = K[Math.min(K.length - 1, j + 2)];
        const p = P1.map((x, i) => k * 0.5 * (2 * x + (P2[i] - P0[i]) * t + (2 * P0[i] - 5 * x + 4 * P2[i] - P3[i]) * t2 + (3 * x - P0[i] - 3 * P2[i] + P3[i]) * t3));
        // [spine, chest, neck, lead thigh, lead calf, trail thigh, trail calf, lead foot, trail foot, arm on the trail side, arm on the lead side, their forearms, arms out, whole-body pitch]
        bend(B.spine_01, p[0]); bend(B.spine_03, p[1]); bend(B.neck_01, p[2]);
        bend(B['thigh' + L], p[3]); bend(B['calf' + L], p[4]); bend(B['thigh' + T], p[5]); bend(B['calf' + T], p[6]);
        bend(B['foot' + L], p[7]); bend(B['foot' + T], p[8]);
        if (!gun) {
          out(B['upperarm' + T], T, p[13]); out(B['upperarm' + L], L, p[13]);   // (spread first, then swing: the other way round a raised arm would swing inward)
          bend(B['upperarm' + T], p[9]); bend(B['upperarm' + L], p[10]); bend(B['lowerarm' + T], p[11]); bend(B['lowerarm' + L], p[12]);
        }
        leapPitch = p[14];
        plant = lt ? k * lss(clamp((u - 0.7) / 0.3, 0, 1)) : k;   // coming in to land: bring the feet down to the ground
      }
      if (landK > 0.01) {   // soak up the landing: knees bend deep, the body folds forward, arms come forward for balance
        const th = 0.68 * landK;
        bend(B.spine_01, 0.42 * landK); bend(B.neck_01, -0.25 * landK);
        for (const sd of ['_l', '_r']) { bend(B['thigh' + sd], -th); bend(B['calf' + sd], 2 * th); bend(B['foot' + sd], -th); }
        if (!gun) for (const sd of ['_l', '_r']) { out(B['upperarm' + sd], sd, 0.18 * landK); bend(B['upperarm' + sd], -0.75 * landK); bend(B['lowerarm' + sd], -0.5 * landK); }
        plant = Math.max(plant, Math.min(1, landK * 3));   // feet stay on the ground until you're nearly back up
      }
      if (plant > 0.001) oy -= footY() / sc * plant;
    }
    // ---- diving through a cabin window (src/34k_cabinwindows.js). winQ 0-1: up to the gap, tipping forward until you lie flat,
    // arms reaching out in front, legs straight back. 1-2: through it and down the other side, tucking up and tipping head-down
    // into a roll (or, with no room to roll, swinging the feet back under you to land). 2-3: the roll, coming up onto your feet.
    let winPitch = null, winHip = 0.95;
    {
      const wq = !full && a.state === 'ground' && a.alive ? a.winQ || 0 : 0;
      if (wq > 0) { st.wqRoll = a.winRoll !== false; st.wq = st.wq > 0 ? st.wq + (wq - st.wq) * Math.min(1, dt * 16) : wq; }
      else { if (st.wq > 0 && !st.wqRoll && a.alive) st.landT = LEAP_LAND; st.wq = 0; }   // (landed without a roll: the knees soak it up)
      const q = st.wq;
      if (q > 0) {
        const roll = st.wqRoll, u2 = clamp(q - 1, 0, 1), u3 = clamp(q - 2, 0, 1);
        const reach = q < 1 ? ss01(clamp(q / 0.55, 0, 1)) : roll ? 1 - ss01(clamp((q - 1.25) / 0.6, 0, 1)) : 1 - ss01(u2);
        const tuck = roll ? (q < 2 ? ss01(clamp((q - 1.3) / 0.7, 0, 1)) : 1 - ss01(clamp((u3 - 0.55) / 0.45, 0, 1))) : 0;
        winPitch = q < 1 ? 1.45 * ss01(q) : q < 2 ? (roll ? 1.45 + 1.3 * ss01(u2) : 1.45 * (1 - ss01(u2))) : 2.75 + (TAU - 2.75) * ss01(u3);
        winHip = 0.95 - 0.45 * tuck;
        R.body.position.set(0, 0, 0); R.body.rotation.x = 0; R.root.updateMatrixWorld(true);
        const rq = R.root.getWorldQuaternion(_cmQ3), right = _cmV2.copy(X_AXIS).applyQuaternion(rq), fwd = _lpV.set(0, 0, 1).applyQuaternion(rq);
        const turnW = (bone, axis, ang) => { if (!bone || Math.abs(ang) < 1e-4) return; bone.parent.getWorldQuaternion(_lpQ).invert(); _cmV.copy(axis).applyQuaternion(_lpQ); _cmQ2.setFromAxisAngle(_cmV, ang); bone.quaternion.premultiply(_cmQ2); bone.updateMatrixWorld(true); };
        const bend = (bone, ang) => turnW(bone, right, ang), out = (bone, sd, ang) => turnW(bone, fwd, sd === '_l' ? ang : -ang);
        bend(B.spine_01, -0.12 * reach + 0.75 * tuck); bend(B.spine_03, -0.1 * reach + 0.45 * tuck); bend(B.neck_01, -0.55 * reach + 0.5 * tuck);
        for (const sd of ['_l', '_r']) {
          bend(B['thigh' + sd], 0.12 * reach - 1.95 * tuck); bend(B['calf' + sd], 0.2 * reach + 2.3 * tuck); bend(B['foot' + sd], 0.5 * reach - 0.2 * tuck);
          if (!gun) { out(B['upperarm' + sd], sd, 0.12 * reach + 0.1 * tuck); bend(B['upperarm' + sd], -2.7 * reach - 0.9 * tuck); bend(B['lowerarm' + sd], -0.15 * reach - 1.4 * tuck); }
        }
      }
    }
    if (a.state === 'sky') { const tilt = skyTilt(a), h = 1.3; R.body.rotation.x = tilt; R.body.position.set(0, h - h * Math.cos(tilt), -h * Math.sin(tilt)); }
    else if (winPitch != null) { const h = 0.95; R.body.rotation.x = winPitch; R.body.position.set(0, winHip - h * Math.cos(winPitch), -h * Math.sin(winPitch)); }   // (the dive tips the whole body about the hips, held lower for the roll)
    else { const h = 0.95; R.body.rotation.x = leapPitch; R.body.position.set(0, oy + h - h * Math.cos(leapPitch), -h * Math.sin(leapPitch)); }   // (a leap tips the whole body about the hips)
    R.root.updateMatrixWorld(true);
    if (a.state === 'sky' && !R.lite) skyDivePose(R);   // head-first dive: arms swept back, legs straight together
    // ---- held things
    if (R.lite) {
      const gk = gun ? it.wid + it.rarity : -1; if (R.gunKey !== gk) { R.gunKey = gk; if (gun) R.gunBox.geometry = gunGeo(WEAPONS[it.wid].type, it.rarity, 0x3a3a42, true, WEAPONS[it.wid].vis); }
    } else {
      const gk = gun ? it.wid + it.rarity + R.eq.wrap : null;
      if (gk !== R.gunKey) {
        if (gk && R.gunKey !== undefined && !WEAPONS[it.wid].melee && !WEAPONS[it.wid].voidg) R.drawT = GUN_DRAW_T;   // a gun: pulled from the back
        R.gunKey = gk; while (R.gun.children.length) R.gun.remove(R.gun.children[0]); if (gk) { const gm = WEAPONS[it.wid].voidg ? VoidG.orbModel() : gunModel(it, cosById('wrap', R.eq.wrap).c); gm.scale.setScalar(0.85); gm.traverse(m => { if (m.isMesh) m.castShadow = true; }); R.gun.add(gm); } }
      const hk = showHeld ? held : null;
      if (hk !== R.heldKey) { R.heldKey = hk; while (R.held.children.length) R.held.remove(R.held.children[0]); if (hk) R.held.add(heldModel(hk)); }
    }
    // ---- katana swing: the shoulders twist into the cut, the blade travels a curved diagonal (fast, then slowing) and eases back to guard
    let sw = null;
    if (a.slashT > 0 && gun && WEAPONS[it.wid].melee && a.state === 'ground' && !ExtraClips.ok('SwordAttack')) {   // (the uploaded swing replaces it once loaded: src/79n_mixclips.js)
      const t = SLASH_T - a.slashT, sd = a.slashSide || 1, ss = x => x * x * (3 - 2 * x);
      const s = 1 - Math.pow(1 - clamp((t - 0.035) / 0.14, 0, 1), 3);   // a split second raised high, then the cut
      const w = ss(clamp(t / 0.045, 0, 1)) * (1 - ss(clamp((t - 0.2) / 0.22, 0, 1)));
      sw = { s, w, sd };
      const tw = (bone, ang) => { if (!bone) return; bone.parent.getWorldQuaternion(_cmQ3).invert(); _cmV.set(0, 1, 0).applyQuaternion(_cmQ3); _cmQ2.setFromAxisAngle(_cmV, ang); bone.quaternion.premultiply(_cmQ2); bone.updateMatrixWorld(true); };
      const turnA = sd * (0.42 - 0.95 * s) * w;
      tw(B.spine_02, turnA * 0.45); tw(B.spine_03, turnA * 0.55);
      R.root.updateMatrixWorld(true);
    }
    // ---- drawing a gun (see below): the timer runs here so the shoulders can turn first
    let drawU = 1;
    if (R.drawT > 0 && showGun) {
      R.drawT -= dt; drawU = clamp(1 - R.drawT / GUN_DRAW_T, 0, 1);
      // the right shoulder rolls back a little as the hand reaches behind it, and comes round again with the pull
      const turn = -0.3 * Math.sin(Math.PI * clamp(drawU / DRAW_PULL, 0, 1)), twb = bone => { if (!bone) return; bone.parent.getWorldQuaternion(_cmQ3).invert(); _cmV.set(0, 1, 0).applyQuaternion(_cmQ3); _cmQ2.setFromAxisAngle(_cmV, turn * 0.5); bone.quaternion.premultiply(_cmQ2); bone.updateMatrixWorld(true); };
      twb(B.spine_02); twb(B.spine_03); R.root.updateMatrixWorld(true);
      B.hand_r.getWorldPosition(_drHR); B.hand_l.getWorldPosition(_drHL);   // (where the animation has the hands, to reach from)
    } else if (!showGun) R.drawT = 0;
    R.gun.visible = showGun;
    if (showGun) {
      const hold = GRIP[WEAPONS[it.wid].type];
      const sprK = drawU >= 1 && !sw ? ss01(R.sprK || 0) : 0;
      if (sprK > 0) {   // the free hand pumps with the run, elbow bent, in step with the legs
        const ph = L.act ? (L.act.time / Math.max(0.1, L.act.getClip().duration)) * Math.PI * 2 : 0, sw2 = Math.sin(ph + SPR_ARM_PH);
        B.upperarm_l.getWorldPosition(_cmV); R.body.worldToLocal(_cmV);
        _spHL.set(_cmV.x + 0.06 - 0.03 * sw2, _cmV.y - 0.3 + 0.07 * Math.max(0, sw2), _cmV.z + 0.08 + 0.26 * sw2); R.body.localToWorld(_spHL);
      }
      if (!hold || a.state !== 'ground' || a.inWater || a.crawl) {   // pistols (and swimming/crawling): one hand, as before
        R.mHandR.getWorldPosition(_cmV); R.body.worldToLocal(_cmV);
        R.gun.position.set(_cmV.x, _cmV.y + 0.07 * Math.cos(pitch), _cmV.z - 0.07 * Math.sin(pitch)); R.gun.rotation.set(-pitch, 0, 0);
      } else {   // two hands: the gun sits at the right shoulder along the aim, and both arms reach for it
        B.upperarm_r.getWorldPosition(_cmV); R.body.worldToLocal(_cmV);
        const p = clamp(pitch, -1.1, 1.1) * (hold.pitchK ?? 1), th = -p - (hold.tilt || 0), o = hold.at, c = Math.cos(th), s = Math.sin(th);
        R.gun.position.set(_cmV.x + o[0], _cmV.y + o[1] * c - o[2] * s, _cmV.z + o[1] * s + o[2] * c); R.gun.rotation.set(th, hold.yaw || 0, hold.roll || 0);
      }
      // ---- drawing a gun, in three beats. Reach: it hangs slung flat across his back (muzzle up over the left shoulder),
      // and the right hand reaches high up behind the right shoulder, by the back of the head, for the grip, elbow up at the sky. Pull: hand and gun come up
      // over the shoulder in an arc, the gun turning to face forward as the elbow swings down. Settle: the left hand
      // comes across to take hold and both hands ease into the aim.
      const grip = hold ? hold.rh : DRAW_GRIP1;
      let pullV = 1;
      if (drawU < 1) {
        _drP1.copy(R.gun.position); _drQ1.copy(R.gun.quaternion);
        // slung on the back: the gun's nose points up and to the left, its top facing away from the back
        _drZ.set(0.42, 0.88, -0.12).normalize(); _drY.set(0, 0, -1).addScaledVector(_drZ, -_drZ.z).normalize(); _drX.crossVectors(_drY, _drZ);
        _drQ0.setFromRotationMatrix(_drM.makeBasis(_drX, _drY, _drZ));
        B.upperarm_r.getWorldPosition(_cmV); R.body.worldToLocal(_cmV);
        _drP0.set(_cmV.x + 0.05, _cmV.y + DRAW_UP, _cmV.z - 0.17).sub(_drV.set(grip[0], grip[1], grip[2]).applyQuaternion(_drQ0));   // (so its grip sits high up behind the shoulder, by the back of the head)
        pullV = ss01(clamp((drawU - DRAW_REACH) / (DRAW_PULL - DRAW_REACH), 0, 1));
        R.gun.position.lerpVectors(_drP0, _drP1, pullV);
        R.gun.position.y += DRAW_ARC * Math.sin(pullV * Math.PI); R.gun.position.x -= 0.08 * Math.sin(pullV * Math.PI);   // (lifted up out of the sling, high over the shoulder, and out)
        R.gun.quaternion.copy(_drQ0).slerp(_drQ1, pullV);
      }
      if (sw) {   // blend from the guard pose into the cut and back
        const sd = sw.sd, s = sw.s; _swQ0.copy(R.gun.quaternion);
        _swE.set(lerp(-1.55, 0.8, s) - clamp(pitch, -0.8, 0.8) * 0.5, sd * lerp(1.15, -1.15, s), sd * lerp(0.7, -0.45, s));
        R.gun.quaternion.copy(_swQ0).slerp(_swQ1.setFromEuler(_swE), sw.w);
        R.gun.position.z += 0.15 * Math.sin(s * Math.PI) * sw.w; R.gun.position.y -= 0.07 * s * sw.w; R.gun.position.x -= sd * 0.05 * (1 - 2 * s) * sw.w;
      }
      const twoHands = hold && a.state === 'ground' && !a.inWater && !a.crawl;
      if (sprK > 0) {   // sprinting: the gun comes up in front of his chest, muzzle up and tipped a little forward, the hand at chest height
        const grip = hold ? hold.rh : DRAW_GRIP1;
        _spQ0.copy(R.gun.quaternion); _spQ1.setFromEuler(_spE.set(-1.35, 0.05, 0.04));
        B.upperarm_r.getWorldPosition(_cmV); R.body.worldToLocal(_cmV);
        _spP.set(_cmV.x + SPR_IN, _cmV.y - 0.16, _cmV.z + SPR_FWD).sub(_drV.set(grip[0], grip[1], grip[2]).applyQuaternion(_spQ1));
        R.gun.position.lerp(_spP, sprK); R.gun.quaternion.copy(_spQ0).slerp(_spQ1, sprK);
        R.gun.updateMatrixWorld(true); const bq = R.body.getWorldQuaternion(_ikQ);
        armIK(B.upperarm_r, B.lowerarm_r, B.hand_r, _ikT.set(grip[0], grip[1], grip[2]).applyMatrix4(R.gun.matrixWorld), _ikP.set(-0.45, -1, -0.15).normalize().applyQuaternion(bq));
        if (twoHands) _ikT.set(hold.lh[0], hold.lh[1], hold.lh[2]).applyMatrix4(R.gun.matrixWorld).lerp(_spHL, sprK); else B.hand_l.getWorldPosition(_ikT).lerp(_spHL, sprK);   // the left hand lets go and swings with the run
        armIK(B.upperarm_l, B.lowerarm_l, B.hand_l, _ikT, _ikP.set(0.35, -0.6, -1).normalize().applyQuaternion(bq));
      } else if (drawU < 1) {
        R.gun.updateMatrixWorld(true); const bq = R.body.getWorldQuaternion(_ikQ);
        const g = _drV.set(grip[0], grip[1], grip[2]).applyMatrix4(R.gun.matrixWorld);
        // the right hand: from where it was to the grip on the back, then with the gun. The elbow points up and out
        // while the hand is behind the shoulder, and swings down to its usual place as the gun comes forward.
        const k = ss01(clamp(drawU / DRAW_REACH, 0, 1)); _ikT.copy(_drHR).lerp(g, k);
        _drPole.set(-0.4, 1, -0.15).lerp(_drV2.set(-0.6, -1, -0.3), ss01(clamp((pullV - 0.25) / 0.75, 0, 1))).normalize().applyQuaternion(bq);   // (elbow up at the sky while the hand is up behind the head)
        armIK(B.upperarm_r, B.lowerarm_r, B.hand_r, _ikT, _drPole);
        if (twoHands) {   // the left hand comes across to take hold in the last part of the pull
          const k2 = ss01(clamp((pullV - 0.55) / 0.45, 0, 1));
          if (k2 > 0) { _ikT.set(hold.lh[0], hold.lh[1], hold.lh[2]).applyMatrix4(R.gun.matrixWorld); _ikT.lerpVectors(_drHL, _ikT, k2); armIK(B.upperarm_l, B.lowerarm_l, B.hand_l, _ikT, _ikP.set(0.7, -1, -0.2).applyQuaternion(bq)); }
        }
      } else if (twoHands) {
        R.gun.updateMatrixWorld(true);
        const sx = -1, rt = _ikT.set(hold.rh[0], hold.rh[1], hold.rh[2]).applyMatrix4(R.gun.matrixWorld);
        armIK(B.upperarm_r, B.lowerarm_r, B.hand_r, rt, _ikP.set(sx * 0.6, -1, -0.3).applyQuaternion(R.body.getWorldQuaternion(_ikQ)));
        const lt = _ikT.set(hold.lh[0], hold.lh[1], hold.lh[2]).applyMatrix4(R.gun.matrixWorld);
        armIK(B.upperarm_l, B.lowerarm_l, B.hand_l, lt, _ikP.set(-sx * 0.7, -1, -0.2).applyQuaternion(R.body.getWorldQuaternion(_ikQ)));
      }
    }
    R.pick.visible = showPick; R.held.visible = showHeld; R.glider.visible = glider;
    JuiceModel.sync(R, a);
    MariaModel.sync(R, a);
    WardenModel.sync(R, a);
    BunnyModel.sync(R, a);
    ElfModel.sync(R, a);
    SantaModel.sync(R, a);
    GrinchModel.sync(R, a);
    OperatorModel.sync(R, a);   // Night Operator (src/79m_operator.js)
    RemyModel.sync(R, a);   // Remy, the starting skin (src/79o_remy.js)
    Guard.run('void gauntlets', () => VoidG.dress(R, a));   // gauntlets on both hands, Shadow Shroud see-through (src/86c_voidgauntlets.js)
  },
};
// ---- skydiving: a head-first dive. The body tips nose-down (more while you hold forward), the arms sweep back along the
// sides, a little out and raised, hands by the hips, and the legs stay straight and together with the knees softly bent,
// the feet a little up. Each limb is aimed in the body's own frame (read from its bones: along the spine, across the
// shoulders, belly and back), so it holds whatever the clip under it does.
const SKY_TILT = 0.45, SKY_TILT_DIVE = 0.75;
function skyTilt(a) { return SKY_TILT + (a.dive || 0) * SKY_TILT_DIVE; }
const _sdA = new THREE.Vector3(), _sdB = new THREE.Vector3(), _sdS = new THREE.Vector3(), _sdL = new THREE.Vector3(), _sdN = new THREE.Vector3(), _sdD = new THREE.Vector3(), _sdQ = new THREE.Quaternion(), _sdQ2 = new THREE.Quaternion(), _sdQ3 = new THREE.Quaternion();
// [upper bone, lower bone, end, along the body (toward the feet), out to the side, toward the back] for each part
const SKY_DIVE_AIM = [['upperarm', 'lowerarm', 1, 0.3, 0.06], ['lowerarm', 'hand', 1, 0.16, 0.14], ['thigh', 'calf', 1, 0.07, 0.06], ['calf', 'foot', 1, 0.05, 0.3]];
function skyAim(bone, child, dir) {
  bone.getWorldPosition(_sdA); child.getWorldPosition(_sdB); _sdB.sub(_sdA); if (_sdB.lengthSq() < 1e-8) return;
  _sdQ.setFromUnitVectors(_sdB.normalize(), dir);
  bone.getWorldQuaternion(_sdQ2).premultiply(_sdQ); bone.parent.getWorldQuaternion(_sdQ3).invert();
  bone.quaternion.copy(_sdQ3.multiply(_sdQ2)); bone.updateMatrixWorld(true);
}
function skyDivePose(R) {
  const B = R.B; if (!B.head || !B.pelvis || !B.upperarm_l || !B.upperarm_r) return;
  B.head.getWorldPosition(_sdS); B.pelvis.getWorldPosition(_sdA); _sdS.sub(_sdA).normalize();   // along the spine, toward the head
  B.upperarm_l.getWorldPosition(_sdL); B.upperarm_r.getWorldPosition(_sdB); _sdL.sub(_sdB); _sdL.addScaledVector(_sdS, -_sdL.dot(_sdS)).normalize();   // across, toward his left
  _sdN.crossVectors(_sdL, _sdS).normalize(); if (_sdN.y > 0) _sdN.negate();   // (the belly faces the ground: its opposite, the back, is -_sdN)
  for (const [sd, sg] of [['_l', 1], ['_r', -1]]) for (const [b, c, down, out, back] of SKY_DIVE_AIM) {
    const bone = B[b + sd], child = B[c + sd]; if (!bone || !child) continue;
    _sdD.copy(_sdS).multiplyScalar(-down).addScaledVector(_sdL, out * sg).addScaledVector(_sdN, -back).normalize();
    skyAim(bone, child, _sdD);
  }
}
const _swQ0 = new THREE.Quaternion(), _swQ1 = new THREE.Quaternion(), _swE = new THREE.Euler();
// pulling a gun from the back: the whole draw takes GUN_DRAW_T; the hand reaches the gun at DRAW_REACH and it is out at DRAW_PULL
const GUN_DRAW_T = 0.55, DRAW_REACH = 0.32, DRAW_PULL = 0.82, DRAW_GRIP1 = [0, -0.06, -0.03];
const DRAW_UP = 0.2, DRAW_ARC = 0.3;   // how high above the shoulder the grip waits on the back, and how high the gun is lifted as it comes over
const _drP0 = new THREE.Vector3(), _drP1 = new THREE.Vector3(), _drQ0 = new THREE.Quaternion(), _drQ1 = new THREE.Quaternion(), _drM = new THREE.Matrix4();
const _drX = new THREE.Vector3(), _drY = new THREE.Vector3(), _drZ = new THREE.Vector3(), _drV = new THREE.Vector3(), _drV2 = new THREE.Vector3(), _drPole = new THREE.Vector3(), _drHR = new THREE.Vector3(), _drHL = new THREE.Vector3();
const SPR_ARM_PH = 0, SPR_IN = 0.09, SPR_FWD = 0.3;   // (how far in toward the middle of the chest and out in front the sprinting grip sits, from the right shoulder)
const _spQ0 = new THREE.Quaternion(), _spQ1 = new THREE.Quaternion(), _spE = new THREE.Euler(), _spP = new THREE.Vector3(), _spHL = new THREE.Vector3();
const ss01 = x => x * x * (3 - 2 * x);
const _cmQ = new THREE.Quaternion(), _cmQi = new THREE.Quaternion(), _cmQ2 = new THREE.Quaternion(), _cmQ3 = new THREE.Quaternion(), _cmV = new THREE.Vector3(), _cmV2 = new THREE.Vector3();
// How each weapon type is held (body space, metres): `at` = where the gun's grip sits relative to the right shoulder,
// `rh`/`lh` = where the right/left wrist goes on the gun (gun space: grip at 0, barrel along +z). Pistols stay one-handed.
const GRIP = {
  ar:      { at: [0.07, -0.13, 0.24], rh: [0, -0.04, -0.06], lh: [0.0, -0.05, 0.27] },
  smg:     { at: [0.08, -0.15, 0.27], rh: [0, -0.04, -0.06], lh: [0.0, -0.08, 0.15] },
  shotgun: { at: [0.07, -0.13, 0.24], rh: [0, -0.04, -0.06], lh: [0.0, -0.06, 0.26] },
  sniper:  { at: [0.07, -0.12, 0.22], rh: [0, -0.04, -0.06], lh: [0.0, -0.05, 0.32] },
  shock:   { at: [0.08, -0.14, 0.26], rh: [0, -0.04, -0.06], lh: [0.0, -0.06, 0.16] },
  rocket:  { at: [0.02, 0.03, 0.05], rh: [0, -0.07, -0.02], lh: [0.0, -0.08, 0.24] },      // resting on the shoulder
  void:    { at: [0.17, -0.13, 0.46], rh: [-0.16, -0.03, -0.02], lh: [0.16, -0.03, -0.02] },   // Gauntlets of the Void Whisperer: both hands out in front, the void orb between them
  katana:  { at: [0.15, -0.3, 0.3], tilt: 0.85, pitchK: 0.5, rh: [0, 0, 0.02], lh: [0, 0, -0.11] },   // both hands on the handle, blade up
};
// two-bone arm reach: bend the elbow toward `pole` so the wrist lands on `target` (world space)
const _ikA = new THREE.Vector3(), _ikB = new THREE.Vector3(), _ikC = new THREE.Vector3(), _ikD = new THREE.Vector3(), _ikE = new THREE.Vector3(), _ikT = new THREE.Vector3(), _ikP = new THREE.Vector3(), _ikQ = new THREE.Quaternion(), _ikQ2 = new THREE.Quaternion(), _ikQ3 = new THREE.Quaternion(), _ikS = new THREE.Vector3();
function aimBone(bone, from, to) {
  _ikQ2.setFromUnitVectors(from, to); bone.getWorldQuaternion(_ikQ3); _ikQ3.premultiply(_ikQ2);
  bone.parent.getWorldQuaternion(_ikQ2); bone.quaternion.copy(_ikQ2.invert().multiply(_ikQ3)); bone.updateMatrixWorld(true);
}
function armIK(up, lo, hand, target, pole) {
  if (!up || !lo || !hand) return;
  const S = up.getWorldPosition(_ikS), E = lo.getWorldPosition(_ikB), H = hand.getWorldPosition(_ikC);
  const a = S.distanceTo(E), b = E.distanceTo(H), dir = _ikD.copy(target).sub(S); let d = dir.length(); if (d < 1e-4) return; dir.divideScalar(d);
  d = clamp(d, Math.abs(a - b) + 1e-3, a + b - 1e-3);
  const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - x * x));
  const perp = _ikE.copy(pole).addScaledVector(dir, -pole.dot(dir)); if (perp.lengthSq() < 1e-6) perp.set(0, -1, 0); perp.normalize();
  const elbow = perp.multiplyScalar(h).addScaledVector(dir, x).add(S);   // where the elbow should be
  aimBone(up, _ikT.copy(E).sub(S).normalize(), _ikB.copy(elbow).sub(S).normalize());
  const E2 = lo.getWorldPosition(_ikB), H2 = hand.getWorldPosition(_ikC), wrist = _ikA.copy(dir).multiplyScalar(d).add(S);
  aimBone(lo, _ikT.copy(H2).sub(E2).normalize(), wrist.sub(E2).normalize());
}
const X_AXIS = new THREE.Vector3(1, 0, 0), Y_AXIS = new THREE.Vector3(0, 1, 0);
// the sprint-jump's key poses, at these points of the flight (radians; see the sprint-jump in CharModel.animate)
const LEAP_U = [0, 0.28, 0.52, 0.78, 1], LEAP_LAND = 0.38, LEAP_ANKLE = 0.098;   // (the ankle's height when a foot stands flat)
const RUN_HOP_KEEP = 0.75;   // how much of the run clips' hop is taken out (1: the lower foot never leaves the ground)
const LEAP_KEYS = [
  //  spine  chest  neck   leadThigh leadCalf trailThigh trailCalf leadFoot trailFoot armTrail armLead foreTrail foreLead armsOut pitch
  [0.32,  0.08, -0.2,  -1.35, 1.5,  0.6,   0.18, -0.15, 0.55, -1.35, 0.9,  -1.1,  -0.25, 0.08, 0.1],     // take-off: lean in, knee up, push leg back
  [0.16,  0.04, -0.12, -1.1,  0.5,  0.8,   0.95, -0.2,  0.45, -1.75, 1.0,  -0.35, -0.45, 0.22, 0.06],    // a wide split stride through the air
  [-0.12, -0.1, -0.08, -0.6,  1.2,  -0.25, 1.55, -0.1,  0.3,  -2.0,  -1.9, -0.3,  -0.3,  0.85, 0],       // the hang: chest open, arms spread up and out
  [0.42,  0.12, 0,     -1.5,  0.65, -1.35, 0.75, -0.25, -0.25, -1.05, -0.95, -0.35, -0.35, 0.2, -0.04],  // arms and legs swing forward
  [0.45,  0.1,  -0.12, -1.05, 1.35, -0.9,  1.25, -0.3,  -0.3, -0.75, -0.7, -0.6,  -0.6,  0.1, 0],        // touch-down: legs under the body
];
const _lpV = new THREE.Vector3(), _lpV2 = new THREE.Vector3(), _lpV3 = new THREE.Vector3(), _lpQ = new THREE.Quaternion();

// One entry point for every rig: the uploaded model when it is ready, the built-in body otherwise.
function makeRig(eq) { return CharModel.ready ? CharModel.make(eq) : buildCharacter(eq); }
function animateRig(R, a, dt, t) { if (R.skinned) CharModel.animate(R, a, dt); else { computePose(a, POSE, t); animateCharacter(R, a, POSE); } }

// ---------------------------------------------------------------- nearby bots borrow a full body from a small pool; far ones stay on the instanced rig
const CharPool = {
  rigs: [], N: 18, near: 85, keep: 100, t: 0,   // in Fast graphics only the closest players get the detailed body
  clear() { for (const R of this.rigs) this.release(R); },
  release(R) { if (R.actor) { R.actor._cm = null; if (R.actor.ri >= 0) BotRig.hide(R.actor.ri); } R.actor = null; R.root.visible = false; },
  update(dt) {
    if (!CharModel.ready) return;
    if (!this.rigs.length) for (let i = 0; i < this.N; i++) { const R = CharModel.makeLite(); R.root.visible = false; R.actor = null; scene.add(R.root); this.rigs.push(R); }
    const cam = camera.position, ok = a => (a.alive || a._dieT > 0) && a.state !== 'bus' && a.ri >= 0;
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.2;
      const pf = Perf.on, cap = pf ? 8 : this.N, keep = pf ? 55 : this.keep;
      this.rigs.forEach((R, i) => { if (R.actor && (i >= cap || !ok(R.actor) || R.actor.pos.distanceTo(cam) > keep || !actors.includes(R.actor))) this.release(R); });
      const free = this.rigs.filter((R, i) => !R.actor && i < cap);
      if (free.length) {
        const cand = [];
        const near = Perf.on ? 40 : GFX.fast ? 65 : this.near; for (const a of actors) if (!a._cm && a.alive && ok(a)) { const d = a.pos.distanceTo(cam); if (d < near) cand.push([d, a]); }
        cand.sort((p, q) => p[0] - q[0]);
        for (let i = 0; i < cand.length && free.length; i++) {
          const R = free.pop(), a = cand[i][1]; R.actor = a; a._cm = R; a._dieT = null;
          CharModel.setLook(R, a.look || {}); CharModel.reset(R); R.gunKey = null; R.root.visible = true; BotRig.hide(a.ri);
          Guard.run('xmas boss', () => XmasWorld.bossKit(R));
          Guard.run('vaerius', () => Vaerius.kit(R));   // hood, cloak, glowing eyes and amulet on Vaerius (src/86c_voidgauntlets.js)   // Santa hat, cape and lights on the bosses (Christmas Takeover)
        }
      }
    }
    for (const R of this.rigs) if (R.actor) {
      const a = R.actor;
      if (a.alive) a._dieT = null;
      else { if (a._dieT == null) a._dieT = a._dissolveAt > Match.time ? a._dissolveAt - Match.time : 0; a._dieT -= dt; if (a._dieT <= 0) { this.release(R); continue; } }
      R._acc = (R._acc || 0) + dt;
      if (!View.sees(a.pos.x, a.pos.y + 1.2, a.pos.z, 2.6) && (R._skip = ((R._skip || 0) + 1) % 4)) continue;   // off-screen: catch up every 4th frame
      CharModel.animate(R, a, R._acc); R._acc = 0;
    }
  },
};
