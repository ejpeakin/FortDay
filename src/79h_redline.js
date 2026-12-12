// =====================================================================
//  Redline, the dev skin (only for the people making FortDay): a detailed character of his own with brown skin, black
//  dreads with golden orange tips and dark glasses, in a red puffer jacket with a black 999 in a white circle on the
//  back over a black tee, a gold chain, black pants and red sneakers with white soles (assets/redline.glb, made by
//  tools/redline_model.py --model: the uploaded CC BY model by kylenlanghamrap credited in Settings, moved by the tool onto
//  the skeleton of the uploaded "Realistic Male Character - Survivor" by alveszzf93, whose animations he uses, and
//  coloured; the jacket is a mesh of its own with its own texture).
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
const _rlQ = new THREE.Quaternion(), _rlQ2 = new THREE.Quaternion(), _rlQ3 = new THREE.Quaternion(), _rlV = new THREE.Vector3(), _rlV2 = new THREE.Vector3(), _rlV3 = new THREE.Vector3();
const _rlM = new THREE.Matrix4(), _rlM2 = new THREE.Matrix4(), _rlS = new THREE.Vector3(), _rlX = new THREE.Vector3(1, 0, 0), _rlY = new THREE.Vector3(0, 1, 0);
const RedlineModel = Object.assign(Object.create(ElfModel), {
  state: 'idle', geos: [], key: 'redlineBody', url: 'assets/redline.glb', height: 1.9, label: 'Redline', map: null, alias: null, ownFeet: false,
  packScale: 1, packBack: 0.03, packDown: 0,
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
  },
  attach(R) {
    JuiceModel.attach.call(this, R);
    const J = R[this.key]; J.mat.side = THREE.DoubleSide;   // (the suit's inside shows black through the old briefs' hairline cracks)
    J.wear = [];
    J.meshes.forEach((m, i) => {
      const w = this.wear && this.wear[i]; if (!w) return;
      m.material = new THREE.MeshLambertMaterial({ map: w.map, vertexColors: w.vc, skinning: true, side: THREE.DoubleSide }); J.wear.push(m.material);
    });
    J.w = {}; J.t = {}; J.wo = 0; J.wa = 0; J.ph = 0; J.sprK = 0; J.air = 0; J.land = 0; J.dead = false; J.last = 0; J.yaw = 0;
  },
  pose(R, a) {
    const J = R[this.key], now = performance.now(), dt = J.last ? clamp((now - J.last) / 1000, 0, 0.1) : 0; J.last = now;
    this.choose(R, a, J, dt);
    this.blend(R, a, J);
    this.packFit(R);
    this.carry(R, J);
    const red = !!(a && a.crawl && a.alive);   // the red glow while knocked down
    for (const m of [J.mat].concat(J.wear)) { m.emissive.setHex(red ? 0x9a0000 : 0); m.emissiveIntensity = red ? 0.55 + 0.35 * Math.sin(now / 180) : 1; }
  },
  detach(R) { const J = R[this.key]; if (J && J.wear) J.wear.forEach(m => m.dispose()); ElfModel.detach.call(this, R); },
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
    for (const n of RL_LOCO) { const w = T[n] || 0; if (!w || !this.clips[n]) continue; const v = (this.speeds[n] || 3) * k * sc; cyc += w * clamp(sp / v, 0.55, 1.9) / this.clips[n].dur; lw += w; }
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
        if (this.spine.includes(i)) {   // the chest follows the aim (with a gun) and leans back into the walk's hip turn, as everyone's does
          const ang = -pitch * 0.33 * (st.aim || 0); if (ang) _rlQ2.premultiply(_rlQ3.setFromAxisAngle(_rlX, ang));
          if (J.yaw) _rlQ2.premultiply(_rlQ3.setFromAxisAngle(_rlY, -J.yaw / 3));
        }
        if (i === this.neck && a.alive) { const ang = -pitch * 0.45 * (1 - (st.aim || 0)); if (ang) _rlQ2.premultiply(_rlQ3.setFromAxisAngle(_rlX, ang)); }   // looking up and down
      }
      if (w <= 0) Q[i].copy(_rlQ); else if (w >= 1) Q[i].copy(_rlQ2); else Q[i].slerpQuaternions(_rlQ, _rlQ2, w);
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
