// =====================================================================
//  Jumping through cabin windows. Every log cabin (src/34e_cabins.js) has three windows: one in a side wall and two in
//  the back wall (the right-hand one, seen from outside, stands open). Their gaps are cut in the cabin's walls
//  (buildHouse, src/30_world.js), but they sit too high and are too short to walk through: jump at one, heading toward
//  it, and you dive through head first with your arms out, then tuck and roll back up on your feet the other side
//  (or just land, if there's no room to roll). A pane of glass in the way shatters; shooting it breaks it too.
//  Anyone can do it, in every mode. Other players see the dive (its progress is in the network snapshot,
//  src/87_net.js) and the glass breaking on their own screen.
// =====================================================================
const CabinWin = {
  // the windows in the cabin model's unit frame (door on the +z gable end, outside of the walls at -0.5 and 0.5):
  // which wall, where the gap runs along it, its sill and top (unit heights: times Cabins.KY for metres), and whether a pane fills it
  DEF: [
    { side: '-x', s0: -0.262, s1: -0.05, y0: 0.212, y1: 0.398, glass: true },   // the side wall
    { side: '-z', s0: -0.095, s1: 0.098, y0: 0.212, y1: 0.43, glass: true },    // the back wall: four panes
    { side: '-z', s0: 0.118, s1: 0.338, y0: 0.212, y1: 0.43, glass: false },    // the back wall: swung open
  ],
  list: [], cells: new Map(), CELL: 16, _c: [],
  reset() { this.list = []; this.cells.clear(); },
  // one cabin's windows, in the world: which wall each is on, where its gap is along that wall and how high
  place(cx, cz, door, along, across) {
    const rot = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 }[door], c = Math.cos(rot), s = Math.sin(rot);
    const W = (ux, uz) => { const lx = ux * along, lz = uz * across; return [cx + lx * c + lz * s, cz - lx * s + lz * c]; };
    return this.DEF.map((d, wi) => {
      const ex = d.side === '-x', p0 = ex ? W(-0.5, d.s0) : W(d.s0, -0.5), p1 = ex ? W(-0.5, d.s1) : W(d.s1, -0.5);
      const ux = ex ? -1 : 0, uz = ex ? 0 : -1, nx = Math.round(ux * c + uz * s), nz = Math.round(-ux * s + uz * c);   // outward, in the world
      const axis = nx ? 'z' : 'x', a0 = axis === 'x' ? p0[0] : p0[1], a1 = axis === 'x' ? p1[0] : p1[1];
      return { wi, side: nx ? (nx > 0 ? '+x' : '-x') : (nz > 0 ? '+z' : '-z'), axis, c: (a0 + a1) / 2, w: Math.abs(a1 - a0), b: d.y0 * Cabins.KY, t: d.y1 * Cabins.KY, glass: d.glass, nx, nz };
    });
  },
  // after the walls: remember a window for diving and shooting through (fixed = the wall's middle, across it)
  add(v, fixed, fy, th, h) {
    const ax = v.axis === 'x' ? 1 : 0, r = { h, cab: h.cabin, wi: v.wi, glass: v.glass, broken: false, cx: ax ? v.c : fixed, cz: ax ? fixed : v.c, ax, az: 1 - ax, nx: v.nx, nz: v.nz, half: v.w / 2, th, y0: fy + v.b, y1: fy + v.t };
    this.list.push(r);
    const k = Math.floor(r.cx / this.CELL) * 100003 + Math.floor(r.cz / this.CELL); let a = this.cells.get(k); if (!a) this.cells.set(k, a = []); a.push(r);
    return r;
  },
  near(x, z, out) {
    out.length = 0; const i = Math.floor(x / this.CELL), j = Math.floor(z / this.CELL);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const a = this.cells.get((i + di) * 100003 + j + dj); if (a) for (const w of a) if (!w.h.dead) out.push(w); }
    return out;
  },
  // the model's glass is one mesh: split it into one pane per window, so a broken one can be left out of that cabin
  splitGlass(g) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, nv = P.length / 3, par = new Int32Array(nv).map((_, i) => i);
    const f = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
    for (let i = 0; i < I.length; i += 3) { const a = f(I[i]); par[f(I[i + 1])] = a; par[f(I[i + 2])] = f(a); }
    const groups = new Map();
    for (let i = 0; i < I.length; i += 3) { const r = f(I[i]); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(I[i], I[i + 1], I[i + 2]); }
    const out = {};
    for (const idx of groups.values()) {
      const map = new Map(), pos = [], nor = [], ind = [];
      let sx = 0, sz = 0;
      for (const v of idx) { if (!map.has(v)) { map.set(v, pos.length / 3); pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); nor.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]); sx += P[v * 3]; sz += P[v * 3 + 2]; } ind.push(map.get(v)); }
      const n = pos.length / 3; sx /= n; sz /= n;
      // which window it fills: the nearest gap's middle
      let wi = 0, bd = 1e9;
      this.DEF.forEach((d, i) => { const mx = d.side === '-x' ? -0.5 : (d.s0 + d.s1) / 2, mz = d.side === '-x' ? (d.s0 + d.s1) / 2 : -0.5, q = (sx - mx) ** 2 + (sz - mz) ** 2; if (q < bd) { bd = q; wi = i; } });
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); pg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
      pg.setIndex(ind); pg.computeBoundingSphere();
      const key = 'glass' + wi; if (out[key]) { out[key + 'b'] = pg; } else out[key] = pg;
    }
    g.dispose(); return out;
  },

  // ---- diving through: in the air after a jump, heading at a window you are in front of (physicsActor, src/50_physics.js)
  tryDive(a) {
    if (a.onGround || a.inWater || a.crawl || a.vehicle || a.devFly || a.state !== 'ground' || (a.winCD || 0) > Match.time || a.vel.y < -9 || !this.list.length) return false;
    const s = (a.scale || 1) * BODY_SCALE; if (s > 1.15) return false;   // (giants don't fit)
    const hs = Math.hypot(a.vel.x, a.vel.z), fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    for (const w of this.near(a.pos.x, a.pos.z, this._c)) {
      const rx = a.pos.x - w.cx, rz = a.pos.z - w.cz, side = rx * w.nx + rz * w.nz, lat = rx * w.ax + rz * w.az;
      if (Math.abs(lat) > w.half - 0.1) continue;                                  // not in front of the gap
      const gap = Math.abs(side) - w.th / 2; if (gap > 1.7 || gap < -0.1) continue;   // too far from the wall
      if (a.pos.y < w.y0 - 2.3 || a.pos.y > w.y0 + 0.2) continue;                   // far below the sill, or above it
      const into = side > 0 ? -1 : 1, dx = w.nx * into, dz = w.nz * into;            // the way through
      const vIn = a.vel.x * dx + a.vel.z * dz, fIn = fx * dx + fz * dz;
      if (!(vIn > 1.5 && vIn > hs * 0.6) && !(fIn > 0.7 && a.input.f > 0.3 && vIn > 0.3)) continue;   // heading for it
      const p = this.plan(a, w, lat, dx, dz, s); if (!p) continue;
      a.winP = p; a.winT = 0; a.winQ = 0.001; a.winYaw = Math.atan2(dx, dz); a.winRoll = p.roll;
      a.emote = null; a.longJ = false; a.mantleT = 0; a.onGround = false; a.crouch = false; a.crouchK = 0;
      if (a === player) { Sfx.noise(0.12, 700, 0.8, 0.12); Input.rumble && Input.rumble(90, 0.2, 0.4); }
      return true;
    }
    return false;
  },
  // the way through: up to the middle of the gap, lying flat, then down the other side and, if there's room, a roll
  plan(a, w, lat, dx, dz, s) {
    const m = Math.max(0, w.half - 0.3), lc = clamp(lat, -m, m), Cx = w.cx + w.ax * lc, Cz = w.cz + w.az * lc;
    const yc = (w.y0 + w.y1) / 2 - 0.95 * s;   // the feet, when the hips pass through the middle of the gap
    for (const [dl, dr] of [[1.3, 2.6], [1.3, 1.3], [0.9, 0.9]]) {
      const lx = Cx + dx * dl, lz = Cz + dz * dl, gl = groundAt(lx, lz, w.y0 - 0.3, 0.3);
      if (gl > w.y0 - 0.6) continue;   // (the ground is up at the sill: a hillside)
      if (gl < w.y0 - 3.2) {           // a long drop the other side: dive out and fall
        if (!bodyFree(lx, lz, yc - 0.6, a.height * s)) continue;
        return { x0: a.pos.x, y0: a.pos.y, z0: a.pos.z, Cx, Cz, yc, lx, lz, gl: yc - 0.6, ex: lx, ez: lz, roll: false, air: true, dx, dz, px: a.pos.x, pz: a.pos.z, t1: clamp(Math.hypot(Cx - a.pos.x, Cz - a.pos.z) / 6.5, 0.12, 0.32), t2: 0.2, t3: 0 };
      }
      const roll = dr > dl;
      if (!bodyFree(lx, lz, gl, (roll ? 1.0 : a.height) * s)) continue;
      let ex = lx, ez = lz;
      if (roll) {
        ex = Cx + dx * dr; ez = Cz + dz * dr;
        const mx = (lx + ex) / 2, mz = (lz + ez) / 2, ge = groundAt(ex, ez, gl + 0.3, 0.3), gm = groundAt(mx, mz, gl + 0.3, 0.3);
        if (Math.abs(ge - gl) > 0.3 || Math.abs(gm - gl) > 0.3 || !bodyFree(mx, mz, gm, 1.0 * s) || !bodyFree(ex, ez, ge, a.height * s)) continue;
      }
      return { x0: a.pos.x, y0: a.pos.y, z0: a.pos.z, Cx, Cz, yc, lx, lz, gl, ex, ez, roll, air: false, dx, dz, px: a.pos.x, pz: a.pos.z, t1: clamp(Math.hypot(Cx - a.pos.x, Cz - a.pos.z) / 6.5, 0.12, 0.32), t2: 0.24, t3: roll ? 0.42 : 0 };
    }
    return null;
  },
  // every frame of a dive, instead of the usual movement: winQ runs 0-1 up to the window, 1-2 down the other side, 2-3 the roll
  move(a, dt) {
    const p = a.winP; if (!(dt > 0)) return;
    if (!p || !a.alive || a.state !== 'ground' || a.vehicle || Math.hypot(a.pos.x - p.px, a.pos.z - p.pz) > 1.5) return this.stop(a, false);   // knocked out of it (respawned, teleported, in a car)
    a.winT += dt;
    const t = a.winT, T1 = p.t1, T2 = T1 + p.t2, T3 = T2 + p.t3; let x, y, z;
    if (t < T1) { const u = t / T1; x = lerp(p.x0, p.Cx, u); z = lerp(p.z0, p.Cz, u); y = p.yc > p.y0 ? p.y0 + (p.yc - p.y0) * (1 - (1 - u) * (1 - u)) : lerp(p.y0, p.yc, u); a.winQ = Math.max(0.001, u); }
    else if (t < T2) { const u = (t - T1) / p.t2; x = lerp(p.Cx, p.lx, u); z = lerp(p.Cz, p.lz, u); y = p.yc + (p.gl - p.yc) * u * u; a.winQ = 1 + u; }
    else if (t < T3) { const u = (t - T2) / p.t3, e = 1 - (1 - u) * (1 - u); x = lerp(p.lx, p.ex, e); z = lerp(p.lz, p.ez, e); y = groundAt(x, z, p.gl + 0.3, 0.3); a.winQ = 2 + u; }
    else return this.stop(a, true);
    a.vel.set((x - a.pos.x) / dt, (y - a.pos.y) / dt, (z - a.pos.z) / dt);   // (so the camera, the net and the animations know you're moving)
    a.pos.set(x, y, z); p.px = x; p.pz = z; a.onGround = false;
  },
  stop(a, done) {
    const p = a.winP; a.winP = null; a.winT = null; a.winQ = 0; a.winCD = Match.time + 0.35;
    if (!p) return;
    if (done && p.air) { a.vel.set(p.dx * 5, -3, p.dz * 5); a.onGround = false; }
    else if (done) { a.vel.set(p.dx * (p.roll ? 2.5 : 1), 0, p.dz * (p.roll ? 2.5 : 1)); a.onGround = true; a.groundT = 0; if (a === player) Sfx.noise(0.14, 300, 1, 0.22, 'lowpass'); }
    else a.vel.set(0, Math.min(0, a.vel.y), 0);
  },

  // ---- glass: a diver's pane breaks as they reach it (theirs or anyone's: the remote players' dive comes over the network)
  update() {
    if (!this.list.length) return;
    for (const a of actors) {
      if (!(a.winQ > 0) || !a.alive) { a._winHit = false; continue; }
      if (a._winHit || a.winQ < 0.75) continue;
      a._winHit = true;
      let best = null, bd = 3.2, bs = 0;
      for (const w of this.near(a.pos.x, a.pos.z, this._c)) {
        const rx = a.pos.x - w.cx, rz = a.pos.z - w.cz, side = rx * w.nx + rz * w.nz, lat = Math.abs(rx * w.ax + rz * w.az);
        if (lat > w.half + 0.5 || a.pos.y > w.y1 || a.pos.y < w.y0 - 3) continue;
        if (Math.abs(side) < bd) { bd = Math.abs(side); best = w; bs = side; }
      }
      if (best && best.glass && !best.broken) this.shatter(best, a.winQ < 1 ? (bs > 0 ? -1 : 1) : (bs > 0 ? 1 : -1));
    }
  },
  // a shot through a window breaks its pane (the ray has already stopped at whatever it hit, maxT away)
  shot(ox, oy, oz, dx, dy, dz, maxT) {
    for (const w of this.list) {
      if (w.broken || !w.glass || w.h.dead) continue;
      const dn = dx * w.nx + dz * w.nz; if (Math.abs(dn) < 1e-4) continue;
      const t = ((w.cx - ox) * w.nx + (w.cz - oz) * w.nz) / dn; if (t < 0 || t > maxT) continue;
      const hy = oy + dy * t; if (hy < w.y0 || hy > w.y1) continue;
      if (Math.abs((ox + dx * t - w.cx) * w.ax + (oz + dz * t - w.cz) * w.az) > w.half) continue;
      this.shatter(w, dn > 0 ? 1 : -1);
    }
  },
  // someone else's shot, from the muzzle to where it hit
  shotSeg(m, h) {
    const dx = h[0] - m[0], dy = h[1] - m[1], dz = h[2] - m[2], d = Math.hypot(dx, dy, dz); if (d < 0.1 || d > 400) return;
    this.shot(m[0], m[1], m[2], dx / d, dy / d, dz / d, d + 0.2);
  },
  // the pane bursts into shards (dir: +1 they fly out of the cabin, -1 in), with a crash and a tinkle
  shatter(w, dir) {
    w.broken = true;
    const cb = Cabins.list[w.cab]; if (cb) { (cb.broken || (cb.broken = []))[w.wi] = true; Cabins.t = 0; }
    const my = (w.y0 + w.y1) / 2, hh = (w.y1 - w.y0) / 2, ox = w.nx * dir * 0.25, oz = w.nz * dir * 0.25;
    for (let i = 0; i < 6; i++) {
      const l = (i / 5 - 0.5) * w.half * 1.7, y = my + (i % 2 ? 0.45 : -0.45) * hh;
      FX.burst(w.cx + w.ax * l + ox, y, w.cz + w.az * l + oz, i % 3 ? 0xd8ecff : 0xffffff, 5, 4.2, 0.75, 0.07, 16);
    }
    const v = Sfx.vol(w.cx, my, w.cz);
    if (v > 0.05) {
      Sfx.noise(0.45, 5200, 0.7, 0.45 * v, 'highpass'); Sfx.noise(0.18, 1800, 1.2, 0.25 * v);
      for (let k = 0; k < 5; k++) Sfx.tone(2400 + Math.random() * 2600, 0.09, 'triangle', 0.05 * v, -500, 0.05 + k * 0.045 + Math.random() * 0.03);
    }
  },
};
