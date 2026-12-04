// =====================================================================
//  Maria's pulse. Once a minute Maria (the boss of Maria's Forge) sends out a blood-red shockwave that hits
//  the 3 closest players. For 15 seconds after that they can't build and their shield is gone; when the
//  15 seconds end the shield they had comes back. Bots get hit too, and can't build either (Build.place says no).
//  Online, the host decides who is hit and tells everyone (Net message 'pulse'); each player's own game
//  takes their own shield away and gives it back.
// =====================================================================
const PULSE_EVERY = 60, PULSE_LOCK = 15, PULSE_COUNT = 3, PULSE_RANGE = 45, PULSE_FIRST = 6;
const BossPulse = {
  // Maria, and whether her pulse is on someone right now
  isMaria(a) { return !!(a && a.boss && a.look && a.look.maria); },
  locked(a) { return !!(a && a.pulseLock > 0); },
  // the 3 closest players (people and bots, not her guards) she can reach
  targets(b) {
    const out = [];
    for (const a of actors) {
      if (!a.alive || a.npc || a.team === -1 || a.state === 'bus' || a.state === 'sky' || a.vehicle) continue;
      const d = a.pos.distanceTo(b.pos); if (d < PULSE_RANGE) out.push([d, a]);
    }
    return out.sort((p, q) => p[0] - q[0]).slice(0, PULSE_COUNT).map(p => p[1]);
  },
  update(dt) {
    this.updateRings(dt);
    if (Match.state !== 'play' || Match.mode === 'tutorial') return;
    for (const b of actors) {
      if (!this.isMaria(b) || !b.alive || b.remote) continue;
      if (b.pulseCD == null) b.pulseCD = PULSE_FIRST;   // she pulses a few seconds after she first sees someone close
      const ts = this.targets(b);
      if (!ts.length) { b.pulseCD = Math.max(b.pulseCD, PULSE_FIRST); continue; }   // nobody near: no countdown
      b.pulseCD -= dt;
      if (b.pulseCD > 0) continue;
      b.pulseCD = PULSE_EVERY;
      Net.emit({ k: 'pulse', b: b.id, t: ts.map(a => a.id), x: +b.pos.x.toFixed(1), y: +b.pos.y.toFixed(1), z: +b.pos.z.toFixed(1) }, b.pos, 200);
      this.show(b, ts);
      for (const a of ts) if (!a.remote) this.hit(a);
    }
    // the 15 seconds without building and shield
    for (const a of actors) {
      if (!(a.pulseLock > 0)) continue;
      if (!a.alive) { a.pulseLock = 0; a.pulseShield = 0; if (a === player) this.chip(); continue; }
      a.pulseLock -= dt;
      if (a.pulseLock <= 0) { this.end(a); continue; }
      if (a.shield > 0) { a.shield = 0; if (a === player) HUD.dirty = true; }   // the shield stays gone the whole time
      if (a === player) { if (Build.active) { Build.active = false; HUD.dirty = true; } this.chip(); }
    }
  },
  // hit by the pulse: shield taken away (kept to give back), building off
  hit(a) {
    if (!a.alive) return;
    if (!(a.pulseLock > 0)) a.pulseShield = a.shield;   // hit again while still locked: the first shield is the one to give back
    a.pulseLock = PULSE_LOCK; a.shield = 0;
    if (a === player) {
      Build.active = false; a.emote = null;
      HUD.banner('Maria\u2019s pulse hit you!', 'No building and no shield for 15 seconds. Your shield comes back after.', 3.5);
      Sfx.tone(140, 0.6, 'sawtooth', 0.16, -60); Sfx.tone(90, 0.7, 'square', 0.1, -30, 0.1);
      Input.rumble(450, 0.9, 0.6); HUD.dirty = true; this.chip();
    }
  },
  end(a) {
    a.pulseLock = 0;
    const back = a.pulseShield || 0; a.pulseShield = 0;
    if (a.alive && back > 0) a.shield = Math.min(100, Math.max(a.shield, back));
    if (a === player) {
      if (back > 0) { HUD.toast('Your shield is back'); Sfx.tone(520, 0.12, 'triangle', 0.12, 260); Sfx.tone(780, 0.16, 'triangle', 0.1, 200, 0.1); FX.burst(a.pos.x, a.pos.y + 1.2, a.pos.z, 0x5ab8ff, 14, 2.5, 0.7, 0.12, -2); }
      else HUD.toast('You can build again');
      HUD.dirty = true; this.chip();
    }
  },
  // the shockwave: two red rings rushing out from Maria, a flash on everyone it hit, and a deep thump
  rings: [],
  show(b, ts) {
    const x = b.pos.x, y = b.pos.y + 1.4, z = b.pos.z;
    if (camera.position.distanceToSquared(b.pos) > 220 * 220) return;
    let far = 12; for (const a of ts) far = Math.max(far, Math.hypot(a.pos.x - x, a.pos.z - z) + 3);
    for (const [hex, delay] of [[0xd81e1e, 0], [0x6e0000, 0.12]]) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 48), new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.scale.setScalar(0.5); m.renderOrder = 3; scene.add(m);
      this.rings.push({ m, t: -delay, life: 0.7, far });
    }
    FX.flash(x, y + 1, z, 9, 0xd81e1e, 0.4); FX.burst(x, y + 1, z, 0xd81e1e, 24, 9, 0.6, 0.22, 0);
    for (const a of ts) FX.burst(a.pos.x, a.pos.y + 1.2, a.pos.z, 0x8a0303, 14, 3, 0.6, 0.16, -1);
    Sfx.tone(60, 0.7, 'sawtooth', 0.16, -25); Sfx.tone(240, 0.35, 'square', 0.06, -180, 0.02);
  },
  updateRings(dt) {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt; if (r.t < 0) { r.m.visible = false; continue; }
      const k = r.t / r.life; r.m.visible = true;
      if (k >= 1) { scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); this.rings.splice(i, 1); continue; }
      r.m.scale.setScalar(0.5 + (r.far - 0.5) * (1 - (1 - k) * (1 - k))); r.m.material.opacity = 0.85 * (1 - k);
    }
  },
  // online: the host says Maria pulsed
  got(d) {
    const b = Net.ids.get(d.b); if (!Array.isArray(d.t) || !Number.isFinite(+d.x) || !Number.isFinite(+d.z)) return;
    const ts = d.t.slice(0, PULSE_COUNT).map(id => Net.ids.get(id)).filter(Boolean);
    if (b) this.show(b, ts);
    if (player && d.t.includes(player.id)) this.hit(player);
  },
  // the little timer on screen while you can't build
  chip() {
    const el = $('pulseChip'); if (!el) return;
    const on = player && player.pulseLock > 0;
    if (el.hidden === on) el.hidden = !on;
    if (on) { const s = Math.ceil(player.pulseLock) + 's'; if (el._s !== s) { el._s = s; el.textContent = 'Maria’s pulse · no building, no shield · ' + s; } }
  },
  clear() { for (const a of actors) { a.pulseLock = 0; a.pulseShield = 0; } for (const r of this.rings) { scene.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); } this.rings = []; this.chip(); },
};
