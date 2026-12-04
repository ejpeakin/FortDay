// =====================================================================
//  Playground: a free-play mode. You start on a small grassy islet in the corner of the sea, away from the
//  island, with a build grid on the grass and a couple of trees. On it:
//  - a weapon gallery with every weapon in the game on its own stand (step on a coloured pad to pick the rarity)
//    and stands for heals. Taking one costs nothing and the stand never runs out.
//  - a walled 1v1 arena for you and friends from your room, with a pad at each end to come back on
//  - unlimited materials and ammo, so you can practise building anywhere
//  - a teleporter that drops you onto the full island. "Back to the Playground" in the pause menu brings you back.
//  No storm, no bus, no bots, no loot dropped when you're eliminated: you come back after 3 seconds with your loadout.
//  Nothing here is shared between players except where they stand and the fights themselves, so every game
//  builds the same islet on its own (no random numbers).
// =====================================================================
const PG_HALF = 55;                       // the islet is 110 m across
const PG_CX = 585, PG_CZ = 585;           // in the sea, past the island's south-east shore (the island is about 530 m round)
const PG_ROWS = [
  ['Rifles', ['ar', 'ridgeback', 'hawkeye', 'viper', 'stormcaller', 'frostbite']],
  ['Shotguns', ['shotgun', 'rattler', 'twinfang', 'stormdrum', 'sledge', 'kicker']],
  ['SMGs', ['smg', 'stinger', 'whisper', 'hornet', 'heal:medkit', 'heal:shield']],
  ['Snipers', ['sniper', 'hunter', 'quickscope', 'anvil']],
  ['Pistols', ['pistol', 'handcannon', 'rapidfire', 'silencer']],
  ['Heavy and melee', ['rocket', 'quadlauncher', 'shock', 'katana', 'voidgauntlets']],
];
const Playground = {
  on: false, group: null, stands: [], pads: [], rar: 4, tele: null, t: 0, teleCD: 0, backShown: null, swirl: null,
  // local (u, v) on the islet to world (x, z)
  X(u) { return PG_CX + u; }, Z(v) { return PG_CZ + v; },
  inside(p) { return !!p && Math.abs(p.x - PG_CX) < PG_HALF + 2 && Math.abs(p.z - PG_CZ) < PG_HALF + 2; },
  inArena(p) { const u = p.x - PG_CX, v = p.z - PG_CZ; return u > 12 && u < 50 && v > -48 && v < -10; },
  // what the gallery hands out at the rarity you picked (named weapons always have their own rarity)
  rarityOf(wid) { const w = WEAPONS[wid]; return w.exotic ? 6 : w.mythic ? 5 : Math.max(w.minR || 0, Math.min(4, this.rar)); },

  // ---------------------------------------------------------------- the islet (built by every game the same way)
  setup() {
    this.on = true; this.stands = []; this.pads = []; this.t = 0; this.teleCD = 0; this.backShown = null;
    const Y = Math.ceil((W.waterY + 2) / TH) * TH;   // a whole storey up, so walls and floors sit flush on the grass
    this.Y = Y;
    W.pg = { x0: PG_CX - PG_HALF, x1: PG_CX + PG_HALF, z0: PG_CZ - PG_HALF, z1: PG_CZ + PG_HALF, y: Y };   // groundH() reads this
    const g = this.group = new THREE.Group(); W.group.add(g);
    const b = new Batch(), eb = new Batch(); b.tough = true;
    const th = W.theme, grass = th.grass, grass2 = th.grass2, X = u => this.X(u), Z = v => this.Z(v), H = PG_HALF;
    // ground: a slab of grass on an earth block, with the build grid drawn in a darker green
    b.box(X(-H), W.waterY - 14, Z(-H), X(H), Y - 0.5, Z(H), 0x7a5a3a);
    b.box(X(-H), Y - 0.5, Z(-H), X(H), Y, Z(H), grass);
    const t0 = Math.ceil(X(-H) / T), t1 = Math.floor(X(H) / T), s0 = Math.ceil(Z(-H) / T), s1 = Math.floor(Z(H) / T);
    for (let i = t0; i <= t1; i++) b.box(i * T - 0.07, Y, Z(-H), i * T + 0.07, Y + 0.02, Z(H), grass2);
    for (let j = s0; j <= s1; j++) b.box(X(-H), Y, j * T - 0.07, X(H), Y + 0.02, j * T + 0.07, grass2);
    // a low stone rim round the edge
    const rim = 0x8a8f99, rimT = 0x9ea4ae;
    solid(b, X(-H), Y, Z(-H), X(H), Y + 0.9, Z(-H + 0.6), rim, 'brick'); solid(b, X(-H), Y, Z(H - 0.6), X(H), Y + 0.9, Z(H), rim, 'brick');
    solid(b, X(-H), Y, Z(-H), X(-H + 0.6), Y + 0.9, Z(H), rim, 'brick'); solid(b, X(H - 0.6), Y, Z(-H), X(H), Y + 0.9, Z(H), rim, 'brick');
    b.box(X(-H), Y + 0.9, Z(-H), X(H), Y + 1.0, Z(-H + 0.6), rimT); b.box(X(-H), Y + 0.9, Z(H - 0.6), X(H), Y + 1.0, Z(H), rimT);
    b.box(X(-H), Y + 0.9, Z(-H), X(-H + 0.6), Y + 1.0, Z(H), rimT); b.box(X(H - 0.6), Y + 0.9, Z(-H), X(H), Y + 1.0, Z(H), rimT);
    this.buildGallery(b, Y);
    this.buildArena(b, eb, Y);
    this.buildTele(b, Y);
    for (const [u, v, s] of [[-12, 44, 1], [14, 40, 1.15], [44, 22, 0.9]]) this.tree(b, X(u), Y, Z(v), s);
    // signs
    this.sign('WEAPONS', 'Walk up to a stand to take it', X(-31.5), Y + 3.2, Z(-51), 11, 2.6);
    this.sign('1v1 ARENA', 'Fight friends from your room', X(31), Y + 6.2, Z(-9.4), 10, 2.4);
    this.sign('TO THE FULL ISLAND', 'Step on the pad', X(-34), Y + 5.4, Z(28.6), 9, 2.2);
    this.floorText('BUILD ZONE · UNLIMITED MATERIALS', X(30), Y, Z(22), 18, 1.6);
    this.floorText('STEP ON A COLOUR TO CHANGE THE RARITY', X(-31.5), Y, Z(-15.8), 17, 1.4);
    PG_ROWS.forEach(([name], r) => this.floorText(name.toUpperCase(), X(-31.5), Y, Z(-47.6 + r * 4.4), 10, 0.9));
    if (b.count) g.add(b.mesh(MAT.batch, true));
    if (eb.count) g.add(eb.mesh(MAT.glow, false));
    repaintMap(X(-H) - 4, Z(-H) - 4, X(H) + 4, Z(H) + 4);   // the islet shows on the map
  },
  // every weapon on its own stand, in rows by kind; five rarity pads in front of them
  buildGallery(b, Y) {
    PG_ROWS.forEach(([, ids], r) => ids.forEach((id, c) => {
      const x = this.X(-40 + c * 3.4), z = this.Z(-46 + r * 4.4);
      solid(b, x - 0.55, Y, z - 0.55, x + 0.55, Y + 0.5, z + 0.55, 0x4a4f5a, 'metal');
      b.box(x - 0.62, Y + 0.5, z - 0.62, x + 0.62, Y + 0.56, z + 0.62, 0x2a2e36);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 20), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      disc.position.set(x, Y + 0.6, z); this.group.add(disc);
      const holder = new THREE.Group(); holder.position.set(x, Y + 1.35, z); this.group.add(holder);
      const s = { x, y: Y + 1.2, z, id, disc, holder, key: '' };
      if (id.startsWith('heal:')) { s.hid = id.slice(5); this.healModel(s); } else s.wid = id;
      this.stands.push(s);
    }));
    for (let r = 0; r <= 4; r++) {
      const x = this.X(-40 + r * 3.4), z = this.Z(-19);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.06, 28), new THREE.MeshBasicMaterial({ color: RARITY[r].hex })); m.position.set(x, Y + 0.03, z); this.group.add(m);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.07, 6, 32), new THREE.MeshBasicMaterial({ color: 0xffffff })); ring.rotation.x = Math.PI / 2; ring.position.set(x, Y + 0.08, z); ring.visible = false; this.group.add(ring);
      this.pads.push({ r, x, z, m, ring });
    }
    this.refreshStands();
  },
  healModel(s) {
    const g = new THREE.Group();
    if (s.hid === 'medkit') { const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.36), lam(0xf4f4f4)); g.add(box); for (const [w, h] of [[0.36, 0.1], [0.1, 0.3]]) { const c = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), lam(0xe0303a)); c.position.z = 0.19; g.add(c); } }
    else { const bot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), lam(0x2a7cff)); g.add(bot); const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.22, 10), lam(0x9fd0ff)); neck.position.y = 0.28; g.add(neck); }
    s.holder.add(g); s.disc.material.color.setHex(RARITY[HEALS[s.hid].rarity].hex);
  },
  // put each stand's weapon in the chosen rarity
  refreshStands() {
    for (const s of this.stands) {
      if (!s.wid) continue;
      const r = this.rarityOf(s.wid), key = s.wid + '|' + r; if (key === s.key) continue; s.key = key;
      while (s.holder.children.length) s.holder.remove(s.holder.children[0]);
      const m = gunModel({ wid: s.wid, rarity: r }, 0x3a3a42); m.scale.setScalar(1.5); s.holder.add(m);
      s.disc.material.color.setHex(RARITY[r].hex);
    }
    for (const p of this.pads) p.ring.visible = p.r === this.rar;
  },
  // walls 4.6 m high round a 38 m square, a gate facing the spawn, two low covers and a pad at each end
  buildArena(b, eb, Y) {
    const X = u => this.X(u), Z = v => this.Z(v), h = 4.6, t = 0.8, st = 0x7d8492, top = 0x5d6370;
    const wall = (x0, z0, x1, z1) => { solid(b, x0, Y, z0, x1, Y + h, z1, st, 'brick'); b.box(x0 - 0.1, Y + h, z0 - 0.1, x1 + 0.1, Y + h + 0.25, z1 + 0.1, top); };
    wall(X(12), Z(-48), X(50), Z(-48 + t));                 // north
    wall(X(12), Z(-48), X(12 + t), Z(-10));                 // west
    wall(X(50 - t), Z(-48), X(50), Z(-10));                 // east
    wall(X(12), Z(-10 - t), X(28.5), Z(-10)); wall(X(33.5), Z(-10 - t), X(50), Z(-10));   // south, with the gate
    b.box(X(12.8), Y, Z(-47.2), X(49.2), Y + 0.03, Z(-10.8), 0xc9b48a);   // sandy floor
    for (const u of [22, 40]) solid(b, X(u - 1.6), Y, Z(-29.4), X(u + 1.6), Y + 1.4, Z(-28.6), 0x9aa1ad, 'brick');
    for (const [v, c] of [[-14.5, 0x3f95ff], [-43.5, 0xff4a5a]]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.06, 28), new THREE.MeshBasicMaterial({ color: c })); m.position.set(X(31), Y + 0.04, Z(v)); this.group.add(m);
    }
    // gate posts with lights
    for (const u of [28, 34]) { solid(b, X(u - 0.5), Y, Z(-10.9), X(u + 0.5), Y + 5.6, Z(-9.9), 0x5d6370, 'brick'); eb.box(X(u - 0.25), Y + 5.6, Z(-10.65), X(u + 0.25), Y + 6.0, Z(-10.15), 0xffd84a); }
  },
  buildTele(b, Y) {
    const x = this.X(-34), z = this.Z(32);
    b.box(x - 2.2, Y, z - 2.2, x + 2.2, Y + 0.25, z + 2.2, 0x3a3f4a);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.08, 32), new THREE.MeshBasicMaterial({ color: 0x3ff0d0 })); pad.position.set(x, Y + 0.3, z); this.group.add(pad);
    for (const sx of [-1, 1]) solid(b, x + sx * 2 - 0.3, Y, z - 0.3, x + sx * 2 + 0.3, Y + 4.4, z + 0.3, 0x5d6370, 'metal');
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2, 0.18, 8, 32, Math.PI), new THREE.MeshBasicMaterial({ color: 0x3ff0d0 })); arch.position.set(x, Y + 4.4, z); this.group.add(arch);
    const sw = new THREE.Group(); sw.position.set(x, Y + 0.4, z);
    for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.2 - i * 0.3, 0.04, 6, 28), new THREE.MeshBasicMaterial({ color: 0xbffff4, transparent: true, opacity: 0.7 })); r.rotation.x = Math.PI / 2; r.userData.k = i; sw.add(r); }
    this.group.add(sw); this.swirl = sw; this.tele = { x, z, y: Y + 0.3 };
  },
  tree(b, x, y, z, s) {
    b.geo(new THREE.CylinderGeometry(0.28 * s, 0.4 * s, 2.6 * s, 8).translate(x, y + 1.3 * s, z), 0x6b4a2b);
    const leaf = Xmas.live ? [0x2f6e4a, 0x3a7d55] : [0x2f8a3c, 0x3a9b46];
    for (let i = 0; i < 3; i++) { const r = (2.4 - i * 0.55) * s, h = 2.6 * s; b.geo(new THREE.ConeGeometry(r, h, 10).translate(x, y + (2.2 + i * 1.5) * s + h / 2, z), leaf[i % 2]); if (Xmas.live) b.geo(new THREE.ConeGeometry(r * 0.5, h * 0.3, 10).translate(x, y + (2.2 + i * 1.5) * s + h * 0.85, z), 0xf4f8fc); }
    Grid.add({ minX: x - 0.4 * s, maxX: x + 0.4 * s, minZ: z - 0.4 * s, maxZ: z + 0.4 * s, minY: y, maxY: y + 7 * s, kind: 'static', mat: 'wood', tough: true });
  },
  sign(title, sub, x, y, z, w, h) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const g = c.getContext('2d');
    g.fillStyle = '#141826'; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = '#ffd84a'; g.lineWidth = 10; g.strokeRect(5, 5, c.width - 10, c.height - 10);
    g.textAlign = 'center'; g.fillStyle = '#ffffff'; g.font = '900 ' + Math.round(c.height * 0.42) + 'px "Luckiest Guy", Impact, sans-serif'; g.fillText(title, c.width / 2, c.height * 0.55);
    g.fillStyle = '#ffd84a'; g.font = '700 ' + Math.round(c.height * 0.17) + 'px system-ui, sans-serif'; g.fillText(sub, c.width / 2, c.height * 0.85);
    const tx = new THREE.CanvasTexture(c); tx.minFilter = THREE.LinearFilter;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide })); m.position.set(x, y, z); this.group.add(m);
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, y - this.Y - h / 2, 6), lam(0x3a3f4a)); p.position.set(x + sx * (w / 2 - 0.4), (y - h / 2 + this.Y) / 2, z - 0.05); this.group.add(p); }
  },
  floorText(text, x, y, z, w, h) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.max(32, Math.round(1024 * h / w)); const g = c.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,255,255,0.92)'; g.font = '900 ' + Math.round(c.height * 0.7) + 'px "Luckiest Guy", Impact, sans-serif';
    g.fillText(text, c.width / 2, c.height / 2, c.width - 20);
    const tx = new THREE.CanvasTexture(c); tx.minFilter = THREE.LinearFilter;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.04, z); this.group.add(m);
  },

  // ---------------------------------------------------------------- players
  // where players stand at the start, and come back after an elimination
  spawnPoint(i) { const a = (i % 8) / 8 * TAU, r = i ? 3 : 0; return { x: this.X(Math.sin(a) * r), z: this.Z(24 + Math.cos(a) * r) }; },
  place(a, i) {
    const p = this.spawnPoint(i);
    a.state = 'ground'; a.vehicle = null; a.pos.set(p.x, this.Y + 0.1, p.z); a.vel.set(0, 0, 0); a.yaw = Math.PI; a.pitch = -0.05;
    a.hp = 100; a.shield = 100; a.onGround = true;
  },
  // set up everyone in a new match (the host, or a game on its own)
  start() {
    Bus.active = false; if (Bus.mesh) Bus.mesh.visible = false; stormMesh.visible = false;
    actors.filter(a => !a.npc).forEach((a, i) => this.place(a, i));
    this.kit(player); HUD.dirty = true;
  },
  // a guest's own character: the host already put it on the islet
  guestStart() { Bus.active = false; if (Bus.mesh) Bus.mesh.visible = false; stormMesh.visible = false; player.state = 'ground'; player.shield = 100; this.kit(player); },
  kit(a) {
    if (!a) return;
    a.inv = [{ kind: 'pick' }, makeWeapon('ar', 4), makeWeapon('shotgun', 4), null, null, null]; a.slot = 1;
    for (const m of MAT_ORDER) a.mats[m] = 999; for (const k in a.ammo) a.ammo[k] = 999;
  },
  stop() { this.on = false; this.group = null; this.stands = []; this.pads = []; this.swirl = null; this.tele = null; const bb = $('pgBackBtn'); if (bb) bb.hidden = true; this.backShown = null; },
  // eliminated: back in 3 seconds (on an arena pad if you were in the arena), keeping what you carried
  onElim(t, src) {
    t.respawnT = 3;
    if (this.inArena(t.pos)) { const far = (v, s) => !s ? 0 : Math.hypot(s.pos.x - this.X(31), s.pos.z - this.Z(v)); t.pgPad = far(-14.5, src) >= far(-43.5, src) ? -14.5 : -43.5; }
    else t.pgPad = null;
    if (t === player) HUD.banner('Eliminated', src && src !== t ? 'by ' + src.name + ' · back in 3 seconds' : 'Back in 3 seconds', 2.5);
  },
  respawn(a) {
    a.alive = true; a.hp = 100; a.shield = 100; a.stamina = 100; a.exhausted = false; a.crawl = false; a.over = a.overMax; a.invuln = 2;
    a.respawnT = 0; a.useT = 0; a.reloadT = 0; a._dissolveAt = 0; a._dieT = null; a.channel = null; a.emote = null;
    a.state = 'ground'; a.vehicle = null; a.vel.set(0, 0, 0); a.noFallT = Match.time + 2;
    if (a.pgPad != null) { a.pos.set(this.X(31) + rnd(-1, 1), this.Y + 0.1, this.Z(a.pgPad) + rnd(-1, 1)); a.yaw = a.pgPad > -29 ? Math.PI : 0; }
    else { const p = this.spawnPoint(actors.indexOf(a) % 8); a.pos.set(p.x, this.Y + 0.1, p.z); a.yaw = Math.PI; }
    if (!a.inv[1] && !a.inv[2]) this.kit(a);
    if (a === player) { HUD.dirty = true; Match.spectate = null; }
    Match.recount();
  },
  // through the teleporter: drop in over a town on the full island, glider and all
  toIsland(a) {
    const p = W.pois.length ? pick(W.pois) : { x: 0, z: 0, r: 30 }, ang = Math.random() * TAU, d = Math.random() * (p.r || 30) * 0.6, x = p.x + Math.cos(ang) * d, z = p.z + Math.sin(ang) * d;
    FX.burst(a.pos.x, a.pos.y + 1, a.pos.z, 0x3ff0d0, 30, 6, 0.9, 0.16, -1);
    a.state = 'sky'; a.vehicle = null; a.vel.set(0, -10, 0); a.pos.set(x, Math.max(groundH(x, z), W.waterY) + 90, z); a.noFallT = Match.time + 6;
    [523, 784, 1046, 1568].forEach((f, i) => Sfx.tone(f, 0.2, 'sine', 0.1, 0, i * 0.06));
    HUD.banner('The full island', 'Pause and pick "Back to the Playground" to come back', 4);
  },
  home(a) {
    if (!a || !a.alive) return;
    const p = this.spawnPoint(0); a.state = 'ground'; if (a.vehicle) Vehicles.exit(a, false); a.vehicle = null;
    a.pos.set(p.x + rnd(-2, 2), this.Y + 0.1, p.z + rnd(-2, 2)); a.vel.set(0, 0, 0); a.yaw = Math.PI; a.noFallT = Match.time + 2;
    FX.burst(a.pos.x, a.pos.y + 1, a.pos.z, 0x3ff0d0, 30, 6, 0.9, 0.16, -1); Sfx.tone(1046, 0.2, 'sine', 0.1, 0, 0);
    HUD.banner('Back at the Playground', '', 2);
  },

  // ---------------------------------------------------------------- taking things from the stands
  near(score) {
    let best = null, bs = 1e9;
    for (const s of this.stands) { const v = score(s.x, s.y, s.z, 2.2); if (v >= 0 && v < bs) { bs = v; best = s; } }
    if (!best) return null;
    const a = player, full = a.inv.slice(1).every(Boolean);
    if (best.hid) return { s: bs, b: { kind: 'pg', obj: best, label: 'Take ' + HEALS[best.hid].name, color: RARITY[HEALS[best.hid].rarity].css } };
    const r = this.rarityOf(best.wid);
    return { s: bs, b: { kind: 'pg', obj: best, label: (full ? 'Swap for ' : 'Take ') + RARITY[r].name + ' ' + WEAPONS[best.wid].name, color: RARITY[r].css } };
  },
  take(s) {
    const a = player; if (!a || !a.alive) return;
    if (s.hid) { const left = giveItem(a, { kind: 'heal', hid: s.hid, count: HEALS[s.hid].stack }); if (left) HUD.toast('No room for more ' + HEALS[s.hid].name); else HUD.toast('+' + HEALS[s.hid].name); }
    else {
      const it = makeWeapon(s.wid, this.rarityOf(s.wid));
      let i = a.inv.findIndex((x, k) => k > 0 && !x);
      if (i < 0) i = a.slot > 0 ? a.slot : 1;   // full: it replaces the item in your hand
      a.inv[i] = it; switchSlot(a, i); a.reloadT = 0;
      HUD.toast(RARITY[it.rarity].name + ' ' + WEAPONS[it.wid].name);
    }
    FX.burst(s.x, s.y + 0.2, s.z, s.wid ? RARITY[this.rarityOf(s.wid)].hex : 0xffffff, 10, 3, 0.5, 0.1, -1);
    Sfx.pickup(); HUD.dirty = true;
  },

  // ---------------------------------------------------------------- every frame
  update(dt) {
    if (!this.on || Match.state !== 'play' || Match.mode !== 'playground') return;
    this.t += dt; if (this.teleCD > 0) this.teleCD -= dt;
    // the guns turn slowly on their stands, and the teleporter swirls
    if (camera.position.distanceToSquared(_v4.set(PG_CX, this.Y, PG_CZ)) < 140 * 140) {
      for (const s of this.stands) s.holder.rotation.y = this.t * 0.8 + s.x * 0.3;
      if (this.swirl) this.swirl.children.forEach(r => { const k = (this.t * 0.6 + r.userData.k / 3) % 1; r.position.y = k * 3.6; r.material.opacity = 0.8 * (1 - k); r.scale.setScalar(1 - k * 0.4); });
    }
    const a = player; if (!a) return;
    if (a.alive) {
      for (const m of MAT_ORDER) if (a.mats[m] < 999) a.mats[m] = 999;
      for (const k in a.ammo) if (a.ammo[k] < 999) a.ammo[k] = 999;
      if (a.state === 'ground' && a.onGround && Math.abs(a.pos.y - this.Y) < 0.8) {
        for (const p of this.pads) if (p.r !== this.rar && Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < 1.15) { this.rar = p.r; this.refreshStands(); Sfx.tone(660 + p.r * 110, 0.15, 'triangle', 0.12, 0, 0); HUD.toast('The stands now hand out ' + RARITY[p.r].name + ' weapons'); }
        const T2 = this.tele; if (T2 && this.teleCD <= 0 && Math.hypot(a.pos.x - T2.x, a.pos.z - T2.z) < 1.6) { this.teleCD = 2; this.toIsland(a); }
      }
      // fell off into the sea: back onto the grass
      if (a.inWater && Math.abs(a.pos.x - PG_CX) < PG_HALF + 40 && Math.abs(a.pos.z - PG_CZ) < PG_HALF + 40) this.home(a);
    }
    const back = !this.inside(a.pos) && a.alive;
    if (back !== this.backShown) { this.backShown = back; const bb = $('pgBackBtn'); if (bb) bb.hidden = !back; }
  },
  // the line at the top of the HUD, where the storm timer usually is
  where() { return player && this.inside(player.pos) ? 'Playground · free play' : 'Full island · free play'; },
};
