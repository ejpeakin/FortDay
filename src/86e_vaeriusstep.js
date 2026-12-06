// =====================================================================
//  Vaerius's Shadow Step. Every 35 seconds Vaerius (the boss of Vaerius's Sanctum) melts into purple smoke and
//  steps out of the shadows right behind the closest player. A dark purple circle appears behind them first, so
//  they have a moment to turn around. When he lands, a burst of shadow hits everyone within 3.2 m for 25 damage.
//  Online, the host picks the spot, moves him and deals the damage; everyone else sees the smoke and the circle
//  (Net message 'vstep').
// =====================================================================
const VSTEP_EVERY = 35, VSTEP_WARN = 1.1, VSTEP_DMG = 25, VSTEP_R = 3.2, VSTEP_RANGE = 45, VSTEP_FIRST = 10, VSTEP_DIST = 2.4;
const VSTEP_COL0 = 0x9b3dff, VSTEP_DARK0 = 0x1a0b2e;   // icy cyan at Christmas (vIce, src/86c_voidgauntlets.js)
const VaeriusStep = {
  marks: [], puffs: [],
  isVaerius(a) { return !!(a && a.boss && a.look && a.look.vaerius); },
  // the closest player (people and bots, not his henchmen) on their feet within reach
  target(b) {
    let best = null, bd = VSTEP_RANGE;
    for (const a of actors) {
      if (!a.alive || a.npc || a.team === -1 || a.state !== 'ground' || a.vehicle || a.inWater) continue;
      const d = a.pos.distanceTo(b.pos); if (d < bd) { bd = d; best = a; }
    }
    return best;
  },
  // a spot about 2.4 m behind them (then to the sides, then in front) that is on the ground and in the open
  spot(t) {
    const fx = Math.sin(t.yaw), fz = Math.cos(t.yaw), ty = t.pos.y;
    for (const a of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, Math.PI]) {
      const c = Math.cos(a), s = Math.sin(a), dx = -(fx * c - fz * s), dz = -(fz * c + fx * s);
      const x = t.pos.x + dx * VSTEP_DIST, z = t.pos.z + dz * VSTEP_DIST, g = groundAt(x, z, ty + 1.5, 0.4);
      if (!Number.isFinite(g) || Math.abs(g - ty) > 1.6 || g < W.waterY + 0.3) continue;
      if (!losClear(t.pos.x, ty + 1.2, t.pos.z, x, g + 1.2, z) || !losClear(t.pos.x, ty + 0.4, t.pos.z, x, g + 0.4, z)) continue;
      return [+x.toFixed(2), +g.toFixed(2), +z.toFixed(2)];
    }
    return null;
  },
  update(dt) {
    this.updateFx(dt);
    if (Match.state !== 'play' || Match.mode === 'tutorial') return;
    for (const b of actors) {
      if (!this.isVaerius(b) || !b.alive || b.remote) continue;
      if (b.vstep) {   // on his way: lands when the warning runs out
        b.vstep.t -= dt;
        if (b.vstep.t <= 0) { const v = b.vstep; b.vstep = null; this.land(b, v.p, v.who, true); }
        continue;
      }
      if (b.vstepCD == null) b.vstepCD = VSTEP_FIRST;
      const t = this.target(b);
      if (!t) { b.vstepCD = Math.max(b.vstepCD, VSTEP_FIRST); continue; }
      b.vstepCD -= dt; if (b.vstepCD > 0) continue;
      const p = this.spot(t);
      if (!p || t.pos.distanceTo(b.pos) < VSTEP_DIST + 1.5) { b.vstepCD = 3; continue; }   // nowhere to land, or already beside them: try again soon
      b.vstepCD = VSTEP_EVERY;
      b.vstep = { t: VSTEP_WARN, p, who: t.id };
      Net.emit({ k: 'vstep', b: b.id, p, w: t.id }, b.pos, 250);
      this.warn(b, p, t);
    }
  },
  // the warning: smoke swirls round him and a dark purple circle opens where he will step out
  warn(b, p, t) {
    if (b && b.alive) this.smoke(b.pos.x, b.pos.y, b.pos.z, b.scale || 1);
    const g = new THREE.Group(); g.position.set(p[0], p[1] + 0.07, p[2]); scene.add(g);
    const mat = o => new THREE.MeshBasicMaterial(Object.assign({ color: vIce(VSTEP_COL0), transparent: true, depthWrite: false, side: THREE.DoubleSide }, o));
    const ring = new THREE.Mesh(new THREE.RingGeometry(VSTEP_R - 0.2, VSTEP_R, 40), mat({ opacity: 0.9 })); ring.rotation.x = -Math.PI / 2;
    const fill = new THREE.Mesh(new THREE.CircleGeometry(VSTEP_R, 40), mat({ color: vIce(VSTEP_DARK0), opacity: 0.5 })); fill.rotation.x = -Math.PI / 2; fill.scale.setScalar(0.05);
    for (const m of [ring, fill]) { m.renderOrder = 3; g.add(m); }
    this.marks.push({ g, ring, fill, t: 0 });
    if (t === player && player.alive) { HUD.banner('Vaerius is behind you!', 'Turn around, or get out of the ' + (Xmas.live ? 'icy' : 'purple') + ' circle', 1.4); Input.rumble(140, 0.3, 0.25); }
    const v = b ? Sfx.vol(b.pos.x, b.pos.y, b.pos.z) : 0.5;
    if (v > 0.03) { Sfx.noise(0.9, 900, 2, 0.08 * v, 'lowpass'); Sfx.tone(180, 0.9, 'sawtooth', 0.04 * v, -80); }
  },
  // he steps out of the smoke facing them; a burst of shadow hits everyone close (damage on the host or offline only)
  land(b, p, who, real) {
    const [x, y, z] = p;
    if (real && b && b.alive) {
      this.smoke(b.pos.x, b.pos.y, b.pos.z, b.scale || 1);
      b.pos.set(x, y, z); if (b.vel) b.vel.set(0, 0, 0);
      const t = Net.ids.get(who) || actors.find(a => a.id === who);
      if (t && t.alive) { b.yaw = Math.atan2(t.pos.x - x, t.pos.z - z); if (b.ai) { b.ai.target = t; b.ai.lastSeen = Match.time; } }
      for (const a of actors) {
        if (!a.alive || a === b || a.team === -1 || a.state === 'bus' || a.state === 'sky') continue;
        if (Math.hypot(a.pos.x - x, a.pos.z - z) > VSTEP_R + 0.3 || Math.abs(a.pos.y - y) > 3) continue;
        damageActor(a, VSTEP_DMG, b, { x: a.pos.x, y: a.pos.y + 1.2, z: a.pos.z, w: 'Shadow Step', raw: true });
      }
    }
    this.smoke(x, y, z, (b && b.scale) || 1.55, true);
    FX.flash(x, y + 1.5, z, 6, vIce(VSTEP_COL0), 0.4);
    const v = Sfx.vol(x, y, z); if (v > 0.03) { Sfx.noise(0.35, 700, 1.5, 0.3 * v, 'lowpass'); Sfx.tone(70, 0.6, 'sawtooth', 0.1 * v, -30, 0.02); }
    if (player && player.alive) { const d = Math.hypot(player.pos.x - x, player.pos.z - z); if (d < 12) Cam.shake = Math.max(Cam.shake || 0, (1 - d / 12) * 0.35); }
  },
  // a column of dark purple smoke
  smoke(x, y, z, k, big) {
    FX.burst(x, y + 1.2 * k, z, vIce(VSTEP_COL0), big ? 26 : 16, big ? 6 : 3.5, 0.9, 0.22, 1.5);
    FX.burst(x, y + 0.8 * k, z, vIce(VSTEP_DARK0), big ? 22 : 18, big ? 4 : 2.5, 1.2, 0.35, 0.8);
    const geo = new THREE.SphereGeometry(1, 12, 8), mat = new THREE.MeshBasicMaterial({ color: vIce(VSTEP_DARK0), transparent: true, opacity: 0.55, depthWrite: false });
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y + 1.1 * k, z); m.scale.set(0.6 * k, 1.1 * k, 0.6 * k); scene.add(m);
    this.puffs.push({ m, t: 0, k });
  },
  updateFx(dt) {
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]; m.t += dt; const k = Math.min(1, m.t / VSTEP_WARN);
      m.fill.scale.setScalar(0.05 + 0.95 * k);
      m.ring.material.opacity = 0.55 + 0.45 * Math.abs(Math.sin(m.t * (7 + k * 12)));
      if (m.t >= VSTEP_WARN + 0.15) { this.drop(m.g); this.marks.splice(i, 1); }
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const o = this.puffs[i]; o.t += dt; const s = 1 + o.t * 1.6;
      o.m.scale.set(0.6 * o.k * s, 1.1 * o.k * (1 + o.t * 0.8), 0.6 * o.k * s); o.m.position.y += dt * 0.6;
      o.m.material.opacity = 0.55 * Math.max(0, 1 - o.t / 0.9);
      if (o.t > 0.9) { this.drop(o.m); this.puffs.splice(i, 1); }
    }
  },
  drop(o) { scene.remove(o); o.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); },
  // online: the host says where he will step out
  got(d) {
    const p = d.p; if (!Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite)) return;
    const b = Net.ids.get(d.b), t = Net.ids.get(d.w);
    this.warn(b, p, t);
    setTimeout(() => { if (Match.state === 'play') this.land(b, p, d.w, false); }, VSTEP_WARN * 1000);
  },
  clear() { for (const m of this.marks) this.drop(m.g); for (const o of this.puffs) this.drop(o.m); this.marks = []; this.puffs = []; for (const a of actors) a.vstep = null; },
};
