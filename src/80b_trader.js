// =====================================================================
//  The Barter Bot: a trading robot standing in the exact middle of the island in Battle Royale (Solo, Duos, Trios,
//  Squads). Walk up and press the interact key to swap ammo, materials or the weapon you hold for other gear.
//  He hurts nobody, and the bots leave him alone. Hurt him and he turns on you: he has twice a player's health and
//  hunts you across the whole island with his SMG (it never runs dry) until you are eliminated or he is. Then he
//  walks back to the middle and trades again.
//  His body is the uploaded rigged mannequin, painted as a robot by tools/trader_model.py (assets/trader.glb), with a
//  visor, glowing eyes, an antenna, ear bolts and a chest light added here. He plays its own animations.
// =====================================================================
const TRADER_MODES = ['solo', 'duos', 'trios', 'squads'];
const TRADER_HP = 200;   // a player has 100
const TRADER_NAME = 'Barter Bot';
// what he trades. give: what it costs ([ammo, n] / [mat, n] / ['held']), get(): what you get
const TRADES = [
  { give: [['light', 60]], get: () => [makeWeapon('smg', 2)], what: 'Buzzsaw SMG', r: 2 },
  { give: [['medium', 90]], get: () => [makeWeapon('ar', 2)], what: 'Trailblazer AR', r: 2 },
  { give: [['shells', 16]], get: () => [makeWeapon('shotgun', 2)], what: 'Brawler Pump', r: 2 },
  { give: [['heavy', 24], ['metal', 120]], get: () => [makeWeapon('sniper', 3)], what: 'Longshot Bolt', r: 3 },
  { give: [['rockets', 6], ['brick', 200]], get: () => [makeWeapon('rocket', 3)], what: 'Thunderclap RPG', r: 3 },
  { give: [['wood', 200]], get: () => [{ kind: 'heal', hid: 'shield', count: 2 }], what: '2 Shield Potions', r: 2 },
  { give: [['brick', 150]], get: () => [{ kind: 'heal', hid: 'medkit', count: 1 }], what: 'Med-Kit', r: 1 },
  { give: [['wood', 100]], get: () => [{ kind: 'ammo', ammo: 'light', count: 120 }, { kind: 'ammo', ammo: 'medium', count: 90 }], what: '120 Light + 90 Medium ammo', r: 0 },
  { give: [['metal', 150], ['held']], up: true, what: 'Your weapon, one rarity higher', r: 4 },
  { give: [['held']], sell: true, what: 'Ammo for it + 60 metal', r: 0 },
];
const TRADE_AMMO = { light: 'Light ammo', medium: 'Medium ammo', heavy: 'Heavy ammo', shells: 'Shells', rockets: 'Rockets' };
const TRADE_MATS = { wood: 'Wood', brick: 'Brick', metal: 'Metal' };

// ---- his body
const TraderModel = {
  state: 'idle', gltf: null, url: 'assets/trader.glb',
  load() {
    if (this.state !== 'idle') return; this.state = 'loading';
    const done = g => { this.gltf = g; this.state = 'ready'; }, fail = e => { this.state = 'failed'; console.warn('Barter Bot model failed to load', e); };
    const asText = () => fetch(this.url + '.txt').then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).then(t => {
      const bin = atob(t.trim()), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      new THREE.GLTFLoader().parse(u8.buffer, '', done, fail);
    }).catch(fail);
    new THREE.GLTFLoader().load(this.url, done, undefined, asText);
  },
  make() {
    const src = this.gltf.scene, body = THREE.SkeletonUtils ? THREE.SkeletonUtils.clone(src) : src, root = new THREE.Group(); root.add(body);
    const mat = new THREE.MeshPhongMaterial({ vertexColors: true, skinning: true, shininess: 80, specular: 0x5c636c });
    const bones = {}; body.traverse(o => { if (o.isSkinnedMesh) { o.material = mat; o.frustumCulled = false; o.castShadow = true; } if (o.isBone) bones[o.name] = o; });
    body.updateMatrixWorld(true);
    // parts laid on him as he was made (standing in a T, facing +z, 1.83 m tall), then carried by a bone
    const glow = new THREE.MeshBasicMaterial({ color: 0x5ff2ff }), dark = new THREE.MeshPhongMaterial({ color: 0x15181d, shininess: 120, specular: 0x8a96a6 }), steel = new THREE.MeshPhongMaterial({ color: 0x9aa4ae, shininess: 90, specular: 0x777777 });
    const red = new THREE.MeshBasicMaterial({ color: 0xff3b3b });
    const on = (bn, mesh, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const b = bones[bn]; if (!b) return null; const M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
      const L = new THREE.Matrix4().copy(b.matrixWorld).invert().multiply(M); L.decompose(mesh.position, mesh.quaternion, mesh.scale); b.add(mesh); return mesh;
    };
    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 28, 1, true, -1.25, 2.5), dark); visor.geometry.scale(1, 1, 1.12); on('head', visor, 0, 1.705, 0.004);
    const eyes = [];
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.016, 0.01), glow); eyes.push(on('head', e, s * 0.032, 1.708, 0.112, 0, s * 0.28, 0)); }
    on('head', new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.13, 6), steel), 0.035, 1.88, -0.02, 0, 0, -0.12);
    const tip = on('head', new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), red), 0.043, 1.948, -0.02);
    for (const s of [-1, 1]) on('head', new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 16), steel), s * 0.09, 1.69, -0.005, 0, 0, Math.PI / 2);
    on('spine_03', new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 20), glow), 0, 1.34, 0.128, Math.PI / 2, 0, 0);
    on('spine_03', new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 20), steel), 0, 1.34, 0.13);
    on('spine_03', new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.08), steel), 0, 1.3, -0.17);   // a power pack on his back
    for (const s of [-1, 1]) on('spine_03', new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.05, 12), glow), s * 0.06, 1.3, -0.215, Math.PI / 2, 0, 0);
    const mixer = new THREE.AnimationMixer(body), acts = {};
    for (const c of this.gltf.animations) { const a = mixer.clipAction(c); acts[c.name] = a; }
    acts.Death_A.setLoop(THREE.LoopOnce, 1); acts.Death_A.clampWhenFinished = true;
    acts.Greeting.setLoop(THREE.LoopOnce, 1); acts.Greeting.clampWhenFinished = false;
    return { root, body, mixer, acts, cur: null, bones, eyes, tip, glow, gun: null };
  },
  // a plain blocky robot in the same colours, for when his model cannot be loaded, so he is never invisible
  block() {
    const root = new THREE.Group(), P = c => new THREE.MeshPhongMaterial({ color: c, shininess: 70, specular: 0x5c636c });
    const glow = new THREE.MeshBasicMaterial({ color: 0x5ff2ff }), limb = P(0xb4bec9), dark = P(0x3a414b), visor = P(0x15181d);
    const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; root.add(b); return b; };
    for (const s of [-1, 1]) { box(0.16, 0.82, 0.18, limb, s * 0.11, 0.41, 0); box(0.12, 0.62, 0.14, limb, s * 0.3, 1.16, 0); box(0.13, 0.12, 0.15, dark, s * 0.3, 0.8, 0); }
    box(0.36, 0.14, 0.22, dark, 0, 0.88, 0); box(0.34, 0.24, 0.24, P(0x1d4f8c), 0, 1.06, 0); box(0.44, 0.3, 0.28, P(0x2466b4), 0, 1.32, 0);
    box(0.26, 0.26, 0.26, P(0xdfe5ea), 0, 1.66, 0); box(0.22, 0.07, 0.02, visor, 0, 1.68, 0.135); box(0.06, 0.06, 0.02, glow, 0, 1.34, 0.145);
    const eyes = [-1, 1].map(s => box(0.05, 0.02, 0.01, glow, s * 0.045, 1.685, 0.147));
    box(0.012, 0.13, 0.012, P(0x9aa4ae), 0.04, 1.86, 0);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3b3b })); tip.position.set(0.04, 1.94, 0); root.add(tip);
    return { root, body: root, mixer: null, acts: {}, cur: null, bones: {}, eyes, tip, glow, gun: null, simple: true };
  },
};

// ---- the trader himself
const Trader = {
  rig: null, on: false, tag: null,
  actor() { for (const a of actors) if (a.trader) return a; return null; },
  // at the start of a Battle Royale match (not for guests: theirs comes from the host's roster)
  spawn() {
    if (!TRADER_MODES.includes(Match.mode) || Net.guest) return;
    const x = 0, z = 0, y = Math.max(topSurface(x, z), W.waterY);
    const a = newActor({ name: TRADER_NAME, team: -7, npc: true, trader: true, hp: TRADER_HP, maxHp: TRADER_HP, scale: 1.08, state: 'ground', look: { shirt: 0x2466b4, pants: 0x1d4f8c, skin: 0xc7cfd8, sleeve: 0xb4bec9, hat: 0x5ff2ff, pack: 0x9aa4ae, glider: 0x000000, gun: 0x5ff2ff } });
    a.inv[1] = makeWeapon('smg', 3); a.slot = 1; a.pos.set(x, y, z); a.yaw = Math.PI;
    initBotAI(a, 0.6); a.ai.err = 0.05; a.ai.home = a.pos.clone(); a.ai.grudges = [];
    actors.push(a);
  },
  // somebody hurt him: he goes after them
  hurt(t, src) {
    if (!src || src === t || !src.alive) return;
    const ai = t.ai; if (!ai.grudges.includes(src)) {
      ai.grudges.push(src);
      if (src === player) { HUD.banner(TRADER_NAME + ' is coming for you', 'You hurt him. He will hunt you down until one of you is eliminated.', 3.5); Sfx.tone(180, 0.5, 'sawtooth', 0.12, -60); }
    }
    ai.t = 0;
    if (this.on && src === player) this.close();
  },
  hostileTo(a) { const t = this.actor(); return !!(t && t.ai && t.ai.grudges.includes(a)); },
  // his thinking (botDecide hands over to this): nobody to punish, he goes home; else the closest one he is after,
  // wherever they are on the island. He always knows where they are, and shoots when he can see them.
  decide(a) {
    const ai = a.ai, now = Match.time;
    ai.grudges = ai.grudges.filter(o => o.alive && actors.includes(o));
    if (!ai.grudges.length) { ai.target = null; ai.mode = 'guard'; return; }
    let best = null, bd = 1e18; for (const o of ai.grudges) { const d = o.pos.distanceToSquared(a.pos); if (d < bd) { bd = d; best = o; } }
    if (ai.target !== best) { ai.target = best; ai.react = 0.35; ai.aimH = 1.25; }
    if (losClear(a.pos.x, a.pos.y + 1.6 * a.scale, a.pos.z, best.pos.x, best.pos.y + 1.3, best.pos.z)) ai.lastSeen = now;
    ai.seen.copy(best.pos); ai.mode = 'fight';
  },
  // every frame on the game that runs him: his SMG never runs dry
  keep(a) { const it = a.inv[1]; if (it && it.kind === 'weapon') { it.mag = WEAPONS[it.wid].mag; if (a.slot !== 1 && a.useT <= 0) switchSlot(a, 1); } a.reloadT = 0; a.ammo.light = 999; },
  died(t) {
    if (this.on) this.close();
    HUD.banner(TRADER_NAME + ' is down', 'His SMG and his stock are on the ground', 3.5);
    if (!Net.guest) scatterLoot([makeWeapon(pick(['ar', 'shotgun', 'smg']), 4), { kind: 'heal', hid: 'shield', count: 2 }, { kind: 'ammo', ammo: 'light', count: 90 }, { kind: 'mats', mat: 'metal', count: 100 }], t.pos);
  },
  // ---- trading
  near(a) { const t = this.actor(); return t && t.alive && a && a.alive && !this.hostileTo(a) && Math.hypot(t.pos.x - a.pos.x, t.pos.z - a.pos.z) < 3.4 && Math.abs(t.pos.y - a.pos.y) < 2.2 ? t : null; },
  held() { const it = player && player.inv[player.slot]; return it && it.kind === 'weapon' ? it : null; },
  can(tr) {
    const a = player; if (!a) return false;
    for (const [k, n] of tr.give) {
      if (k === 'held') { const h = this.held(); if (!h || h.locked) return false; if (tr.up && (h.rarity >= 4 || WEAPONS[h.wid].mythic || WEAPONS[h.wid].exotic)) return false; continue; }
      if (TRADE_AMMO[k] ? a.ammo[k] < n : a.mats[k] < n) return false;
    }
    return true;
  },
  open() {
    if (!this.near(player)) return; this.on = true; Build.active = false; if (Inv.on) Inv.close();
    this.render(); $('tradePanel').hidden = false;
    if (document.pointerLockElement) document.exitPointerLock(); $('clickHint').hidden = true; HUD.dirty = true;
    Sfx.init(); [660, 880].forEach((f, i) => Sfx.tone(f, 0.08, 'square', 0.04, 0, i * 0.08));
    const t = this.actor(); if (t) t._greet = Match.time;
  },
  close() {
    if (!this.on) return; this.on = false; $('tradePanel').hidden = true;
    if (Match.state === 'play' && !Match.paused && player && player.alive) Input.requestLock();
  },
  render() {
    const a = player, h = this.held(), chip = (txt, have, ok) => '<span class="tr-chip' + (ok ? '' : ' no') + '">' + txt + (have != null ? ' <small>(' + have + ')</small>' : '') + '</span>';
    $('trList').innerHTML = TRADES.map((tr, i) => {
      const give = tr.give.map(([k, n]) => k === 'held' ? chip(h ? 'Your ' + itemName(h) : 'The weapon you hold', null, !!h) : chip(n + ' ' + (TRADE_AMMO[k] || TRADE_MATS[k]), TRADE_AMMO[k] ? a.ammo[k] : a.mats[k], TRADE_AMMO[k] ? a.ammo[k] >= n : a.mats[k] >= n)).join(' + ');
      let what = tr.what;
      if (tr.up && h) what = RARITY[Math.min(4, h.rarity + 1)].name + ' ' + WEAPONS[h.wid].name;
      if (tr.sell && h) what = Math.round(AMMO[WEAPONS[h.wid].ammo].pick * 3) + ' ' + AMMO[WEAPONS[h.wid].ammo].name + ' + 60 metal';
      const rc = RARITY[tr.up && h ? Math.min(4, h.rarity + 1) : tr.r].css;
      return '<div class="tr-row"><div class="tr-give">' + give + '</div><i class="tr-arrow">→</i><b class="tr-get" style="--rc:' + rc + '">' + what + '</b><button type="button" data-trade="' + i + '"' + (this.can(tr) ? '' : ' disabled') + '>Trade</button></div>';
    }).join('');
    $('trHave').textContent = 'You have: ' + Object.keys(TRADE_AMMO).map(k => a.ammo[k] + ' ' + TRADE_AMMO[k].toLowerCase()).join(' · ') + ' · ' + MAT_ORDER.map(k => a.mats[k] + ' ' + k).join(' · ');
  },
  trade(i) {
    const tr = TRADES[i], a = player; if (!tr || !this.can(tr) || !this.near(a)) return;
    let items = tr.get ? tr.get() : [];
    const h = this.held(), hs = a.slot;
    for (const [k, n] of tr.give) { if (k === 'held') continue; if (TRADE_AMMO[k]) a.ammo[k] -= n; else a.mats[k] -= n; }
    if (tr.up) { h.rarity = Math.min(4, h.rarity + 1); h.mag = wstat(h).mag; }
    if (tr.sell) { const am = WEAPONS[h.wid].ammo; a.inv[hs] = null; switchSlot(a, 0); items = [{ kind: 'ammo', ammo: am, count: Math.round(AMMO[am].pick * 3) }, { kind: 'mats', mat: 'metal', count: 60 }]; }
    for (const it of items) { const left = giveItem(a, it); if (left) Pickups.spawn(left, a.pos.x + Math.sin(a.yaw) * 1.4, a.pos.y, a.pos.z + Math.cos(a.yaw) * 1.4, { drop: true }); }
    HUD.toast('Traded for ' + (tr.up ? itemName(h) : tr.sell ? 'ammo and metal' : tr.what), true); HUD.dirty = true; InvPanel.dirty = true; for (const s of HUD.slots) s._k = null;
    Sfx.chest(); [523, 784, 1047].forEach((f, k) => Sfx.tone(f, 0.1, 'triangle', 0.06, 0, k * 0.06));
    const t = this.actor(); if (t) t._nod = Match.time;
    this.render();
  },
  // ---- every frame: his body, his gun, his tag
  tick(dt) {
    const a = this.actor();
    if (a && !Net.guest && a.alive) this.keep(a);
    if (this.on && (!a || !this.near(player) || Match.state !== 'play' || Match.paused)) this.close();
    if (this.on) { this._rt = (this._rt || 0) - dt; if (this._rt <= 0) { this._rt = 0.3; this.render(); } }
    const show = a && Match.state === 'play' && (a.alive || Match.time < (a._dissolveAt || 0));
    if (!show) { if (this.rig) this.rig.root.visible = false; if (this.tag) this.tag.visible = false; return; }
    if (TraderModel.state === 'idle') TraderModel.load();
    if (TraderModel.state !== 'ready' && TraderModel.state !== 'failed') return;
    if (!this.rig) { this.rig = TraderModel.state === 'ready' ? TraderModel.make() : TraderModel.block(); scene.add(this.rig.root); this.tag = this.makeTag(); scene.add(this.tag); }
    const R = this.rig, far = camera.position.distanceTo(a.pos);
    Toon.rig(R);   // cel-shaded like every character (src/79z_toon.js); his gun is left out
    R.root.visible = far < 260; this.tag.visible = far < 70 && a.alive;
    R.root.position.copy(a.pos); R.root.rotation.y = a.yaw; R.root.scale.setScalar(a.scale * 1.04);
    // which move: chasing (running with his gun up, firing), or at home (idle, talking to whoever is close, a nod after a trade)
    const sp = Math.hypot(a.vel.x, a.vel.z), now = Match.time, hostile = Net.guest ? now - (a.lastShotT || -99) < 4 || sp > 6 : a.ai && a.ai.grudges.length > 0;
    let want = 'Idle_A';
    if (!a.alive) want = 'Death_A';
    else if (hostile) want = sp > 2.5 ? 'Rifle_Run' : now - (a.lastShotT || -99) < 0.25 ? 'Rifle_Fire' : 'Rifle_Idle';
    else if (sp > 0.8) want = 'Walk';
    else if (now - (a._nod || -99) < 1.2) want = 'Yes';
    else if (now - (a._greet || -99) < 1.6) want = 'Greeting';
    else if (player && player.alive && player.pos.distanceTo(a.pos) < 7) want = 'Idle_Talking';
    if (want !== R.cur) { const n = R.acts[want], o = R.acts[R.cur]; if (n) { n.reset(); n.play(); if (o) n.crossFadeFrom(o, 0.25, false); } R.cur = want; }
    if (R.mixer && far < 160) R.mixer.update(dt);
    if (R.simple) R.root.rotation.x = a.alive ? 0 : -1.4;   // the plain body just tips over
    // his gun: in his right hand when he is after someone, pointing where he aims
    if (hostile && a.alive) {
      if (!R.gun) { R.gun = gunModel(a.inv[1] || makeWeapon('smg', 3), 0x2c3038); R.gun.scale.setScalar(0.85); R.root.add(R.gun); }
      R.gun.visible = true; const hb = R.bones.hand_r; if (hb) { hb.getWorldPosition(_tbV); R.root.worldToLocal(_tbV); R.gun.position.copy(_tbV); R.gun.position.z += 0.08; } else R.gun.position.set(-0.3, 1.2, 0.28);
      R.gun.rotation.set(-a.pitch, 0, 0);
    } else if (R.gun) R.gun.visible = false;
    // his eyes and chest light turn red when he is after someone
    R.glow.color.setHex(hostile ? 0xff3030 : 0x5ff2ff); R.tip.material.color.setHex(Math.sin(now * 6) > 0 ? 0xff3b3b : 0x5a1010);
    this.tag.position.set(a.pos.x, a.pos.y + 2.45 * a.scale, a.pos.z);
    const mine = !Net.guest && this.hostileTo(player); if (this.tag.userData.mode !== mine) { this.tag.userData.mode = mine; this.tagText(mine); }
  },
  makeTag() {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthWrite: false, transparent: true, fog: false }));
    sp.scale.set(2.4, 0.6, 1); sp.renderOrder = 8; sp.userData.cv = cv; sp.userData.mode = null; return sp;
  },
  tagText(hostile) {
    const sp = this.tag, cv = sp.userData.cv, g = cv.getContext('2d'); g.clearRect(0, 0, 512, 128);
    g.font = '900 italic 58px "Barlow Condensed", Impact, sans-serif'; g.textAlign = 'center'; g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,.65)';
    g.strokeText(TRADER_NAME.toUpperCase(), 256, 62); g.fillStyle = hostile ? '#ff5a5a' : '#7ff6ff'; g.fillText(TRADER_NAME.toUpperCase(), 256, 62);
    g.font = '800 34px Barlow, sans-serif'; g.lineWidth = 7; const s = hostile ? 'HUNTING YOU' : 'TRADER · PRESS ' + (Input.pad && Input.pad.on ? 'X' : 'E');
    g.strokeText(s, 256, 108); g.fillStyle = hostile ? '#ffb0b0' : '#ffffff'; g.fillText(s, 256, 108);
    sp.material.map.needsUpdate = true;
  },
  init() {
    $('trClose').addEventListener('click', () => this.close());
    $('trList').addEventListener('click', e => { const b = e.target.closest('[data-trade]'); if (b && !b.disabled) this.trade(+b.dataset.trade); });
  },
};
const _tbV = new THREE.Vector3();
