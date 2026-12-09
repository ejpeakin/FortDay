// =====================================================================
//  Gift Hour: for the first GIFT_HOUR.minutes minutes of every hour (on the player's clock), Santa flies over the
//  island in his sleigh, pulled by four reindeer, and drops FortBux coins. Each coin is worth 1 FortBux to whoever
//  walks into it. Once a coin lands it only stays for 5 seconds (it blinks at the end), then it's gone.
//  Every player sees Santa pass over their own spot, about once a minute while Gift Hour lasts.
//  Models (src/77h_gifthour_data.js, packed by tools/gifthour_model.py): the uploaded sleigh, "Reindeer 3D" by
//  soufiane oujihi and "Interesting Coin" by Jihambru (both CC BY 4.0, credited in Settings). Santa himself is the
//  Santa skin's body (src/79g_elfmodel.js), standing in the sleigh.
//  Add ?gift=1 to the page address to make it Gift Hour all the time (for testing), ?gift=0 to turn it off.
// =====================================================================
const GIFT_HOUR = { minutes: 5, every: 60, speed: 30, height: 38, half: 260, dropNear: 85, dropGap: 0.11, life: 5, coinSize: 0.6, reach: 1.8, max: 240 };
const GiftHour = {
  geo: null, mats: null, root: null, sleigh: null, coins: [], inst: null, timer: 8, pass: null, got: 0, unsaved: 0, saveT: 0, hourShown: -1, lobbyShown: -1,
  // it is Gift Hour right now
  live() {
    if (this._ov === undefined) { let v = null; try { const q = new URLSearchParams(location.search).get('gift'); if (q === '1' || q === '0') v = q === '1'; } catch (e) {} this._ov = v; }
    if (this._ov != null) return this._ov;
    return new Date().getMinutes() < GIFT_HOUR.minutes;
  },
  hourId() { const d = new Date(); return d.getFullYear() * 1e6 + d.getMonth() * 1e4 + d.getDate() * 100 + d.getHours(); },
  // ---- the models
  part(e, u8) {
    let o = e.o; const nv = e.nv;
    const q = new Int16Array(u8.buffer, o, nv * 3); o += nv * 6;
    const n = new Int8Array(u8.buffer, o, nv * 3); o += nv * 3; o += o % 2;
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), g = new THREE.BufferGeometry();
    for (let i = 0; i < P.length; i++) { P[i] = q[i] * e.s; N[i] = n[i] / 127; }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    if (e.uv) { const t = new Uint16Array(u8.buffer, o, nv * 2); o += nv * 4; const U = new Float32Array(nv * 2); for (let i = 0; i < U.length; i++) U[i] = t[i] / 65535; g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); }
    if (e.col) { const c = new Uint8Array(u8.buffer, o, nv * 3); o += nv * 3; o += o % 2; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c).map(v => v / 255), 3)); }
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(u8.buffer.slice(o, o + e.nf * 6)), 1)); g.computeBoundingSphere(); return g;
  },
  build() {
    if (this.geo) return;
    const bin = atob(GIFTHOUR_B64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const M = GIFTHOUR_MODEL; this.geo = { sleigh: this.part(M.sleigh, u8), deer: this.part(M.deer, u8), coin: this.part(M.coin, u8) };
    const tx = new THREE.Texture(); tx.flipY = false; const img = new Image(); img.onload = () => { tx.image = img; tx.needsUpdate = true; }; img.src = 'data:image/jpeg;base64,' + GIFTHOUR_DEER_TEX;
    this.mats = {
      sleigh: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      deer: new THREE.MeshLambertMaterial({ map: tx, side: THREE.DoubleSide }),
      coin: new THREE.MeshPhongMaterial({ color: 0xf2b630, emissive: 0x5a3a00, specular: 0xfff0b0, shininess: 70, side: THREE.DoubleSide }),
      rein: new THREE.LineBasicMaterial({ color: 0x5a3b1c }),
    };
  },
  // the sleigh, its reindeer (two pairs in front, +x is forward) and Santa standing in it
  makeSleigh() {
    const g = new THREE.Group(), s = new THREE.Mesh(this.geo.sleigh, this.mats.sleigh); s.castShadow = true; g.add(s);
    const deer = [], pts = [];
    for (let r = 0; r < 2; r++) for (const side of [-1, 1]) {
      const d = new THREE.Group(), m = new THREE.Mesh(this.geo.deer, this.mats.deer); m.rotation.y = GIFT_DEER_TURN; d.add(m);
      d.position.set(3.6 + r * 2.0, 0.45, side * 0.75); g.add(d); deer.push(d);
      pts.push(2.1, 1.0, side * 0.5, d.position.x - 0.4, 1.0, side * 0.75);
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.add(new THREE.LineSegments(lg, this.mats.rein));
    g.userData = { deer, santa: null };
    return g;
  },
  addSanta(g) {
    if (g.userData.santa || SantaModel.state !== 'ready') return;
    const m = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ map: SantaModel.map });
    for (const geo of SantaModel.geos) m.add(new THREE.Mesh(geo, mat));   // (the skinned body drawn as made: standing)
    m.scale.setScalar(1.05); m.position.set(-0.35, 0.55, 0); m.rotation.y = Math.PI / 2; g.add(m); g.userData.santa = m;
  },
  // ---- every frame of a match
  update(dt) {
    if (!player || Match.state !== 'play') return;
    if (this.root && this.root.parent !== W.group) this.reset();   // a new match
    const on = this.live();
    if (on && this.hourShown !== this.hourId() && player.alive) {
      this.hourShown = this.hourId(); this.timer = Math.min(this.timer, 6);
      HUD.banner('GIFT HOUR!', 'Santa is flying over dropping FortBux. Grab the coins before they vanish!', 4); this.bells(0.9);
      if (typeof SantaModel !== 'undefined' && SantaModel.state === 'idle') SantaModel.load();
    }
    if (on && !this.pass && player.alive && (player.state === 'ground' || player.state === 'glide')) {
      this.timer -= dt; if (this.timer <= 0) { this.timer = GIFT_HOUR.every; this.start(); }
    }
    if (this.pass) this.fly(dt);
    this.coinsStep(dt);
    if (this.unsaved && (this.saveT -= dt) <= 0) { Profile.save(); this.unsaved = 0; }
    this.hud();
  },
  reset() {
    if (this.root && this.root.parent) this.root.parent.remove(this.root);
    this.root = null; this.sleigh = null; this.inst = null; this.pass = null; this.coins = []; this.timer = 8;
    if (this.unsaved) { Profile.save(); this.unsaved = 0; }
    this.got = 0; this.hud(true);
  },
  scene() {
    if (this.root) return this.root;
    this.build();
    const r = this.root = new THREE.Group(); W.group.add(r);
    this.inst = new THREE.InstancedMesh(this.geo.coin, this.mats.coin, GIFT_HOUR.max); this.inst.count = 0; this.inst.frustumCulled = false; r.add(this.inst);
    return r;
  },
  // a pass: from far on one side, straight over the player, to far on the other side
  start() {
    const r = this.scene(); if (!this.sleigh) { this.sleigh = this.makeSleigh(); r.add(this.sleigh); }
    const a = Math.random() * TAU, dx = Math.cos(a), dz = Math.sin(a), H = GIFT_HOUR.half;
    const cx = player.pos.x + (Math.random() - 0.5) * 16, cz = player.pos.z + (Math.random() - 0.5) * 16;
    const y = Math.max(topSurface(cx, cz), player.pos.y, W.waterY || 0) + GIFT_HOUR.height;
    this.pass = { x: cx - dx * H, z: cz - dz * H, y, dx, dz, t: 0, dur: 2 * H / GIFT_HOUR.speed, drop: 0, bellT: 0 };
    this.sleigh.visible = true; this.sleigh.rotation.set(0, Math.atan2(-dz, dx), 0);
  },
  fly(dt) {
    const p = this.pass, s = this.sleigh, v = GIFT_HOUR.speed; p.t += dt;
    if (p.t > p.dur) { this.pass = null; s.visible = false; return; }
    this.addSanta(s);
    const x = p.x + p.dx * v * p.t, z = p.z + p.dz * v * p.t, bob = Math.sin(p.t * 2.2) * 0.6;
    s.position.set(x, p.y + bob, z); s.rotation.z = Math.cos(p.t * 2.2) * 0.04; s.rotation.x = Math.sin(p.t * 1.3) * 0.05;
    s.userData.deer.forEach((d, i) => { const ph = p.t * 7 + i * 1.3; d.position.y = 0.45 + Math.abs(Math.sin(ph)) * 0.35; d.rotation.z = Math.sin(ph) * 0.12; });
    const far = Math.hypot(x - player.pos.x, z - player.pos.z);
    if ((p.bellT -= dt) <= 0 && far < 160) { p.bellT = 0.9; this.bells(Math.max(0.15, 1 - far / 160)); }
    if (far < GIFT_HOUR.dropNear) {
      p.drop -= dt;
      while (p.drop <= 0) {
        p.drop += GIFT_HOUR.dropGap;
        if (this.coins.length >= GIFT_HOUR.max) break;
        const sp = 3 + Math.random() * 4, ang = Math.random() * TAU;
        this.coins.push({ x: x - p.dx * 1.5, y: p.y + 0.6, z: z - p.dz * 1.5, vx: p.dx * v * 0.2 + Math.cos(ang) * sp, vy: 1.5, vz: p.dz * v * 0.2 + Math.sin(ang) * sp, spin: Math.random() * TAU, landed: -1, born: Match.time });
      }
    }
  },
  coinsStep(dt) {
    if (!this.inst) return;
    const L = GIFT_HOUR, m = _ghM, now = Match.time, P = player.pos;
    let n = 0;
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (c.landed < 0) {
        c.vy -= 13 * dt; const k = Math.max(0, 1 - 0.35 * dt); c.vx *= k; c.vz *= k;
        c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        const g = Math.max(groundAt(c.x, c.z, c.y + 1, 0.2), W.waterY || 0);   // (on the sea they land on the water)
        if (c.y <= g + 0.4) { c.y = g + 0.4; c.landed = now; }
        else if (now - c.born > 15) continue;   // (one that never lands, off the edge of the world: gone)
      }
      // walking into a coin picks it up (falling or on the ground)
      if (player.alive && Math.abs(c.x - P.x) < L.reach && Math.abs(c.z - P.z) < L.reach && Math.hypot(c.x - P.x, c.z - P.z) < L.reach && c.y > P.y - 0.6 && c.y < P.y + 2.6) { this.collect(c); continue; }
      if (c.landed >= 0 && now - c.landed > L.life) continue;   // 5 seconds on the ground: gone
      c.spin += dt * 4; this.coins[n++] = c;
    }
    this.coins.length = n;
    // draw the coins left (in their last 1.5 seconds they blink)
    let k = 0;
    for (const c of this.coins) {
      const age = c.landed < 0 ? 0 : now - c.landed;
      if (age > L.life - 1.5 && Math.floor(age * 8) % 2) continue;
      _ghQ.setFromAxisAngle(Y_AXIS, c.spin); _ghS.setScalar(L.coinSize); _ghV.set(c.x, c.y + (c.landed < 0 ? 0 : Math.sin(now * 3 + c.spin) * 0.06), c.z);
      m.compose(_ghV, _ghQ, _ghS); this.inst.setMatrixAt(k++, m);
    }
    this.inst.count = k; this.inst.instanceMatrix.needsUpdate = true;
  },
  collect(c) {
    Profile.d.coins += 1; this.got += 1; this.unsaved += 1; if (this.saveT <= 0) this.saveT = 3;
    Sfx.tone(1318, 0.07, 'square', 0.05); Sfx.tone(1976, 0.12, 'square', 0.05, 0, 0.06);
  },
  bells(vol) { [2093, 2637, 2349, 2794].forEach((f, i) => Sfx.tone(f, 0.12, 'triangle', 0.05 * vol, 0, i * 0.08)); },
  // a small counter at the top while Gift Hour lasts
  hud(hide) {
    let el = this._el;
    if (!el) { el = this._el = document.createElement('div'); el.id = 'giftHud'; el.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:30;pointer-events:none;padding:5px 14px;border-radius:999px;background:rgba(120,10,20,.82);border:1px solid rgba(255,215,120,.7);color:#ffe9a8;font:800 14px var(--f-body,system-ui);letter-spacing:.04em;text-shadow:0 1px 2px #000;display:none'; document.body.appendChild(el); }
    const show = !hide && Match.state === 'play' && (this.live() || this.coins.length > 0);
    el.style.display = show ? 'block' : 'none';
    if (show) { const t = 'GIFT HOUR · +' + this.got + ' FortBux'; if (el.textContent !== t) el.textContent = t; }
  },
  // in the lobby: say once an hour that Gift Hour is on
  lobby() {
    if (this._el && this._el.style.display !== 'none') this._el.style.display = 'none';
    if (this.root && Match.state === 'lobby') this.reset();
    if (!this.live() || this.lobbyShown === this.hourId() || typeof Social === 'undefined' || !Social.note) return;
    this.lobbyShown = this.hourId(); Social.note('It\'s Gift Hour! Santa is flying over the island dropping FortBux. Jump into a match and grab the coins.');
  },
};
const GIFT_DEER_TURN = 0;   // turns the reindeer model to face +x (forward)
const _ghM = new THREE.Matrix4(), _ghQ = new THREE.Quaternion(), _ghS = new THREE.Vector3(), _ghV = new THREE.Vector3();
