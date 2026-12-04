// =====================================================================
//  The Warden's Lightning Strike. Every 50 seconds the Warden (the boss of The Warden's Vault) marks the ground
//  under the 3 closest players with a glowing yellow circle. 1.5 seconds later lightning hits each circle: 40 damage
//  to anyone still inside, and builds in it are blown apart. Step out of the circle in time and it misses.
//  Online, the host decides where the circles go and deals the damage; everyone else just sees it
//  (Net message 'strike').
// =====================================================================
const STRIKE_EVERY = 50, STRIKE_WARN = 1.5, STRIKE_DMG = 40, STRIKE_R = 3.2, STRIKE_COUNT = 3, STRIKE_RANGE = 60, STRIKE_FIRST = 8;
const STRIKE_COL = 0xffe066, STRIKE_HOT = 0xfff6c8;
const WardenStrike = {
  marks: [], bolts: [],
  isWarden(a) { return !!(a && a.boss && a.look && a.look.warden); },
  // the 3 closest players (people and bots, not the guards) he can reach, on their feet
  targets(b) {
    const out = [];
    for (const a of actors) {
      if (!a.alive || a.npc || a.team === -1 || a.state === 'bus' || a.state === 'sky' || a.vehicle) continue;
      const d = a.pos.distanceTo(b.pos); if (d < STRIKE_RANGE) out.push([d, a]);
    }
    return out.sort((p, q) => p[0] - q[0]).slice(0, STRIKE_COUNT).map(p => p[1]);
  },
  update(dt) {
    this.updateFx(dt);
    if (Match.state !== 'play' || Match.mode === 'tutorial') return;
    for (const b of actors) {
      if (!this.isWarden(b) || !b.alive || b.remote) continue;
      if (b.strikeCD == null) b.strikeCD = STRIKE_FIRST;
      const ts = this.targets(b);
      if (!ts.length) { b.strikeCD = Math.max(b.strikeCD, STRIKE_FIRST); continue; }
      b.strikeCD -= dt; if (b.strikeCD > 0) continue;
      b.strikeCD = STRIKE_EVERY;
      const pts = ts.map(a => [+a.pos.x.toFixed(2), +a.pos.y.toFixed(2), +a.pos.z.toFixed(2)]);
      Net.emit({ k: 'strike', b: b.id, p: pts }, b.pos, 200);
      this.mark(b, pts, true);
    }
  },
  // the warning: a yellow circle under each target that fills in, then the lightning
  mark(b, pts, real) {
    if (b && b.alive) { FX.flash(b.pos.x, b.pos.y + 3.2 * (b.scale || 1), b.pos.z, 5, STRIKE_COL, 0.4); FX.burst(b.pos.x, b.pos.y + 2.6 * (b.scale || 1), b.pos.z, STRIKE_COL, 16, 4, 0.6, 0.14, 2); }
    for (const [x, y, z] of pts) {
      const g = new THREE.Group(); g.position.set(x, y + 0.08, z); scene.add(g);
      const mat = o => new THREE.MeshBasicMaterial(Object.assign({ color: STRIKE_COL, transparent: true, depthWrite: false, side: THREE.DoubleSide }, o));
      const ring = new THREE.Mesh(new THREE.RingGeometry(STRIKE_R - 0.22, STRIKE_R, 48), mat({ opacity: 0.95 })); ring.rotation.x = -Math.PI / 2;
      const fill = new THREE.Mesh(new THREE.CircleGeometry(STRIKE_R, 48), mat({ opacity: 0.28 })); fill.rotation.x = -Math.PI / 2; fill.scale.setScalar(0.05);
      const glow = new THREE.Mesh(new THREE.CircleGeometry(STRIKE_R, 48), mat({ opacity: 0.12, blending: THREE.AdditiveBlending })); glow.rotation.x = -Math.PI / 2;
      for (const m of [ring, fill, glow]) { m.renderOrder = 3; g.add(m); }
      this.marks.push({ g, ring, fill, glow, x, y, z, t: 0, b, real });
    }
    if (player && player.alive && pts.some(([x, y, z]) => this.inside(player, x, y, z, 0.6))) {
      HUD.banner('Lightning incoming!', 'Get out of the yellow circle', 1.6);
      Input.rumble(160, 0.3, 0.3);
    }
    const v = b ? Sfx.vol(b.pos.x, b.pos.y, b.pos.z) : 0.5;
    if (v > 0.03) { Sfx.noise(1.2, 3200, 3, 0.07 * v, 'highpass'); Sfx.tone(880, 0.4, 'square', 0.03 * v, 500); }
    for (const [x, y, z] of pts) { const vv = Sfx.vol(x, y, z); if (vv > 0.05) Sfx.tone(660, STRIKE_WARN, 'triangle', 0.05 * vv, 700); }
  },
  inside(a, x, y, z, pad = 0) {
    const ts = (a.scale || 1) * BODY_SCALE;
    return Math.hypot(a.pos.x - x, a.pos.z - z) < STRIKE_R + 0.3 * ts + pad && a.pos.y > y - 3 && a.pos.y < y + 6;
  },
  // the lightning lands: damage (host or offline only), builds blown apart, a bolt from the sky
  strike(m) {
    const { x, y, z, b } = m;
    if (m.real) {
      for (const a of actors) {
        if (!a.alive || a === b || a.team === -1 || a.state === 'bus' || !this.inside(a, x, y, z)) continue;
        damageActor(a, STRIKE_DMG, b && b.alive ? b : null, { x: a.pos.x, y: a.pos.y + 1.2, z: a.pos.z, w: 'Lightning Strike', raw: true });
      }
      Build.explode(x, y + 1.5, z, STRIKE_R, 520);
    }
    this.bolt(x, y, z);
  },
  // a jagged bolt with a few forks, a white flash, sparks, a scorch mark and thunder
  bolt(x, y, z) {
    const g = new THREE.Group(), top = y + 70, pts = [];
    let px = x + rnd(-6, 6), pz = z + rnd(-6, 6);
    for (let i = 0; i <= 14; i++) { const f = i / 14, k = 1 - f; pts.push(new THREE.Vector3(lerp(px, x, f) + rnd(-2.2, 2.2) * k, lerp(top, y, f), lerp(pz, z, f) + rnd(-2.2, 2.2) * k)); }
    pts[pts.length - 1].set(x, y, z);
    const core = new THREE.MeshBasicMaterial({ color: STRIKE_HOT }), halo = new THREE.MeshBasicMaterial({ color: STRIKE_COL, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    const seg = (a, c, r, mat) => { const d = c.clone().sub(a), L = d.length(), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 5, 1, true), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(m); };
    for (let i = 0; i < pts.length - 1; i++) { seg(pts[i], pts[i + 1], 0.16, core); seg(pts[i], pts[i + 1], 0.5, halo); }
    for (let f = 0; f < 3; f++) {   // forks off the main bolt
      let p = pts[3 + f * 3].clone(); for (let j = 0; j < 3; j++) { const q = p.clone().add(new THREE.Vector3(rnd(-3, 3), -rnd(2.5, 5), rnd(-3, 3))); seg(p, q, 0.08, core); seg(p, q, 0.26, halo); p = q; }
    }
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(STRIKE_R * 0.8, 32), new THREE.MeshBasicMaterial({ color: 0x14120e, transparent: true, opacity: 0.6, depthWrite: false }));
    scorch.rotation.x = -Math.PI / 2; scorch.position.set(x, y + 0.06, z); scorch.renderOrder = 2;
    scene.add(g); scene.add(scorch);
    this.bolts.push({ g, scorch, t: 0, core, halo });
    FX.flash(x, y + 2, z, 10, STRIKE_HOT, 0.35); FX.flash(x, y + 1, z, 5, STRIKE_COL, 0.5);
    FX.burst(x, y + 0.4, z, STRIKE_HOT, 26, 11, 0.5, 0.12, 4); FX.burst(x, y + 0.4, z, STRIKE_COL, 22, 7, 0.7, 0.18, 1); FX.burst(x, y + 0.3, z, 0x3a3630, 14, 3, 1.1, 0.35, -1);
    const v = Sfx.vol(x, y, z); if (v > 0.03) { Sfx.boom(x, y, z); Sfx.noise(0.25, 4200, 1.2, 0.35 * v, 'highpass'); Sfx.tone(90, 1.1, 'sawtooth', 0.12 * v, -40, 0.05); }
    if (player && player.alive) { const d = Math.hypot(player.pos.x - x, player.pos.z - z); if (d < 35) Cam.shake = Math.max(Cam.shake || 0, (1 - d / 35) * 0.55); }
  },
  updateFx(dt) {
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]; m.t += dt; const k = Math.min(1, m.t / STRIKE_WARN);
      m.fill.scale.setScalar(0.05 + 0.95 * k); m.fill.material.opacity = 0.22 + 0.25 * k;
      m.ring.material.opacity = 0.6 + 0.4 * Math.abs(Math.sin(m.t * (8 + k * 14)));
      m.glow.material.opacity = 0.08 + 0.12 * k;
      if (m.t >= STRIKE_WARN) { this.drop(m.g); this.marks.splice(i, 1); this.strike(m); }
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const o = this.bolts[i]; o.t += dt;
      o.g.visible = o.t < 0.45 && (o.t < 0.08 || (o.t * 30 | 0) % 3 !== 0);   // it flickers, then it's gone
      o.halo.opacity = 0.55 * Math.max(0, 1 - o.t / 0.45);
      o.scorch.material.opacity = 0.6 * Math.max(0, 1 - Math.max(0, o.t - 2) / 3);
      if (o.t > 5) { this.drop(o.g); this.drop(o.scorch); this.bolts.splice(i, 1); }
    }
  },
  drop(o) { scene.remove(o); o.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); },
  // online: the host says where the lightning will fall
  got(d) {
    if (!Array.isArray(d.p)) return;
    const pts = d.p.slice(0, STRIKE_COUNT).filter(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite));
    if (pts.length) this.mark(Net.ids.get(d.b), pts, false);
  },
  clear() { for (const m of this.marks) this.drop(m.g); for (const o of this.bolts) { this.drop(o.g); this.drop(o.scorch); } this.marks = []; this.bolts = []; },
};
