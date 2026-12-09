// =====================================================================
//  BIG CHUNGUS, a skin with its own body and its own animations: a big round white rabbit with long ears
//  (assets/big_bun.glb, made by tools/bunny_model.py from the uploaded rabbit; the character is Big Buck Bunny,
//  (c) Blender Foundation, peach.blender.org, CC BY 3.0, credited in Settings).
//  He moves with the rabbit's own animation clips, played on his own skeleton. The hidden normal body still decides
//  what to play (idle, run, jump, guns, pickaxe, emotes ...): every frame each clip it is playing is played on him too,
//  at the same point and with the same blend, so his clips run in step with the game. The small turns the game adds on
//  top (legs toward the run direction, leaning to aim, the two-hand grip) are added to his bones too, and whatever is
//  in his hands moves to his own hands.
//  He also has clips of his own that moves() picks: a big heavy walk, his own crouch, and when he stands still he folds
//  his arms, shakes off, takes a phone call, stomps, looks confused or nods. Left alone (no moving or looking around)
//  for 20 seconds he sits down on the ground, and after 40 he falls asleep.
// =====================================================================
const _bnV = new THREE.Vector3(), _bnV2 = new THREE.Vector3(), _bnV3 = new THREE.Vector3(), _bnQ = new THREE.Quaternion(), _bnQ2 = new THREE.Quaternion();
const BunnyModel = {
  state: 'idle', key: 'bunny', url: 'assets/big_bun.glb', height: 1.78, label: 'BIG CHUNGUS', gltf: null, clips: {}, k: 1, map: null,
  load: JuiceModel.load,
  prepare(g) {
    let mesh = null; g.scene.traverse(o => { if (o.isSkinnedMesh && !mesh) mesh = o; });
    if (!mesh) throw new Error('no skinned mesh');
    // his size: the top of his skeleton (as made) is made `height` tall
    let top = 0; for (const m of mesh.skeleton.boneInverses) { _bnV.setFromMatrixPosition(m.clone().invert()); top = Math.max(top, _bnV.y); }
    this.k = this.height / Math.max(0.5, top);
    const mp = mesh.material && mesh.material.map; if (mp) { mp.encoding = THREE.LinearEncoding; this.map = mp; }
    // every clip split into a lower-body and an upper-body half, like the normal body's (src/79_charmodel.js)
    for (const c of g.animations) {
      const L = [], U = [];
      for (const t of c.tracks) (CharModel.UPPER.test(t.name.split('.')[0]) ? U : L).push(t);
      const clip = { L: new THREE.AnimationClip(c.name + '|L', c.duration, L), U: new THREE.AnimationClip(c.name + '|U', c.duration, U), dur: c.duration };
      this.clips[c.name] = clip;
      // the clips only he has are also given to the normal body, so the game can pick them for him (moves())
      if (!CharModel.clips[c.name]) CharModel.clips['Bun_' + c.name] = clip;
    }
    this.gltf = g;
  },
  wanted(R) { return !R.lite && R.outfitId === 'bigbun'; },
  sync(R, a) {
    if (!this.wanted(R)) { if (R.bunny) this.detach(R); return; }
    if (this.state === 'idle') this.load();
    if (this.state !== 'ready') return;
    if (!R.bunny) this.attach(R);
    this.pose(R, a);
  },
  attach(R) {
    const model = THREE.SkeletonUtils.clone(this.gltf.scene); model.scale.setScalar(this.k);
    const B = {}, mat = new THREE.MeshLambertMaterial({ map: this.map, skinning: true });
    model.traverse(o => { if (o.isBone) B[o.name] = o; if (o.isSkinnedMesh) { o.material = mat; o.frustumCulled = false; o.castShadow = true; } });
    R.body.add(model);
    R.bunny = { model, B, mat, mixer: new THREE.AnimationMixer(model), acts: {} };
    JuiceModel.hideNormal(R, true);
    this.mounts = this.mounts || [['mHandR', 'hand_r'], ['mHandL', 'hand_l']];
    for (const [m] of this.mounts) if (R[m] && !R[m].userData.p0) R[m].userData.p0 = R[m].position.clone();
  },
  detach(R) {
    const J = R.bunny; R.body.remove(J.model); J.mixer.stopAllAction(); J.mat.dispose(); R.bunny = null;
    JuiceModel.hideNormal(R, false);
    for (const [m] of this.mounts) if (R[m] && R[m].userData.p0) R[m].position.copy(R[m].userData.p0);
  },
  pose(R, a) {
    const J = R.bunny, B = J.B;
    // 1. play on him every clip the normal body is playing, at the same point and with the same blend
    for (const lay of [R.L, R.U]) for (const name in lay.acts) {
      const src = lay.acts[name], c = this.clips[name.replace(/^Bun_/, '')]; if (!c) continue;
      const id = lay.set + name, dst = J.acts[id] || (J.acts[id] = J.mixer.clipAction(c[lay.set]));
      const w = src.enabled && src.isScheduled() ? src.getEffectiveWeight() : 0;
      if (w > 0.001) {
        if (!dst.isScheduled()) dst.play();
        dst.enabled = true; dst.paused = true; dst.setEffectiveWeight(w);
        const sd = src.getClip().duration; dst.time = sd > 0 ? Math.min(c.dur - 1e-4, (src.time / sd) * c.dur) : 0;   // (a clip held on its last frame, like falling down, stays there)
      } else if (dst.isScheduled()) dst.stop();
    }
    // The mixer only writes a bone whose clip value changed, so a bone that holds still in a clip would keep last
    // frame's extra turn and pile on another every frame (he wound round until he lay on his back). Put his clean
    // clip pose back first, then save it again.
    const TW = CharModel.TWIST;
    if (J.pure) TW.forEach((n, i) => { if (B[n]) B[n].quaternion.copy(J.pure[i]); });
    J.mixer.update(0);
    if (!J.pure) J.pure = TW.map(() => new THREE.Quaternion());
    TW.forEach((n, i) => { if (B[n]) J.pure[i].copy(B[n].quaternion); });
    // 2. the turns the game adds on top of the clips (legs toward the run, leaning to aim, the grip): the same on him.
    // They are written in the normal bones' own frames, so each goes out to the world and back into his bone's frame.
    if (R.pure) { R.root.updateMatrixWorld(true);
      CharModel.TWIST.forEach((n, i) => { const b = B[n], nb = R.B[n]; if (!b || !nb) return;
        _bnQ.copy(R.pure[i]).invert().premultiply(nb.quaternion); if (1 - Math.abs(_bnQ.w) < 1e-7) return;
        nb.parent.getWorldQuaternion(_bnQ2); _bnQ.premultiply(_bnQ2).multiply(_bnQ2.invert());
        b.parent.getWorldQuaternion(_bnQ2); _bnQ.multiply(_bnQ2).premultiply(_bnQ2.invert());
        b.quaternion.premultiply(_bnQ); b.updateMatrixWorld(true); }); }
    // 3. what is in his hands moves to his own hands
    R.root.updateMatrixWorld(true);
    for (const [m, bone] of this.mounts) {
      const g = R[m]; if (!g || !B[bone] || !g.userData.p0) continue;
      g.position.copy(g.userData.p0); g.updateMatrixWorld(true);
      B[bone].getWorldPosition(_bnV); R.B[bone].getWorldPosition(_bnV2);
      g.getWorldPosition(_bnV3).add(_bnV).sub(_bnV2);
      g.position.copy(g.parent.worldToLocal(_bnV3));
    }
    // the red glow while knocked down
    const red = !!(a && a.crawl && a.alive);
    J.mat.emissive.setHex(red ? 0x9a0000 : 0); J.mat.emissiveIntensity = red ? 0.55 + 0.35 * Math.sin(performance.now() / 180) : 1;
  },
  // [clip, how many times it plays]
  FIDGETS: [['Idle_FoldArms', 2], ['Idle_ShakeOff', 1], ['Idle_TalkingPhone', 2], ['Idle_Listening', 2], ['Angry', 3], ['Confused', 1], ['Head_Nod', 3]],
  // which clips he plays instead of the normal ones (called from CharModel.animate while he is worn)
  moves(R, a, dt, base, full, ts, sp, gun) {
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
};
