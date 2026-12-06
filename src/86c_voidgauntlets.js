// =====================================================================
//  Vaerius, the Black-Hooded Rogue (the boss of Vaerius's Sanctum), and his Mythic weapon, the Gauntlets of the
//  Void Whisperer. He fights with them; beat him and they are on the floor of the sanctum for you.
//   - Death Skulls (fire): three purple skulls rise over your hands, then fly one by one (a quarter second apart) to
//     where you aim. They home in on the enemy nearest your aim and burst on or next to them: 25 each, in a small blast.
//     One volley every 2 seconds.
//   - Death Ray (aim button): 1.5 s of charging between the gauntlets, then a 60 m beam that hits for 100 in a big
//     blast. It snaps onto an enemy close to your crosshair. 25 second cooldown.
//   - Shadow Shroud (ability key, H by default): 4 seconds wrapped in shadow: half damage, see-through, no attacking.
//     20 second cooldown.
//  No ammo and no reload: each ability only waits on its own cooldown (shown above the ammo box).
//  Online each player's own game deals their damage and tells the others what to show (Net message 'vw':
//  s = skulls, c = charging, x = charge stopped, r = ray, h = shroud).
// =====================================================================
const VOID_SKULL_DMG = 25, VOID_SKULL_SPEED = 64, VOID_SKULL_LIFE = 3, VOID_VOLLEY_CD = 2, VOID_BOSS_VOLLEY = 1.3, VOID_HOME_TURN = 7, VOID_BOT_TURN = 1.7,
  VOID_SKULL_GAP = 0.25, VOID_SKULL_BLAST = 1.6, VOID_SKULL_NEAR = 1.0, VOID_RAY_BLAST = 4.4, VOID_RAY_SPLASH = 3,
  VOID_RAY_DMG = 100, VOID_RAY_RANGE = 60, VOID_RAY_CHARGE = 1.5, VOID_RAY_CD = 25,
  VOID_SHROUD_T = 4, VOID_SHROUD_CD = 20, VOID_SHROUD_CUT = 0.5;
const VOID_COL0 = { gem: 0xb04cff, glow: 0x9b3dff, light: 0xe2c2ff, deep: 0x4a1680, black: 0x141218, plate: 0x25212c, edge: 0x3d3748, smoke: 0x0d0814 };
// Christmas Takeover (December 1 to January 6, src/11_xmas.js): Vaerius turns icy. His violet magic becomes cyan and
// his black (cloth, plate, his castle's stone) turns white and silver. vIce() gives a colour's icy version while the
// event is on and the colour itself the rest of the year, so everything goes back by itself on January 7.
const _vIceC = new THREE.Color(), _vIceH = {};
function vIce(hex) {
  if (!Xmas.live) return hex;
  _vIceC.setHex(hex).getHSL(_vIceH); const { h, s, l } = _vIceH;
  if (s > 0.25 && h > 0.66 && h < 0.94) _vIceC.setHSL(0.52, Math.min(1, s * 1.05), l);   // violet -> icy cyan
  else if (l < 0.36) _vIceC.setHSL(0.58, 0.1, Math.min(0.9, 0.62 + l * 0.9));           // black and dark grey -> silver
  else return hex;
  return _vIceC.getHex();
}
const VOID_COL = {}; for (const k in VOID_COL0) Object.defineProperty(VOID_COL, k, { get: () => vIce(VOID_COL0[k]), enumerable: true });
const VOID_NAME = 'Gauntlets of the Void Whisperer';
function isVoidG(it) { return !!(it && it.kind === 'weapon' && WEAPONS[it.wid] && WEAPONS[it.wid].voidg); }

// One gauntlet, in gauntlet space: the wrist at the origin, fingers toward +z, the forearm toward -z, the back of the
// hand up (+y). side 1 = left hand, -1 = right. Matte black plate, purple gems and glowing cracks.
// Parts in a glowing colour go to glowL when it is given (drawn unlit, so they shine).
function voidGauntletParts(L, ox, side, glowL) {
  const C0 = VOID_COL, m = new THREE.Matrix4(), e = new THREE.Euler(), lit = new Set([C0.gem, C0.glow, C0.light]);
  const put = (g, hex, rx, ry, rz, x, y, z) => { if (rx || ry || rz) g.applyMatrix4(m.makeRotationFromEuler(e.set(rx, ry, rz))); g.translate(x, y, z); (glowL && lit.has(hex) ? glowL : L).push([g, hex]); };
  const B = (w, h, d, x, y, z, hex, rx = 0, ry = 0, rz = 0) => put(new THREE.BoxGeometry(w, h, d), hex, rx, ry, rz, x, y, z);
  const C = (r, len, x, y, z, hex, r2 = r, axis = 'z') => { const g = new THREE.CylinderGeometry(r2, r, len, 12); put(g, hex, axis === 'z' ? Math.PI / 2 : 0, 0, 0, x, y, z); };
  const S = (r, x, y, z, hex, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 10, 8); g.scale(sx, sy, sz); put(g, hex, 0, 0, 0, x, y, z); };
  // forearm bracer, flared at the elbow
  C(0.064, 0.25, ox, 0, -0.15, C0.black, 0.052);
  C(0.086, 0.06, ox, 0, -0.29, C0.plate, 0.066);
  C(0.088, 0.014, ox, 0, -0.316, C0.deep);
  C(0.0645, 0.012, ox, 0, -0.225, C0.deep); C(0.0575, 0.012, ox, 0, -0.075, C0.deep);
  B(0.014, 0.06, 0.05, ox, 0.078, -0.27, C0.edge, -0.6);                           // spine over the elbow
  // the big gem on the forearm, in a raised plate with a ring
  B(0.078, 0.024, 0.13, ox, 0.05, -0.15, C0.plate);
  C(0.035, 0.012, ox, 0.066, -0.15, C0.edge, 0.035, 'y');
  S(0.027, ox, 0.074, -0.15, C0.gem, 1, 0.8, 1);
  for (const sz of [-1, 1]) { B(0.006, 0.004, 0.05, ox - 0.026, 0.063, -0.15 + sz * 0.042, C0.light, 0, sz * 0.5, 0); B(0.006, 0.004, 0.05, ox + 0.026, 0.063, -0.15 + sz * 0.042, C0.light, 0, -sz * 0.5, 0); }   // engraved swirls
  // purple energy in the cracks along both sides
  for (const sx of [-1, 1]) { B(0.006, 0.01, 0.12, ox + sx * 0.059, 0.006, -0.16, C0.glow, 0, sx * 0.08, 0); B(0.006, 0.008, 0.05, ox + sx * 0.056, -0.022, -0.1, C0.glow, 0.5, 0, 0); }
  C(0.055, 0.024, ox, 0, -0.012, C0.deep);                                          // wrist band
  // hand: back plate, knuckle guard with four gems, fingers in three plates each, thumb
  B(0.094, 0.046, 0.1, ox, 0.004, 0.06, C0.black);
  B(0.07, 0.014, 0.07, ox, 0.032, 0.055, C0.plate);
  B(0.1, 0.03, 0.034, ox, 0.014, 0.118, C0.plate);
  for (let i = 0; i < 4; i++) S(0.0105, ox + (i - 1.5) * 0.023, 0.032, 0.124, C0.gem);
  for (let i = 0; i < 4; i++) {
    const fx = ox + (i - 1.5) * 0.0235;
    B(0.019, 0.024, 0.046, fx, 0.004, 0.156, C0.black); B(0.0175, 0.021, 0.04, fx, -0.009, 0.193, C0.plate, 0.45); B(0.015, 0.018, 0.026, fx, -0.031, 0.214, C0.black, 1.0);
  }
  const tx = ox + side * 0.056;
  B(0.021, 0.024, 0.056, tx, -0.012, 0.076, C0.black, 0, side * 0.55, 0); B(0.018, 0.02, 0.03, tx + side * 0.018, -0.02, 0.106, C0.plate, 0.3, side * 0.55, 0);
}
// merge [geometry, colour] parts into one vertex-coloured geometry
function voidMerge(L) {
  const P = [], N = [], Cc = [], c = new THREE.Color();
  for (const [g0, hex] of L) {
    const g = g0.index ? g0.toNonIndexed() : g0; c.setHex(hex);
    const pa = g.attributes.position.array, na = g.attributes.normal.array;
    for (let i = 0; i < pa.length; i += 3) { P.push(pa[i], pa[i + 1], pa[i + 2]); N.push(na[i], na[i + 1], na[i + 2]); Cc.push(c.r, c.g, c.b); }
    if (g !== g0) g.dispose(); g0.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3));
  geo.computeBoundingSphere(); return geo;
}
const _vgA = new THREE.Vector3(), _vgB = new THREE.Vector3(), _vgC = new THREE.Vector3(), _vgD = new THREE.Vector3(), _vgE = new THREE.Vector3(), _vgUp = new THREE.Vector3(0, 1, 0),
  _vgM = new THREE.Matrix4(), _vgQ = new THREE.Quaternion(), _vgQr = new THREE.Quaternion(), _vgY = new THREE.Vector3(0, 1, 0);
const VOID_GHOST = new WeakMap();   // a see-through copy of each body material, for the Shadow Shroud

const VoidG = {
  skulls: [], beams: [], fx: new Map(), _ads: false, _deny: 0, _geo: null, _hud: null, _hudKey: '',
  holding(a) { return !!(a && a.inv && isVoidG(a.inv[a.slot])); },
  clear() {
    for (const s of this.skulls) scene.remove(s.m);
    for (const b of this.beams) scene.remove(b.g);
    for (const f of this.fx.values()) { if (f.charge) scene.remove(f.charge); if (f.shroud) scene.remove(f.shroud); }
    this.skulls = []; this.beams = []; this.fx.clear(); this._ads = false;
    if (this._hud) this._hud.hidden = true;
  },

  // ---------------------------------------------------------------- shared meshes
  mats() {
    if (this._m && this._mIce === Xmas.live) return this._m;
    this._mIce = Xmas.live;
    const add = (hex, op) => new THREE.MeshBasicMaterial({ color: vIce(hex), transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this._m = {
      skull: new THREE.MeshBasicMaterial({ color: vIce(0xdcb4ff), fog: false }), jaw: new THREE.MeshBasicMaterial({ color: vIce(0xb784ff), fog: false }), hole: new THREE.MeshBasicMaterial({ color: vIce(0x1a0630), fog: false }),
      aura: add(0x8a2cff, 0.35), core: new THREE.MeshBasicMaterial({ color: vIce(0xf1e2ff), fog: false }), halo: add(0x9b3dff, 0.55), ring: add(0xc07cff, 0.7), mote: new THREE.MeshBasicMaterial({ color: vIce(0xe2c2ff), fog: false }),
      beamCore: add(0xf6ecff, 0.95), beamGlow: add(0x9b3dff, 0.6), beamDark: new THREE.MeshBasicMaterial({ color: vIce(0x14061f), transparent: true, opacity: 0.45, depthWrite: false, fog: false }),
      tendril: new THREE.LineBasicMaterial({ color: vIce(0xc78bff), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
      smoke: new THREE.MeshBasicMaterial({ color: VOID_COL.smoke, transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide }),
      swirl: add(0x9b3dff, 0.55),
    };
    return this._m;
  },
  geos() {
    if (this._geo) return this._geo;
    const one = side => { const L = [], G = []; voidGauntletParts(L, 0, side, G); return { body: voidMerge(L), glow: voidMerge(G) }; };
    this._geo = {
      hands: [one(1), one(-1)], sph: new THREE.SphereGeometry(1, 14, 10), box: new THREE.BoxGeometry(1, 1, 1),
      ring: new THREE.TorusGeometry(1, 0.06, 6, 28), tube: new THREE.CylinderGeometry(1, 1, 1, 10, 1, true),
    };
    return this._geo;
  },
  // one gauntlet for a character's hand (side 1 = left)
  hand(side) {
    const G = this.geos().hands[side > 0 ? 0 : 1], g = new THREE.Group();
    const b = new THREE.Mesh(G.body, GUN_MAT); b.castShadow = true; g.add(b);
    g.add(new THREE.Mesh(G.glow, this._glowMat || (this._glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))));
    return g;
  },
  // what a character holds between the hands: a small orb of void energy (the gauntlets themselves go on the hands)
  orbModel() {
    const M = this.mats(), G = this.geos(), g = new THREE.Group();
    const core = new THREE.Mesh(G.sph, M.core); core.scale.setScalar(0.035); g.add(core);
    const halo = new THREE.Mesh(G.sph, M.halo); halo.scale.setScalar(0.075); g.add(halo);
    g.userData.vgOrb = halo; return g;
  },
  skullMesh() {
    const M = this.mats(), G = this.geos(), g = new THREE.Group(), part = (geo, mat, s, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.scale.set(s[0], s[1], s[2]); m.position.set(x, y, z); g.add(m); return m; };
    part(G.sph, M.skull, [0.16, 0.15, 0.17], 0, 0, 0);
    part(G.box, M.jaw, [0.15, 0.07, 0.11], 0, -0.13, 0.04);
    for (const sx of [-1, 1]) part(G.sph, M.hole, [0.042, 0.036, 0.03], sx * 0.056, 0.0, 0.142);
    part(G.box, M.hole, [0.025, 0.035, 0.02], 0, -0.06, 0.16);
    for (let i = 0; i < 4; i++) part(G.box, M.hole, [0.012, 0.03, 0.01], (i - 1.5) * 0.03, -0.12, 0.1);   // teeth gaps
    part(G.sph, M.aura, [0.3, 0.3, 0.34], 0, -0.02, 0);
    return g;
  },

  // ---------------------------------------------------------------- where the energy sits: between the hands
  rigOf(a) { return a === player ? PlayerRig : a._cm || null; },
  orbPos(a, out) {
    const R = this.rigOf(a);
    if (R && R.gun && R.gun.visible && R.root && R.root.visible && R.actor !== null && (a === player || R.actor === a)) return R.gun.getWorldPosition(out);
    const s = (a.scale || 1) * BODY_SCALE;
    return out.set(a.pos.x + Math.sin(a.yaw) * 0.55 * s, a.pos.y + 1.28 * s, a.pos.z + Math.cos(a.yaw) * 0.55 * s);
  },

  // ---------------------------------------------------------------- 1. Death Skulls
  volley(a, it) {
    if (a.shroudT > 0 || a.vgCharge) return;   // hands busy (or hidden in the shroud)
    a.fireCD = a.boss ? VOID_BOSS_VOLLEY : VOID_VOLLEY_CD; a.emote = null; a.lastShotT = Match.time; SHOT_N++;
    aimRay(a, AIM);
    const o = this.orbPos(a, new THREE.Vector3()), d = coneDir(AIM.d, a.ai ? a.ai.err * 0.7 : (a.input.ads ? 0.004 : 0.01), new THREE.Vector3());
    let pt;
    if (a === player && Cam.ready) { const h = raycast(AIM.o.x + AIM.d.x * AIM.t0, AIM.o.y + AIM.d.y * AIM.t0, AIM.o.z + AIM.d.z * AIM.t0, d.x, d.y, d.z, 140, a, true); pt = new THREE.Vector3(h.x, h.y, h.z); }
    else pt = o.clone().addScaledVector(d, 90);
    const lock = this.lockOn(a, o, _vgE.copy(pt).sub(o).normalize());
    this.spawnVolley(a, pt, lock, false);
    if (Net.inMatch && !a.remote) { const r2 = v => Math.round(v * 100) / 100; Net.emit({ k: 'vw', t: 's', id: a.id, p: [r2(pt.x), r2(pt.y), r2(pt.z)], g: lock ? lock.id : 0 }, a.pos, NET_RANGE); }
    if (a === player) { Cam.kick += 0.02; HUD.dirty = true; Input.rumble(90, 0.35, 0.2); }
  },
  // the enemy closest to where you aim (within about 12 degrees and 80 m, in plain sight): the skulls bend toward them
  lockOn(a, o, d, cone) {
    let best = null, bs = cone || (a.ai ? 0.978 : 0.87);   // players: anyone within about 30 degrees of the crosshair
    for (const t of actors) {
      if (t === a || !t.alive || t.state === 'bus' || t.vehicle || (a.team === t.team)) continue;
      const ts = (t.scale || 1) * BODY_SCALE, dx = t.pos.x - o.x, dy = t.pos.y + 1.1 * ts - o.y, dz = t.pos.z - o.z, dist = Math.hypot(dx, dy, dz);
      if (dist > (a.ai ? 80 : 110) || dist < 0.5) continue;
      const c = (dx * d.x + dy * d.y + dz * d.z) / dist; if (c < bs) continue;
      if (!losClear(o.x, o.y, o.z, t.pos.x, t.pos.y + 1.1 * ts, t.pos.z)) continue;
      bs = c; best = t;
    }
    return best;
  },
  spawnVolley(a, pt, lock, vis) {
    for (let i = 0; i < 3; i++) {
      const m = this.skullMesh(); m.scale.setScalar(0.01); scene.add(m);
      this.skulls.push({ m, owner: a, vis, lock, i, wait: 0.16 + i * VOID_SKULL_GAP, t: 0, pt: pt.clone(), pos: new THREE.Vector3(), dir: new THREE.Vector3(), life: VOID_SKULL_LIFE, flying: false, trail: 0 });
    }
    const v = Sfx.vol(a.pos.x, a.pos.y, a.pos.z);
    if (v > 0.04) { Sfx.tone(240, 0.35, 'triangle', 0.08 * v, 180); Sfx.tone(700, 0.5, 'sine', 0.035 * v, -260, 0.08); Sfx.noise(0.3, 1300, 2, 0.08 * v); }
  },
  // where skull i waits before it flies: over the hands, side by side
  skullSpot(s, out) {
    const a = s.owner, sc = (a.scale || 1) * BODY_SCALE; this.orbPos(a, out);
    const rx = -Math.cos(a.yaw), rz = Math.sin(a.yaw);
    return out.set(out.x + rx * (s.i - 1) * 0.36 * sc, out.y + (0.42 + (s.i === 1 ? 0.12 : 0)) * sc, out.z + rz * (s.i - 1) * 0.36 * sc);
  },
  updateSkulls(dt) {
    for (let k = this.skulls.length - 1; k >= 0; k--) {
      const s = this.skulls[k]; s.t += dt;
      if (!s.flying) {
        if (!s.owner.alive && !s.vis) { this.dropSkull(k, true); continue; }
        this.skullSpot(s, s.pos); s.m.position.copy(s.pos); const g = clamp(s.t / s.wait, 0, 1); s.m.scale.setScalar(0.25 + 0.75 * g * (2 - g));
        s.m.rotation.y = s.owner.yaw + Math.sin(s.t * 20 + s.i) * 0.15;
        if (Math.random() < dt * 30) FX.burst(s.pos.x, s.pos.y, s.pos.z, VOID_COL.glow, 1, 0.8, 0.3, 0.06, -1);
        if (s.t < s.wait) continue;
        s.flying = true;
        if (!s.vis && s.owner === player && Cam.ready) {   // each skull leaves for where you aim now, so you can sweep them across targets
          aimRay(player, AIM); const h = raycast(AIM.o.x + AIM.d.x * AIM.t0, AIM.o.y + AIM.d.y * AIM.t0, AIM.o.z + AIM.d.z * AIM.t0, AIM.d.x, AIM.d.y, AIM.d.z, 140, player, true);
          s.pt.set(h.x, h.y, h.z); s.lock = this.lockOn(player, s.pos, _vgE.copy(s.pt).sub(s.pos).normalize()) || s.lock;
        }
        s.dir.copy(s.pt).sub(s.pos);
        { const v = Sfx.vol(s.pos.x, s.pos.y, s.pos.z); if (v > 0.04) { Sfx.tone(300 - s.i * 40, 0.22, 'triangle', 0.07 * v, -140); Sfx.noise(0.14, 1500, 2, 0.06 * v); } }
        if (s.dir.lengthSq() < 16) { aimRay(s.owner, AIM); s.dir.copy(AIM.d); }
        s.dir.normalize(); s.m.scale.setScalar(1);
        FX.burst(s.pos.x, s.pos.y, s.pos.z, VOID_COL.light, 4, 2, 0.25, 0.07, 0);
        continue;
      }
      s.life -= dt;
      // slight homing: turn a little toward the locked enemy while they are ahead
      const L = s.lock;
      if (L && L.alive) {
        if (this.nearBody(L, s.pos, VOID_SKULL_NEAR)) { this.burst(s, s.pos.x, s.pos.y, s.pos.z, null); this.dropSkull(k, false); continue; }   // close enough: it bursts on them
        const ts = (L.scale || 1) * BODY_SCALE; _vgD.set(L.pos.x - s.pos.x, L.pos.y + 1.1 * ts - s.pos.y, L.pos.z - s.pos.z).normalize();
        if (_vgD.dot(s.dir) > 0) { s.dir.lerp(_vgD, Math.min(1, (s.owner.ai ? VOID_BOT_TURN : VOID_HOME_TURN) * dt)).normalize(); }
      }
      const step = VOID_SKULL_SPEED * dt;
      const h = raycast(s.pos.x, s.pos.y, s.pos.z, s.dir.x, s.dir.y, s.dir.z, step, s.owner, true);
      if (h.type) { this.burst(s, h.x, h.y, h.z, h); this.dropSkull(k, false); continue; }
      if (s.life <= 0) { this.pop(s.pos.x, s.pos.y, s.pos.z, 0.5); this.dropSkull(k, false); continue; }
      s.pos.addScaledVector(s.dir, step); s.m.position.copy(s.pos);
      s.m.lookAt(_vgA.copy(s.pos).add(s.dir)); s.m.rotateZ(Math.sin(s.t * 14 + s.i * 2) * 0.25);
      // a purple trail behind it
      s.trail -= dt; if (s.trail <= 0) { s.trail = 0.016; FX.burst(s.pos.x - s.dir.x * 0.25, s.pos.y - s.dir.y * 0.25, s.pos.z - s.dir.z * 0.25, (s.t * 60 | 0) % 3 ? VOID_COL.glow : VOID_COL.deep, 2, 0.5, 0.42, 0.1, -0.6); }
    }
  },
  dropSkull(k, puff) { const s = this.skulls[k]; scene.remove(s.m); this.skulls.splice(k, 1); if (puff) FX.burst(s.pos.x, s.pos.y, s.pos.z, VOID_COL.glow, 4, 1.5, 0.3, 0.07, -1); },
  // a skull bursts: what it struck takes 25, and so does every other enemy in the little blast around it
  burst(s, x, y, z, h) {
    if (!s.vis && !s.owner.remote) {
      const hit = h && h.type === 'actor' ? h.obj : null;
      if (h && h.type) this.hurt(s.owner, h, VOID_SKULL_DMG);
      this.splash(s.owner, _vgE.set(x, y, z), VOID_SKULL_BLAST, VOID_SKULL_DMG, hit);
      Build.explode(x, y, z, 1.2, VOID_SKULL_DMG * 0.6);
    }
    this.pop(x, y, z, 1.35);
  },
  // is point p within r of t's body (a standing capsule)?
  nearBody(t, p, r) {
    const ts = (t.scale || 1) * BODY_SCALE, dx = p.x - t.pos.x, dz = p.z - t.pos.z, rr = r + 0.35 * ts;
    return dx * dx + dz * dz < rr * rr && p.y > t.pos.y - r && p.y < t.pos.y + 1.9 * ts + r;
  },
  splash(owner, p, r, dmg, skip) {
    for (const t of actors) {
      if (t === owner || t === skip || !t.alive || t.state === 'bus' || t.team === owner.team || !this.nearBody(t, p, r)) continue;
      const ts = (t.scale || 1) * BODY_SCALE; if (!losClear(p.x, p.y + 0.2, p.z, t.pos.x, t.pos.y + 1.1 * ts, t.pos.z)) continue;   // not through walls
      damageActor(t, dmg, owner, { x: t.pos.x, y: t.pos.y + 1.1 * ts, z: t.pos.z, w: VOID_NAME });
    }
  },
  // a small violet explosion
  pop(x, y, z, k) {
    FX.flash(x, y, z, 1.6 * k, VOID_COL.glow, 0.3);
    FX.burst(x, y, z, VOID_COL.light, Math.round(10 * k), 5, 0.35, 0.08, 0); FX.burst(x, y, z, VOID_COL.deep, Math.round(8 * k), 3, 0.55, 0.13, -1.2);
    const v = Sfx.vol(x, y, z); if (v > 0.04) { Sfx.tone(520, 0.2, 'triangle', 0.09 * v * k, -320); Sfx.noise(0.2, 800, 1, 0.22 * v * k); }
  },
  // damage from a skull or the ray, to whatever it reached
  hurt(owner, h, dmg) {
    const at = { x: h.x, y: h.y, z: h.z };
    if (h.type === 'actor') damageActor(h.obj, dmg, owner, { x: at.x, y: at.y, z: at.z, w: VOID_NAME });
    else if (h.type === 'col') { const c = h.obj; if (c.piece) Build.damage(c.piece, dmg * 1.2, owner); else if (c.harv && c.harv.vehicle) Vehicles.damage(c.harv.vehicle, dmg * 0.4); else if (c.bld) Houses.damage(c.bld, dmg * 1.2, owner, at); wearWorld(owner, c, at, dmg * 1.2, 0); }
    else if (h.type === 'creature') Creatures.damage(h.obj, dmg, owner, at);
  },

  // ---------------------------------------------------------------- 2. Death Ray
  charge(a) {
    if (!this.holding(a) || a.vgCharge || a.shroudT > 0 || !a.alive || a.state === 'bus' || a.state === 'sky' || a.vehicle || a.crawl) return false;
    if ((a.vgRayAt || 0) > Match.time) { this.deny(a, 'Death Ray', a.vgRayAt); return false; }
    a.vgCharge = { t: 0, slot: a.slot, aim: null }; a.emote = null; a.reloadT = 0;
    const T = a.ai && a.ai.target;
    if (T && T.alive) { const ts = (T.scale || 1) * BODY_SCALE; a.vgCharge.aim = new THREE.Vector3(T.pos.x + rnd(-0.35, 0.35), T.pos.y + 1.1 * ts, T.pos.z + rnd(-0.35, 0.35)); }   // a bot aims where you stood when it started: move and it misses
    this.chargeSound(a);
    if (Net.inMatch && !a.remote) Net.emit({ k: 'vw', t: 'c', id: a.id }, a.pos, NET_RANGE);
    return true;
  },
  chargeSound(a) {
    const v = Sfx.vol(a.pos.x, a.pos.y, a.pos.z); if (v < 0.04) return;
    Sfx.tone(90, VOID_RAY_CHARGE, 'sawtooth', 0.06 * v, 260); Sfx.tone(180, VOID_RAY_CHARGE, 'sine', 0.07 * v, 720); Sfx.noise(VOID_RAY_CHARGE, 450, 0.7, 0.07 * v);
  },
  cancel(a) { if (!a.vgCharge) return; a.vgCharge = null; if (Net.inMatch && !a.remote) Net.emit({ k: 'vw', t: 'x', id: a.id }, a.pos, NET_RANGE); },
  fireRay(a) {
    const ch = a.vgCharge; a.vgCharge = null; SHOT_N++;
    const o = this.orbPos(a, new THREE.Vector3()), d = new THREE.Vector3();
    if (a === player && Cam.ready) {   // straight at whatever is under the crosshair
      aimRay(a, AIM); const ox = AIM.o.x + AIM.d.x * AIM.t0, oy = AIM.o.y + AIM.d.y * AIM.t0, oz = AIM.o.z + AIM.d.z * AIM.t0;
      const h = raycast(ox, oy, oz, AIM.d.x, AIM.d.y, AIM.d.z, VOID_RAY_RANGE + 6, a, true); d.set(h.x - o.x, h.y - o.y, h.z - o.z);
      if (d.lengthSq() < 1) d.copy(AIM.d);
      if (h.type !== 'actor') { const T = this.lockOn(a, o, _vgE.copy(d).normalize(), 0.985); if (T) { const ts = (T.scale || 1) * BODY_SCALE; d.set(T.pos.x - o.x, T.pos.y + 1.1 * ts - o.y, T.pos.z - o.z); } }   // close to the crosshair is close enough
    } else if (ch && ch.aim) d.copy(ch.aim).sub(o);
    else { aimRay(a, AIM); d.copy(AIM.d); }
    d.normalize();
    const h = raycast(o.x, o.y, o.z, d.x, d.y, d.z, VOID_RAY_RANGE, a, true), hit = !!h.type;
    const e = new THREE.Vector3(h.x, h.y, h.z);
    if (hit) { this.hurt(a, h, VOID_RAY_DMG); this.splash(a, e, VOID_RAY_SPLASH, VOID_RAY_DMG, h.type === 'actor' ? h.obj : null); Build.explode(e.x, e.y, e.z, VOID_RAY_BLAST, 60); blastChests(e.x, e.y, e.z, 3.2, a); }
    a.vgRayAt = Match.time + VOID_RAY_CD; a.lastShotT = Match.time; a.fireCD = Math.max(a.fireCD, 0.5);
    this.beamFX(a, o, e, hit);
    if (Net.inMatch && !a.remote) { const r2 = v => Math.round(v * 100) / 100; Net.emit({ k: 'vw', t: 'r', id: a.id, o: [r2(o.x), r2(o.y), r2(o.z)], e: [r2(e.x), r2(e.y), r2(e.z)], h: hit ? 1 : 0 }, a.pos, NET_RANGE); }
    if (a === player) { Cam.kick += 0.07; Cam.shake = Math.max(Cam.shake || 0, 0.3); Input.rumble(380, 1, 0.8); HUD.dirty = true; }
  },
  // the beam: a white-hot core in a violet glow, a dark sheath, crackling tendrils, then a big purple burst where it lands
  beamFX(a, o, e, hit) {
    const M = this.mats(), G = this.geos(), g = new THREE.Group(), len = Math.max(0.5, o.distanceTo(e));
    const mid = _vgA.copy(o).add(e).multiplyScalar(0.5), q = _vgQ.setFromUnitVectors(_vgY, _vgD.copy(e).sub(o).normalize());
    const tube = (mat, r) => { const m = new THREE.Mesh(G.tube, mat); m.position.copy(mid); m.quaternion.copy(q); m.scale.set(r, len, r); m.userData.r = r; g.add(m); return m; };
    const parts = [tube(M.beamDark, 0.42), tube(M.beamGlow, 0.3), tube(M.beamCore, 0.09)];
    const lines = [];
    for (let i = 0; i < 5; i++) { const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(14 * 3), 3)); const l = new THREE.Line(lg, M.tendril); l.frustumCulled = false; g.add(l); lines.push(l); }
    scene.add(g);
    const b = { g, parts, lines, o: o.clone(), e: e.clone(), life: 0.5, max: 0.5 }; this.jag(b); this.beams.push(b);
    // dark energy along the beam, and the burst where it lands
    for (let k = 1; k < 12; k++) { const f = k / 12; FX.burst(o.x + (e.x - o.x) * f, o.y + (e.y - o.y) * f, o.z + (e.z - o.z) * f, k % 2 ? VOID_COL.deep : vIce(0x0b0510), 2, 1.4, 0.5, 0.12, -0.5); }
    FX.flash(o.x, o.y, o.z, 0.9, vIce(0xe2c2ff), 0.25);
    if (hit || len > VOID_RAY_RANGE - 1) {
      FX.flash(e.x, e.y, e.z, 7.2, VOID_COL.glow, 0.7); FX.flash(e.x, e.y, e.z, 3.2, vIce(0xf1e2ff), 0.35);
      FX.burst(e.x, e.y, e.z, VOID_COL.light, 40, 16, 0.7, 0.18, 3); FX.burst(e.x, e.y, e.z, VOID_COL.glow, 38, 11, 0.9, 0.26, 0); FX.burst(e.x, e.y, e.z, vIce(0x0b0510), 26, 6, 1.4, 0.45, -1.5);
      for (let i = 0; i < 10; i++) { const an = i / 10 * TAU; FX.burst(e.x + Math.cos(an) * 1.6, e.y + 0.3, e.z + Math.sin(an) * 1.6, i % 2 ? VOID_COL.glow : VOID_COL.deep, 4, 8, 0.6, 0.2, 0.5); }   // a ring of void fire
    }
    const v = Sfx.vol(o.x, o.y, o.z), ve = Sfx.vol(e.x, e.y, e.z);
    if (v > 0.03) { Sfx.noise(0.55, 1700, 0.6, 0.32 * v); Sfx.tone(980, 0.45, 'square', 0.05 * v, -760); Sfx.tone(70, 0.7, 'sawtooth', 0.14 * v, -30); }
    if (ve > 0.03) { Sfx.boom(e.x, e.y, e.z); Sfx.tone(140, 0.6, 'sine', 0.16 * ve, -90); }
    if (player && player.alive) { const dd = Math.hypot(player.pos.x - e.x, player.pos.z - e.z); if (dd < 40) Cam.shake = Math.max(Cam.shake || 0, (1 - dd / 40) * 0.65); }
  },
  // lightning-like tendrils twisting around the beam, redrawn every frame so they flicker
  jag(b) {
    const o = b.o, e = b.e; _vgD.copy(e).sub(o); const len = _vgD.length(); _vgD.normalize();
    _vgB.crossVectors(_vgD, _vgUp); if (_vgB.lengthSq() < 1e-4) _vgB.set(1, 0, 0); _vgB.normalize(); _vgC.crossVectors(_vgB, _vgD);
    const k = b.life / b.max;
    b.lines.forEach((l, j) => {
      const p = l.geometry.attributes.position.array, ph = Math.random() * TAU, n = p.length / 3;
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1), r = (i === 0 || i === n - 1 ? 0.05 : 0.18 + Math.random() * 0.5) * (0.5 + k), a = ph + f * (6 + j * 2) + (Math.random() - 0.5) * 1.2;
        p[i * 3] = o.x + _vgD.x * len * f + (_vgB.x * Math.cos(a) + _vgC.x * Math.sin(a)) * r;
        p[i * 3 + 1] = o.y + _vgD.y * len * f + (_vgB.y * Math.cos(a) + _vgC.y * Math.sin(a)) * r;
        p[i * 3 + 2] = o.z + _vgD.z * len * f + (_vgB.z * Math.cos(a) + _vgC.z * Math.sin(a)) * r;
      }
      l.geometry.attributes.position.needsUpdate = true;
    });
  },
  updateBeams(dt) {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i]; b.life -= dt;
      if (b.life <= 0) { scene.remove(b.g); for (const l of b.lines) l.geometry.dispose(); this.beams.splice(i, 1); continue; }
      const k = b.life / b.max, w = k < 0.6 ? k / 0.6 : 1;
      for (const m of b.parts) { m.scale.x = m.scale.z = m.userData.r * (0.35 + 0.65 * w) * (1 + Math.sin(b.life * 80) * 0.08); }
      this.jag(b);
    }
  },

  // ---------------------------------------------------------------- 3. Shadow Shroud
  ability(a) {
    if (!a || !a.alive) return;
    if (!this.holding(a)) { if (a === player) HUD.toast('What you are holding has no ability'); return; }
    if (a.shroudT > 0) return;
    if ((a.vgShAt || 0) > Match.time) { this.deny(a, 'Shadow Shroud', a.vgShAt); return; }
    if (a.state === 'bus') return;
    this.cancel(a);
    this.shroud(a);
    if (Net.inMatch && !a.remote) Net.emit({ k: 'vw', t: 'h', id: a.id }, a.pos, NET_RANGE);
  },
  shroud(a) {
    a.shroudT = VOID_SHROUD_T; a.vgShAt = Match.time + VOID_SHROUD_CD; a.emote = null; a.vgCharge = null;
    const s = (a.scale || 1) * BODY_SCALE, x = a.pos.x, y = a.pos.y + 1 * s, z = a.pos.z;
    FX.flash(x, y, z, 3 * s, vIce(0x3a1060), 0.45);
    FX.burst(x, y, z, vIce(0x0a0610), 26, 7, 0.9, 0.24, -1); FX.burst(x, y, z, VOID_COL.glow, 18, 6, 0.6, 0.12, 0); FX.burst(x, y - 0.8 * s, z, VOID_COL.smoke, 14, 4, 1.1, 0.35, -0.6);
    const v = Sfx.vol(x, y, z); if (v > 0.04) { Sfx.noise(0.8, 260, 0.6, 0.4 * v, 'lowpass'); Sfx.tone(160, 0.9, 'sine', 0.12 * v, -100); Sfx.noise(1.4, 2600, 5, 0.05 * v); Sfx.tone(440, 1.2, 'sine', 0.03 * v, -200, 0.2); }
    if (a === player) { Input.rumble(240, 0.6, 0.5); HUD.dirty = true; }
  },
  shroudEnd(a) {
    a.shroudT = 0;
    const s = (a.scale || 1) * BODY_SCALE;
    FX.burst(a.pos.x, a.pos.y + 1 * s, a.pos.z, VOID_COL.glow, 20, 1.6, 1.2, 0.1, -2.2); FX.burst(a.pos.x, a.pos.y + 0.6 * s, a.pos.z, VOID_COL.light, 10, 1, 1.4, 0.07, -1.5);
    if (a === player) { Sfx.tone(620, 0.5, 'sine', 0.05, -300); HUD.dirty = true; }
  },
  deny(a, name, at) {
    if (a !== player || performance.now() - this._deny < 900) return; this._deny = performance.now();
    Sfx.tone(190, 0.09, 'square', 0.05); HUD.toast(name + ' is ready in ' + Math.max(1, Math.ceil(at - Match.time)) + 's');
  },

  // ---------------------------------------------------------------- the effects that follow a character around
  fxFor(a) { let f = this.fx.get(a); if (!f) { f = { charge: null, shroud: null, idle: 0 }; this.fx.set(a, f); } return f; },
  chargeMesh() {
    const M = this.mats(), G = this.geos(), g = new THREE.Group();
    const core = new THREE.Mesh(G.sph, M.core), halo = new THREE.Mesh(G.sph, M.halo), r1 = new THREE.Mesh(G.ring, M.ring), r2 = new THREE.Mesh(G.ring, M.ring);
    g.add(core, halo, r1, r2); const motes = [];
    for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(G.box, M.mote); m.scale.setScalar(0.045); g.add(m); motes.push({ m, ph: Math.random(), ax: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize() }); }
    g.userData = { core, halo, r1, r2, motes }; return g;
  },
  shroudMesh() {
    const M = this.mats(), G = this.geos(), g = new THREE.Group();
    const shell = new THREE.Mesh(G.sph, M.smoke), shell2 = new THREE.Mesh(G.sph, M.smoke), s1 = new THREE.Mesh(G.ring, M.swirl), s2 = new THREE.Mesh(G.ring, M.swirl), s3 = new THREE.Mesh(G.ring, M.swirl);
    g.add(shell, shell2, s1, s2, s3); g.userData = { shell, shell2, s1, s2, s3 }; return g;
  },
  updateActorFx(a, f, dt, now) {
    const near = camera.position.distanceToSquared(a.pos) < 160 * 160, s = (a.scale || 1) * BODY_SCALE;
    // Death Ray charging: energy gathers between the gauntlets
    if (a.vgCharge && a.alive && near) {
      if (!f.charge) { f.charge = this.chargeMesh(); scene.add(f.charge); }
      const u = f.charge.userData, k = clamp(a.vgCharge.t / VOID_RAY_CHARGE, 0, 1), p = this.orbPos(a, _vgA);
      f.charge.position.copy(p); f.charge.scale.setScalar(s);
      u.core.scale.setScalar(0.04 + 0.12 * k + Math.random() * 0.02 * k); u.halo.scale.setScalar(0.1 + 0.32 * k * (1 + Math.sin(now * 30) * 0.12));
      u.r1.scale.setScalar(0.22 + 0.12 * (1 - k)); u.r1.rotation.set(now * 5, now * 3, 0); u.r2.scale.setScalar(0.3 + 0.18 * (1 - k)); u.r2.rotation.set(-now * 4, 0, now * 6);
      for (const mo of u.motes) { const fr = (now * 1.6 + mo.ph) % 1, r = 0.9 * (1 - fr); mo.m.position.copy(mo.ax).multiplyScalar(r); mo.m.visible = k > 0.02; }
      if (Math.random() < dt * 25) FX.burst(p.x, p.y, p.z, Math.random() < 0.5 ? VOID_COL.glow : vIce(0x0b0510), 1, 1.2 + k * 2, 0.3, 0.06, 0);
    } else if (f.charge) { scene.remove(f.charge); f.charge = null; }
    // Shadow Shroud: black smoke and violet swirls all around
    if (a.shroudT > 0 && a.alive && near) {
      if (!f.shroud) { f.shroud = this.shroudMesh(); scene.add(f.shroud); }
      const u = f.shroud.userData, fade = clamp(a.shroudT / 0.5, 0, 1), grow = clamp((VOID_SHROUD_T - a.shroudT) / 0.25, 0, 1);
      f.shroud.position.set(a.pos.x, a.pos.y + 1.0 * s, a.pos.z); f.shroud.scale.setScalar(s * (0.6 + 0.4 * grow));
      u.shell.scale.set(0.78 + Math.sin(now * 7) * 0.05, 1.2 + Math.sin(now * 5.3) * 0.06, 0.78 + Math.cos(now * 6.1) * 0.05); u.shell.rotation.y = now * 2;
      u.shell2.scale.set(0.95 + Math.cos(now * 4.4) * 0.06, 1.05, 0.9 + Math.sin(now * 3.7) * 0.06); u.shell2.rotation.y = -now * 1.4;
      u.s1.scale.setScalar(0.7); u.s1.rotation.set(Math.PI / 2 + Math.sin(now * 2) * 0.3, now * 4, 0); u.s1.position.y = Math.sin(now * 3) * 0.5;
      u.s2.scale.setScalar(0.85); u.s2.rotation.set(Math.PI / 2 + 0.5, -now * 5, 0.4); u.s2.position.y = Math.cos(now * 2.4) * 0.6;
      u.s3.scale.setScalar(0.6); u.s3.rotation.set(Math.PI / 2 - 0.6, now * 6, -0.3); u.s3.position.y = -0.3 + Math.sin(now * 4) * 0.3;
      f.shroud.visible = true; for (const m of [u.s1, u.s2, u.s3]) m.visible = fade > 0.15 || Math.random() < fade;
      if (Math.random() < dt * 28) { const an = Math.random() * TAU, r = 0.5 * s; FX.burst(a.pos.x + Math.cos(an) * r, a.pos.y + rnd(0.2, 1.9) * s, a.pos.z + Math.sin(an) * r, Math.random() < 0.6 ? vIce(0x0a0610) : VOID_COL.glow, 1, 0.8, 0.7, 0.16, -1.4); }
    } else if (f.shroud) { scene.remove(f.shroud); f.shroud = null; }
    // while held, purple energy slowly circles the gauntlets
    if (this.holding(a) && a.alive && !a.vgCharge && near && camera.position.distanceToSquared(a.pos) < 45 * 45) {
      f.idle -= dt; if (f.idle <= 0) { f.idle = 0.09; const p = this.orbPos(a, _vgA), an = now * 4 + Math.random(); FX.burst(p.x + Math.cos(an) * 0.2 * s, p.y + Math.sin(an * 1.3) * 0.1 * s, p.z + Math.sin(an) * 0.2 * s, Math.random() < 0.7 ? VOID_COL.glow : VOID_COL.light, 1, 0.35, 0.5, 0.05, -0.8); }
    }
  },

  // ---------------------------------------------------------------- every frame
  update(dt) {
    if (Match.state !== 'play') return;
    const now = performance.now() / 1000;
    // you: the aim button starts the Death Ray
    if (player && player.alive) { const ads = !!player.input.ads && this.holding(player) && !Build.active; if (ads && !this._ads) this.charge(player); this._ads = ads; }
    for (const a of actors) {
      if (a.shroudT > 0) { a.shroudT -= dt; if (a.shroudT <= 0 || !a.alive) this.shroudEnd(a); }
      if (a.vgCharge) {
        const c = a.vgCharge; c.t += dt;
        if (c.vis) { if (!a.alive || c.t > VOID_RAY_CHARGE + 1.2) a.vgCharge = null; }
        else if (!a.alive || a.slot !== c.slot || !this.holding(a) || a.vehicle || a.crawl || a.shroudT > 0 || a.state === 'bus') this.cancel(a);
        else if (c.t >= VOID_RAY_CHARGE) this.fireRay(a);
      }
      // bots with the gauntlets: Death Ray at someone in sight, Shadow Shroud when they are being hurt
      if (a.ai && !a.remote && a.alive && this.holding(a)) {
        const T = a.ai.target;
        if (!a.vgCharge && a.shroudT <= 0 && T && T.alive && Match.time - a.ai.lastSeen < 0.6 && (a.vgRayAt || 0) <= Match.time) {
          const d = a.pos.distanceTo(T.pos); if (d > 7 && d < VOID_RAY_RANGE - 5 && Math.random() < dt * (a.boss ? 0.45 : 0.25)) this.charge(a);
        }
        if (a.shroudT <= 0 && !a.vgCharge && (a.vgShAt || 0) <= Match.time && Match.time - a.lastDmgT < 0.4 && a.hp < a.maxHp * (a.boss ? 0.7 : 0.5) && Math.random() < dt * 1.5) this.ability(a);
      }
      const f = this.fx.get(a);
      if (f || a.vgCharge || a.shroudT > 0 || this.holding(a)) this.updateActorFx(a, f || this.fxFor(a), dt, now);
    }
    for (const [a, f] of this.fx) if (!actors.includes(a)) { if (f.charge) scene.remove(f.charge); if (f.shroud) scene.remove(f.shroud); this.fx.delete(a); }
    this.updateSkulls(dt); this.updateBeams(dt);
    this.hud();
  },
  // another player's gauntlets, shown here (their own game deals the damage)
  got(d, a) {
    if (!a || a === player) return;
    const V = q => Array.isArray(q) && q.length >= 3 && q.slice(0, 3).every(Number.isFinite);
    if (d.t === 's' && V(d.p)) this.spawnVolley(a, new THREE.Vector3(d.p[0], d.p[1], d.p[2]), (d.g && Net.ids.get(d.g)) || null, true);
    else if (d.t === 'c') { a.vgCharge = { t: 0, slot: a.slot, vis: true }; this.chargeSound(a); }
    else if (d.t === 'x') a.vgCharge = null;
    else if (d.t === 'r' && V(d.o) && V(d.e)) { a.vgCharge = null; this.beamFX(a, new THREE.Vector3(d.o[0], d.o[1], d.o[2]), new THREE.Vector3(d.e[0], d.e[1], d.e[2]), !!d.h); }
    else if (d.t === 'h') this.shroud(a);
  },

  // ---------------------------------------------------------------- the gauntlets on a character's hands
  dress(R, a) {
    const it = a.inv && a.inv[a.slot], on = !!(R.gun && R.gun.visible && isVoidG(it) && R.B && R.B.hand_l && R.B.hand_r && R.B.lowerarm_l && R.B.lowerarm_r);
    if (on && !R.vg) { R.vg = [this.hand(1), this.hand(-1)]; for (const h of R.vg) R.root.add(h); }
    if (R.vg) for (const h of R.vg) h.visible = on;
    if (R.lite && R.gunBox) R.gunBox.visible = !on;   // the lighter body draws held guns as one box: the gauntlets go on its hands instead
    if (on) {
      const B = R.B, k = (a.scale || 1) * BODY_SCALE / (R.root.scale.x || 1);
      R.root.getWorldQuaternion(_vgQr).invert();
      for (let i = 0; i < 2; i++) {
        const lo = i ? B.lowerarm_r : B.lowerarm_l, ha = i ? B.hand_r : B.hand_l, g = R.vg[i];
        lo.getWorldPosition(_vgA); ha.getWorldPosition(_vgB); _vgD.subVectors(_vgB, _vgA).normalize();
        _vgM.lookAt(_vgC.copy(_vgB).add(_vgD), _vgB, _vgUp); _vgQ.setFromRotationMatrix(_vgM);
        g.quaternion.copy(_vgQr).multiply(_vgQ); g.position.copy(R.root.worldToLocal(_vgB)); g.scale.setScalar(k);
      }
      const orb = R.gun.children[0] && R.gun.children[0].userData.vgOrb;
      if (orb) { const t = performance.now() / 1000; orb.scale.setScalar(0.075 * (1 + Math.sin(t * 5) * 0.18)); }
    }
    if (R._vkHid) { if (R.pack) R.pack.visible = false; if (R.face) R.face.visible = false; }   // Vaerius: kept hidden under the hood and cloak
    this.ghost(R, !!(a.alive && a.shroudT > 0));
  },
  // the Shadow Shroud makes the whole character see-through
  ghost(R, on) {
    if (!!R._vgGhost === on) return; R._vgGhost = on;
    R.root.traverse(m => {
      if (!m.isMesh || Array.isArray(m.material) || !m.material) return;
      if (on) {
        if (m.material.userData.vgGhost) return;
        let g = VOID_GHOST.get(m.material);
        if (!g) { g = m.material.clone(); g.transparent = true; g.opacity = 0.3; g.depthWrite = false; g.userData = { vgGhost: true, base: m.material }; VOID_GHOST.set(m.material, g); }
        m.material = g;
      } else if (m.material.userData && m.material.userData.vgGhost) m.material = m.material.userData.base;
    });
  },

  // ---------------------------------------------------------------- cooldowns on the HUD, above the ammo box
  hud() {
    const el = this._hud || (this._hud = $('vgHud')); if (!el) return;
    const p = player, on = !!(p && p.alive && this.holding(p) && !Build.active);
    if (el.hidden === on) el.hidden = !on;
    const tb = $('tAbil'); if (tb) { const show = on && Input.touch.on; if (tb.hidden === show) tb.hidden = !show; }
    if (!on) return;
    const pad = Input.pad.on, touch = Input.touch.on;
    const keys = pad ? ['RT', 'LT', 'D-pad ←'] : touch ? ['FIRE', 'AIM', 'SHROUD'] : [Keys.of('fire'), Keys.of('ads'), Keys.of('ability')];
    const key = keys.join('|') + (touch ? 't' : '');
    if (key !== this._hudKey) {
      this._hudKey = key; el.classList.toggle('tch', touch);
      const tile = (k, name, hint) => '<div class="vg-t" data-k="' + k + '"><s></s><b>' + name + '</b><em>READY</em><i>' + esc(hint) + '</i></div>';
      el.innerHTML = tile('sk', 'DEATH SKULLS', keys[0]) + tile('ray', 'DEATH RAY', keys[1]) + tile('sh', 'SHADOW SHROUD', keys[2]);
      this._tiles = [...el.children].map(d => ({ d, s: d.querySelector('s'), em: d.querySelector('em'), txt: '', st: '' }));
    }
    const T = Match.time, sk = Math.max(0, p.fireCD), skMax = VOID_VOLLEY_CD, ray = Math.max(0, (p.vgRayAt || 0) - T), sh = Math.max(0, (p.vgShAt || 0) - T);
    const set = (i, frac, text, state) => {
      const t = this._tiles[i]; const w = Math.round(clamp(frac, 0, 1) * 100) + '%';
      if (t.w !== w) { t.w = w; t.s.style.height = w; }
      if (t.txt !== text) { t.txt = text; t.em.textContent = text; }
      if (t.st !== state) { t.st = state; t.d.className = 'vg-t ' + state; }
    };
    const busy = p.shroudT > 0 || p.vgCharge;
    set(0, busy ? 1 : sk / skMax, busy ? '—' : sk > 0.05 ? sk.toFixed(1) + 's' : 'READY', busy ? 'off' : sk > 0.05 ? 'cool' : 'ready');
    if (p.vgCharge) set(1, 1 - p.vgCharge.t / VOID_RAY_CHARGE, 'CHARGING', 'on');
    else set(1, ray / VOID_RAY_CD, ray > 0 ? Math.ceil(ray) + 's' : p.shroudT > 0 ? '—' : 'READY', ray > 0 ? 'cool' : p.shroudT > 0 ? 'off' : 'ready');
    if (p.shroudT > 0) set(2, 1 - p.shroudT / VOID_SHROUD_T, 'ACTIVE ' + Math.ceil(p.shroudT) + 's', 'on');
    else set(2, sh / VOID_SHROUD_CD, sh > 0 ? Math.ceil(sh) + 's' : 'READY', sh > 0 ? 'cool' : 'ready');
  },
};

// ---------------------------------------------------------------- Vaerius: hood, glowing eyes, tattered cloak, amulet
// He is a bot; up close he borrows a full body (CharPool) and wears this kit over it. Far away he is drawn in his
// black and purple colours like any other bot. His look carries vaerius: 1 so guests know him too.
const VAERIUS_OUTFIT0 = { id: 'vaerius', build: 'average', name: 'Vaerius', r: 5, shirt: 0x1b1822, pants: 0x121016, skin: 0x2a2233, sleeve: 0x231d2c, hair: 0x0c0b0d, hat: 'none', hatC: 0x0c0b0d };
// his henchmen: the ordinary lad's body, all in black
const HENCH_OUTFIT0 = { id: 'henchman', build: 'average', name: 'Henchman', r: 0, shirt: 0x17161b, pants: 0x0e0d11, skin: 0x232127, sleeve: 0x17161b, hair: 0x0a0a0c, hat: 'cap', hatC: 0x0f0f12 };
const Vaerius = {
  // at Christmas: Vaerius in white and silver, his henchmen in pale grey with silver masks, their guns icy cyan
  henchLook() { return Xmas.live ? { shirt: 0xd6dde5, pants: 0x8e98a4, skin: 0xb9c2cc, sleeve: 0xd6dde5, hat: 0xeef2f6, pack: 0x8e98a4, glider: 0x000000, gun: 0x3ee0ff, hench: 1, body: 'man' }
    : { shirt: 0x17161b, pants: 0x0e0d11, skin: 0x232127, sleeve: 0x17161b, hat: 0x0f0f12, pack: 0x0e0d11, glider: 0x000000, gun: 0x9b3dff, hench: 1, body: 'man' }; },
  look() { return Xmas.live ? { shirt: 0xf2f5f8, pants: 0xb4bcc6, skin: 0xd5dce4, sleeve: 0xe6ebf0, hat: 0xf2f5f8, pack: 0xb4bcc6, glider: 0x000000, gun: 0x3ee0ff, vaerius: 1 }
    : { shirt: 0x1d1a24, pants: 0x131118, skin: 0x2a2233, sleeve: 0x1d1a24, hat: 0x1d1a24, pack: 0x131118, glider: 0x000000, gun: 0x9b3dff, vaerius: 1 }; },
  outfit() { return Xmas.live ? this._oi || (this._oi = Object.assign({}, VAERIUS_OUTFIT0, { id: 'vaerius_ice', shirt: 0xf2f5f8, pants: 0xb4bcc6, skin: 0xd5dce4, sleeve: 0xe6ebf0, hair: 0xeef2f6, hatC: 0xeef2f6, shoes: 0xc4ccd6 })) : VAERIUS_OUTFIT0; },
  henchOutfit() { return Xmas.live ? this._hi || (this._hi = Object.assign({}, HENCH_OUTFIT0, { id: 'henchman_ice', shirt: 0xd6dde5, pants: 0x8e98a4, skin: 0xb9c2cc, sleeve: 0xd6dde5, hair: 0xeef2f6, hatC: 0xeef2f6, shoes: 0xb4bcc6 })) : HENCH_OUTFIT0; },
  is(a) { return !!(a && a.boss && a.look && a.look.vaerius); },
  _k: null,
  kit(R) {
    for (const k of ['vkH', 'vkT']) if (R[k]) { if (R[k].parent) R[k].parent.remove(R[k]); R[k] = null; }
    if (R._vkHid) { R._vkHid = false; if (R.pack) R.pack.visible = true; if (R.face) R.face.visible = !R.kit; }
    const a = R.actor;
    if (a && a.look && a.look.hench && R.kit) this.blacken(R.kit);   // the henchmen's cap and hair go black too
    if (!this.is(a) || !R.mHead || !R.mTorso) return;
    if (!this._k || this._kIce !== Xmas.live) { this._k = this.build(); this._kIce = Xmas.live; }
    if (R.kit) { R.mHead.remove(R.kit); R.kit = null; }   // no hair or hat under the hood, no face, no backpack under the cloak
    R._vkHid = true; if (R.pack) R.pack.visible = false; if (R.face) R.face.visible = false;
    R.vkH = this._k.H.clone(); R.mHead.add(R.vkH); R.vkT = this._k.T.clone(); R.mTorso.add(R.vkT);
  },
  blacken(g) {
    if (this._blkIce !== Xmas.live) { this._blk = null; this._blkIce = Xmas.live; }
    const cache = this._blk || (this._blk = new Map()), hsl = {};
    const dark = m => {
      if (!m || !m.color) return m; if (cache.has(m)) return cache.get(m);
      const d = m.clone(); m.color.getHSL(hsl);
      if (Xmas.live) { if (m.vertexColors) d.color.setHex(0xc4ccd6); else if (hsl.l < 0.82) d.color.setHSL(0.58, 0.08, 0.7 + hsl.l * 0.2); }   // at Christmas: pale silver
      else if (m.vertexColors) d.color.setHex(0x2c2a32); else if (hsl.l < 0.82) d.color.setHSL(hsl.h, hsl.s * 0.25, 0.04 + hsl.l * 0.12);   // eye whites stay
      cache.set(m, d); cache.set(d, d); return d;
    };
    g.traverse(m => { if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(dark) : dark(m.material); });
  },
  build() {
    const ice = Xmas.live;   // at Christmas: a white hood and cloak, silver armour, icy cyan eyes and gems
    const cloth = new THREE.MeshLambertMaterial({ color: ice ? 0xeef2f6 : 0x17141d, side: THREE.DoubleSide }), metal = new THREE.MeshPhongMaterial({ color: ice ? 0xaab3be : 0x2a2632, shininess: ice ? 90 : 50, specular: ice ? 0xffffff : 0x555060 }),
      dark = new THREE.MeshBasicMaterial({ color: ice ? 0x06121a : 0x040206 }), glow = new THREE.MeshBasicMaterial({ color: ice ? 0x3ee8ff : 0xb04cff, side: THREE.DoubleSide }), eye = new THREE.MeshBasicMaterial({ color: ice ? 0xd8fbff : 0xf0d8ff }),
      halo = new THREE.MeshBasicMaterial({ color: ice ? 0x4de6ff : 0xa64dff, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }), chain = new THREE.MeshPhongMaterial({ color: ice ? 0xc8d0da : 0x5a5662, shininess: 80 });
    const mk = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, to) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); to.add(m); return m; };
    // ---- head: a deep hood open at the front, darkness inside, two glowing violet eyes
    const H = new THREE.Group();
    mk(new THREE.SphereGeometry(0.17, 20, 14, Math.PI * 0.8, Math.PI * 1.4, 0, Math.PI * 0.7), cloth, 0, 0.03, -0.01, 1.05, 1.15, 1.15, 0, 0, 0, H);
    mk(new THREE.SphereGeometry(0.175, 16, 6, Math.PI * 0.75, Math.PI * 1.5, Math.PI * 0.62, Math.PI * 0.2), cloth, 0, 0.03, -0.01, 1.08, 1.15, 1.18, 0, 0, 0, H);   // the hood falls to the shoulders
    mk(new THREE.ConeGeometry(0.07, 0.2, 10), cloth, 0, 0.13, -0.17, 1, 1, 1, -2.1, 0, 0, H);   // the point of the hood, falling back
    mk(new THREE.TorusGeometry(0.13, 0.025, 6, 18, Math.PI * 1.1), cloth, 0, 0.05, 0.1, 1, 1.25, 1, 0.15, 0, Math.PI * 0.95 - 0.1, H);   // the hood's front edge
    mk(new THREE.SphereGeometry(0.135, 16, 12), dark, 0, 0.01, 0.025, 1, 1.12, 0.95, 0, 0, 0, H);   // darkness where a face should be
    for (const sx of [-1, 1]) {
      mk(new THREE.SphereGeometry(0.02, 10, 8), eye, sx * 0.045, 0.02, 0.15, 1.7, 0.65, 0.5, 0, 0, -sx * 0.3, H);
      mk(new THREE.SphereGeometry(0.03, 10, 8), halo, sx * 0.045, 0.02, 0.145, 1.6, 0.8, 0.5, 0, 0, -sx * 0.3, H);
    }
    // ---- body: a cowl, pauldrons with gems, a long tattered cloak with violet fire along its edges, the amulet, a tabard
    const T = new THREE.Group();
    mk(new THREE.TorusGeometry(0.15, 0.065, 8, 18), cloth, 0, 0.64, 0.0, 1.1, 1, 1, Math.PI / 2, 0, 0, T);
    for (const sx of [-1, 1]) {
      mk(new THREE.SphereGeometry(0.13, 14, 8, 0, TAU, 0, Math.PI / 2), metal, sx * 0.22, 0.56, 0.0, 1, 0.75, 1.15, 0, 0, -sx * 0.35, T);
      mk(new THREE.SphereGeometry(0.11, 14, 8, 0, TAU, 0, Math.PI / 2), metal, sx * 0.25, 0.5, 0.0, 1, 0.6, 1.1, 0, 0, -sx * 0.55, T);
      mk(new THREE.OctahedronGeometry(0.03), glow, sx * 0.25, 0.6, 0.11, 0.8, 1.2, 0.5, 0, 0, 0, T);
    }
    const cg = new THREE.PlaneGeometry(0.72, 1.3, 10, 8), cp = cg.attributes.position;
    for (let i = 0; i < cp.count; i++) {   // a curve over the back, and a torn, ragged hem
      const x = cp.getX(i), y = cp.getY(i), d = 0.65 - y;
      cp.setZ(i, -0.06 * d * d - Math.abs(x) * 0.12);
      if (y < -0.45) cp.setY(i, y - (0.08 + 0.1 * Math.abs(Math.sin(x * 23 + 1.3))) * ((y + 0.45) / -0.2));
    }
    cg.computeVertexNormals();
    mk(cg, cloth, 0, -0.03, -0.2, 1, 1, 1, 0.08, 0, 0, T);
    for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) mk(new THREE.PlaneGeometry(0.035, 0.22 + k * 0.03), glow, sx * (0.31 - k * 0.005), 0.25 - k * 0.24, -0.26 - k * 0.04, 1, 1, 1, 0.1, sx * 0.35, sx * (0.25 + (k % 2) * 0.25), T);
    mk(new THREE.OctahedronGeometry(0.05), glow, 0, 0.43, 0.2, 0.8, 1.25, 0.45, 0, 0, 0, T);   // the Amulet of the Void Whisperer
    mk(new THREE.SphereGeometry(0.09, 10, 8), halo, 0, 0.43, 0.2, 1, 1.3, 0.5, 0, 0, 0, T);
    mk(new THREE.TorusGeometry(0.13, 0.007, 4, 22, Math.PI), chain, 0, 0.55, 0.14, 1, 1, 1, 0.25, 0, Math.PI, T);
    mk(new THREE.PlaneGeometry(0.2, 0.62), cloth, 0, -0.27, 0.17, 1, 1, 1, -0.05, 0, 0, T);   // tabard
    mk(new THREE.OctahedronGeometry(0.04), glow, 0, -0.32, 0.18, 0.9, 1.4, 0.2, 0, 0, 0, T);   // its sigil
    for (const yy of [0.06, -0.02]) mk(new THREE.TorusGeometry(0.2, 0.018, 4, 20), metal, 0, yy, 0.0, 1.12, 1, 0.8, Math.PI / 2, 0, 0, T);   // belts
    return { H, T };
  },
};
