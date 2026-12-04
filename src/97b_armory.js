// =====================================================================
//  Armory: a collection book in the lobby. Every weapon you pick up in a match (not the Tutorial) is
//  recorded: when you first found it, how many times you picked it up, which rarities you have and
//  your best. The rare finds you claim (Concert Ticket, Champion Umbrella, the chest skin) have
//  their own section. Records live in Profile.d.arm, so they follow a signed-in account.
//  Finding a Mythic or Exotic weapon for the first time shows a DISCOVERED! moment in the match.
// =====================================================================
const ARM_CATS = [
  ['Rifles', ['ar', 'ridgeback', 'hawkeye', 'viper', 'stormcaller', 'frostbite']],
  ['Shotguns', ['shotgun', 'rattler', 'twinfang', 'stormdrum', 'sledge', 'kicker']],
  ['SMGs', ['smg', 'stinger', 'whisper', 'hornet']],
  ['Long-range', ['sniper', 'hunter', 'quickscope', 'anvil']],
  ['Sidearms', ['pistol', 'handcannon', 'rapidfire', 'silencer']],
  ['Heavy & special', ['rocket', 'quadlauncher', 'shock', 'voidgauntlets']],
  ['Melee', ['katana']],
];
const ARM_LOOT = 'Floor loot, chests and supply drops', ARM_ALL = ARM_LOOT + ', Common to Legendary.', ARM_EXO = 'Found in Exotic Crates: three beside town plazas, plus any chest has a 1 in 50 chance to be one. Always Exotic.';
const ARM_INFO = {
  ar: { cat: 'Rifle', desc: 'The all-rounder: steady full-auto at any range.', how: ARM_LOOT + ', Common to Legendary.' },
  stormcaller: { cat: 'Rifle', desc: 'The Warden’s own rifle: a 40-round drum and hard-hitting full-auto.', how: 'Only dropped by The Warden at The Warden’s Vault. Always Mythic.', tag: 'boss drop' },
  voidgauntlets: { cat: 'Magic', desc: 'Vaerius’s black gauntlets, full of violet void magic. No ammo and no reload: each ability has its own cooldown.', how: 'Only dropped by Vaerius at Vaerius’s Sanctum. Always Mythic.', tag: 'boss drop',
    ab: ['Void magic', 'Fire: Death Skulls, three homing skulls a quarter second apart, each bursting for 25 on or next to an enemy, every 2 s. Aim: Death Ray, charges for 1.5 s, then a 60 m beam that blasts for 100 (25 s cooldown). Ability key (H): Shadow Shroud, half damage and see-through for 4 s, no attacking (20 s cooldown).'] },
  ridgeback: { cat: 'Rifle', desc: 'Slower full-auto that hits harder per bullet, with a 20-round mag.', how: ARM_ALL },
  hawkeye: { cat: 'Rifle', desc: 'A semi-auto marksman rifle that reaches far.', how: ARM_ALL, ab: ['Scope', 'Aim to look through the scope. Headshots deal ×2.'] },
  viper: { cat: 'Rifle', desc: 'A light, fast-firing carbine with a 35-round mag.', how: ARM_ALL },
  frostbite: { cat: 'Rifle', desc: 'Heavy rounds that chill whoever they hit.', how: ARM_EXO, ab: ['Frostbite', 'Every hit slows the target for 2.5 seconds.'] },
  shotgun: { cat: 'Shotgun', desc: 'Ten pellets of close-range punch.', how: ARM_LOOT + ', Common to Legendary.' },
  rattler: { cat: 'Shotgun', desc: 'Fires twice as fast as a pump, for a little less damage a shell.', how: ARM_ALL },
  twinfang: { cat: 'Shotgun', desc: 'Two barrels, two huge blasts in a row, then a quick reload.', how: ARM_ALL },
  stormdrum: { cat: 'Shotgun', desc: 'A full-auto shotgun with a 12-shell drum.', how: ARM_ALL },
  stinger: { cat: 'SMG', desc: 'The fastest trigger on the island, with a 40-round mag.', how: ARM_ALL },
  whisper: { cat: 'SMG', desc: 'A steady, suppressed SMG that stays on target.', how: ARM_ALL },
  hornet: { cat: 'SMG', desc: 'Hits harder and reaches further than other SMGs, but fires slower.', how: ARM_ALL },
  hunter: { cat: 'Long-range', desc: 'A bolt rifle that holds three rounds.', how: ARM_ALL, ab: ['Scope', 'Aim to look through the scope. Headshots deal ×2.2.'] },
  quickscope: { cat: 'Long-range', desc: 'A semi-auto sniper: eight quick shots before a reload.', how: ARM_ALL, ab: ['Scope', 'Aim to look through the scope. Headshots deal ×2.'] },
  anvil: { cat: 'Long-range', desc: 'The hardest-hitting rifle there is, and it smashes builds.', how: ARM_ALL, ab: ['Scope', 'Aim to look through the scope. Headshots deal ×2.5, and each shot does triple damage to builds.'] },
  handcannon: { cat: 'Sidearm', desc: 'A heavy pistol: big damage, seven shots.', how: ARM_ALL },
  rapidfire: { cat: 'Sidearm', desc: 'A full-auto pistol that empties 20 rounds fast.', how: ARM_ALL },
  silencer: { cat: 'Sidearm', desc: 'An accurate suppressed pistol with a quick reload.', how: ARM_ALL },
  quadlauncher: { cat: 'Heavy', desc: 'Four rockets before it reloads, each a little smaller.', how: ARM_ALL, ab: ['Blast', 'Explodes on impact, hurting everyone within 4.5 m and wrecking builds.'] },
  smg: { cat: 'SMG', desc: 'Sprays fast up close and shreds shields.', how: ARM_LOOT + ', Common to Legendary.' },
  sledge: { cat: 'Shotgun', desc: 'Maria’s pump: eight shells and a faster pump.', how: 'Only dropped by Maria at Maria’s Forge. Always Mythic. Watch out for her pulse.', tag: 'boss drop' },
  kicker: { cat: 'Shotgun', desc: 'A shotgun blast that knocks enemies off their feet.', how: ARM_EXO, ab: ['Knockback', 'Every blast shoves the target back and up into the air.'] },
  sniper: { cat: 'Long-range', desc: 'One bolt-action round, huge headshots and a real scope.', how: ARM_LOOT + ', Uncommon to Legendary.', ab: ['Scope', 'Aim to look through the scope. Headshots deal ×2.5.'] },
  pistol: { cat: 'Sidearm', desc: 'A quick semi-auto backup that reloads in a flash.', how: 'Floor loot and chests, Common to Legendary.' },
  rocket: { cat: 'Heavy', desc: 'Rockets that flatten builds and anyone near the blast.', how: ARM_LOOT + ', Rare to Legendary.', ab: ['Blast', 'Explodes on impact, hurting everyone within 5.5 m and wrecking builds.'] },
  shock: { cat: 'Special', desc: 'Fires a charged energy orb that launches players into the air.', how: ARM_LOOT + ', Epic to Legendary.', ab: ['Shockwave', 'The blast throws everyone caught in it up and away.'] },
  katana: { cat: 'Melee', desc: 'A blade that needs no ammo and never reloads.', how: 'Hidden in 5 random chests every match. Always Legendary.', ab: ['Cleave', 'Each swing slices every enemy within reach in front of you.'] },
};
// the rarities each weapon can actually drop at
function armRange(wid) { const w = WEAPONS[wid]; if (w.mythic) return [5]; if (w.exotic) return [6]; if (wid === 'katana') return [4]; const o = []; for (let r = w.minR || 0; r <= 4; r++) o.push(r); return o; }
// a shape per rarity, so rarity never depends on colour alone
const ARM_SYM = ['<circle cx="8" cy="8" r="5.5"/>', '<path d="M8 2.2L14.2 13.6H1.8Z"/>', '<path d="M8 1.4L14.6 8 8 14.6 1.4 8Z"/>', '<path d="M8 1.4L14.6 6.2 12.1 14.2H3.9L1.4 6.2Z"/>',
  '<path d="M8 1L10.1 5.6 15 6 11.3 9.3 12.4 14.3 8 11.7 3.6 14.3 4.7 9.3 1 6 5.9 5.6Z"/>', '<path d="M1.4 4.6L5 8 8 2.2 11 8 14.6 4.6 13 13.6H3Z"/>', '<path d="M8 1L14.2 4.5V11.5L8 15 1.8 11.5V4.5Z"/>'];
function armSym(r, lit = true) { const c = RARITY[r].css; return '<svg class="arm-sym" viewBox="0 0 16 16" aria-hidden="true" style="color:' + c + '" fill="' + (lit ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="' + (lit ? 0 : 1.4) + '">' + ARM_SYM[r] + '</svg>'; }
function armBadge(r) { return '<span class="arm-badge" style="--rc:' + RARITY[r].css + '">' + armSym(r) + RARITY[r].name + '</span>'; }
const ARM_LOCK = '<svg class="arm-lock" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="3" y="7" width="10" height="7.5" rx="1.5" fill="currentColor"/></svg>';
// the rare finds players already claim
const ARM_FINDS = [
  { id: 'ticket', name: 'Music Concert Ticket', r: 5, type: 'Season pass · Gold', col: '#ffd84a', seasonal: true,
    icon: '<path d="M3 6h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z M9 6v12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="0"/>',
    fx: ['Opens the whole Item Shop: equip any skin, glider, wrap or car', 'Lasts until the season ends', 'One can be found each season'],
    how: 'A 1 in 10,000 chance in any chest you open, once per season. Only during the season it was found in.' },
  { id: 'umbrella', name: 'Champion Umbrella', r: 5, type: 'Glider · Trophy', col: '#6cc8ff',
    icon: '<path d="M3 12a9 9 0 0 1 18 0z M12 12v6a2 2 0 0 1-4 0" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    fx: ['A glider only winners carry', 'Equip it from your Locker', 'Every Battle Royale win adds a claim'],
    how: 'Win a Battle Royale match: Solo, Duos, Trios or Squads.' },
  { id: 'chestskin', name: '', r: 5, type: 'Outfit · Chest find', col: '#ff4d6a',
    icon: '<path d="M8 3l4 2 4-2 5 4-3 3-2-1v11H8V9l-2 1-3-3z" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    fx: ['A rare outfit that is never sold', 'Equip it from your Locker'],
    how: 'A 1 in 1,000 chance in any chest you open. Once per player.' },
];
// camera kick per shot (src/60_combat.js), turned into a 0-100 stability score
const ARM_KICK = { pistol: 0.012, smg: 0.012, ar: 0.012, shotgun: 0.045, sniper: 0.05, rocket: 0.04, shock: 0.015 };

const Armory = {
  thumbs: new Map(), dlg: null, sel: null, yaw: 0.6, drag: null, idleT: 0, acc: 0,
  data() {
    const d = Profile.d; if (!d.arm || typeof d.arm !== 'object') d.arm = {};
    if (!d.arm.w || typeof d.arm.w !== 'object') d.arm.w = {}; if (!d.arm.a || typeof d.arm.a !== 'object') d.arm.a = {};
    const a = d.arm.a;   // claims from before the Armory existed, without a date
    if (!a.ticket && d.ticketSeason >= 0) a.ticket = { f: 0, n: 1 };
    if (!a.umbrella && d.umbrella) a.umbrella = { f: 0, n: 1 };
    if (!a.chestskin && d.owned && d.owned['outfit:' + CHEST_SKIN]) a.chestskin = { f: d.chestSkinAt || 0, n: 1 };
    return d.arm;
  },
  counts() {
    const A = this.data(); let w = 0, r = 0, rt = 0, f = 0;
    for (const wid in ARM_INFO) { const rec = A.w[wid], rg = armRange(wid); rt += rg.length; if (rec && rec.n) { w++; for (const k of rg) if (rec.r & (1 << k)) r++; } }
    for (const it of ARM_FINDS) if (A.a[it.id] && A.a[it.id].n) f++;
    return { w, wt: Object.keys(ARM_INFO).length, r, rt, f, ft: ARM_FINDS.length };
  },
  // ---- recording
  practice() { return typeof Match !== 'undefined' && (Match.mode === 'tutorial' || Match.mode === 'playground'); },
  recordWeapon(it) {
    if (!it || it.kind !== 'weapon' || !ARM_INFO[it.wid] || this.practice()) return;
    const A = this.data(), now = Date.now(); let rec = A.w[it.wid]; const isNew = !rec || !rec.n;
    if (!rec) rec = A.w[it.wid] = { f: now, n: 0, r: 0, b: -1 };
    if (!rec.f) rec.f = now;
    const bit = 1 << it.rarity, newR = !(rec.r & bit);
    rec.n++; rec.r |= bit; rec.b = Math.max(rec.b, it.rarity); rec.l = now; Profile.save();
    if (isNew && it.rarity >= 5 && Match.state === 'play') this.celebrate(it);
    else if (newR && typeof HUD !== 'undefined') HUD.toast((isNew ? 'New in your Armory: ' : 'Armory: ') + itemName(it));
  },
  recordFind(id) {
    if (this.practice()) return;
    const A = this.data(), now = Date.now(); const rec = A.a[id] || (A.a[id] = { f: now, n: 0 });
    if (!rec.f) rec.f = now; rec.n++; rec.l = now; Profile.save();
  },
  // two saves meet (src/89b_cloudsave.js): keep the best of both
  merge(x, y) {
    const out = { w: {}, a: {} }, ok = o => o && typeof o === 'object';
    for (const src of [x, y]) if (ok(src)) for (const g of ['w', 'a']) if (ok(src[g])) for (const k in src[g]) {
      const s = src[g][k]; if (!ok(s)) continue; const o = out[g][k];
      if (!o) { out[g][k] = Object.assign({}, s); continue; }
      o.f = o.f && s.f ? Math.min(o.f, s.f) : (o.f || s.f || 0); o.n = Math.max(o.n || 0, s.n || 0); o.l = Math.max(o.l || 0, s.l || 0);
      if (g === 'w') { o.r = (o.r || 0) | (s.r || 0); o.b = Math.max(o.b == null ? -1 : o.b, s.b == null ? -1 : s.b); }
    }
    return out;
  },
  // ---- the DISCOVERED! moment in a match
  celebrate(it) {
    const w = WEAPONS[it.wid], info = ARM_INFO[it.wid], rc = RARITY[it.rarity], el = $('armFound');
    $('afSym').innerHTML = armSym(it.rarity); $('afName').textContent = w.name; $('afRar').textContent = rc.name + ' ' + info.cat.toLowerCase();
    $('afAb').textContent = info.ab ? info.ab[0] + ': ' + info.ab[1] : info.desc;
    $('afHint').textContent = 'Open the Armory in the lobby to inspect it.';
    el.style.setProperty('--rc', rc.css); el.hidden = false; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
    clearTimeout(this.foundT); this.foundT = setTimeout(() => { el.hidden = true; }, 4200);
    Sfx.init(); [523, 659, 784, 988, 1175, 1568].forEach((f, i) => Sfx.tone(f, i === 5 ? 0.8 : 0.22, 'triangle', 0.13, 0, i * 0.1)); [262, 392, 523].forEach(f => Sfx.tone(f, 1.2, 'sine', 0.07, 0, 0.6));
    if (typeof player !== 'undefined' && player && typeof FX !== 'undefined') {
      const p = player.pos;
      for (let i = 0; i < 5; i++) setTimeout(() => { const a = i / 5 * TAU; FX.burst(p.x + Math.cos(a) * 1.2, p.y + 1 + i * 0.3, p.z + Math.sin(a) * 1.2, i % 2 ? 0xffffff : rc.hex, 24, 6, 1.1, 0.16, -2); }, i * 110);
    }
    if (typeof Input !== 'undefined') Input.rumble(500, 0.6, 0.9);
  },
  click() { Sfx.init(); Sfx.tone(1180, 0.05, 'sine', 0.05); },
  // ---- thumbnails: rendered once from the 3D gun models, like the hotbar icons (Icons in src/95_hud.js)
  thumb(wid, r, sil) {
    const k = wid + '|' + r + '|' + (sil ? 1 : 0); if (this.thumbs.has(k)) return this.thumbs.get(k);
    let url = ''; try { url = this.renderThumb(wid, r, sil); } catch (e) { console.warn('armory thumb', e); }
    this.thumbs.set(k, url); return url;
  },
  stage() {
    if (this.sc) return;
    const s = this.sc = new THREE.Scene(); s.add(new THREE.HemisphereLight(0xffffff, 0x445566, 0.95));
    const d = new THREE.DirectionalLight(0xffffff, 0.8); d.position.set(-1, 2, 3); s.add(d);
    const b = new THREE.DirectionalLight(0x9fc8ff, 0.5); b.position.set(2, 1, -3); s.add(b);
    this.ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20); this.pcam = new THREE.PerspectiveCamera(30, 1.6, 0.01, 30);
    this.silMat = new THREE.MeshBasicMaterial({ color: 0x24365e });
  },
  model(wid, r) { const g = gunModel({ kind: 'weapon', wid, rarity: r }, 0x3a3a42); g.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()); g.children[0].position.sub(c); return g; },
  draw(rt, W, H) {   // render this.sc into rt, read it back top-down
    const prevT = renderer.getRenderTarget(), prevC = renderer.getClearColor(new THREE.Color()), prevA = renderer.getClearAlpha();
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(this.sc, this.cam);
    const px = new Uint8Array(W * H * 4); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
    renderer.setRenderTarget(prevT); renderer.setClearColor(prevC, prevA);
    const out = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) out.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    return new ImageData(out, W, H);
  },
  renderThumb(wid, r, sil) {
    this.stage(); const S = 384, SH = 192;
    if (!this.trt) this.trt = new THREE.WebGLRenderTarget(S, SH);
    const g = this.model(wid, r); g.rotation.set(0.12, Math.PI / 2, 0); this.sc.add(g); g.updateMatrixWorld(true);
    const sz = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()), h = Math.max(sz.x / 2, sz.y) * 0.56, cam = this.cam = this.ocam;
    cam.left = -h * 2; cam.right = h * 2; cam.top = h; cam.bottom = -h; cam.position.set(0, 0, 5); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
    this.sc.overrideMaterial = sil ? this.silMat : null;
    const img = this.draw(this.trt, S, SH); this.sc.overrideMaterial = null; this.sc.remove(g);
    const big = document.createElement('canvas'); big.width = S; big.height = SH; big.getContext('2d').putImageData(img, 0, 0);
    const out = document.createElement('canvas'); out.width = 192; out.height = 96; const ox = out.getContext('2d'); ox.imageSmoothingQuality = 'high'; ox.drawImage(big, 0, 0, 192, 96);
    return out.toDataURL('image/png');
  },
  // a few pictures per idle moment after the lobby opens, so the tab is ready instantly
  prewarm() {
    const A = this.data(), todo = [];
    for (const wid in ARM_INFO) { const rec = A.w[wid]; todo.push(rec && rec.n ? [wid, rec.b, false] : [wid, armRange(wid)[0], true]); }
    const next = () => { if (Match.state === 'play') return; const t = todo.shift(); if (!t) return; this.thumb(t[0], t[1], t[2]); setTimeout(next, 40); };
    setTimeout(next, 1500);
  },
  // ---- the tab
  render() {
    const A = this.data(), C = this.counts(), root = $('tab-armory');
    const chip = (n, t, label) => `<span class="arm-chip${n >= t ? ' full' : ''}"><b class="num">${n} / ${t}</b>${label}</span>`;
    let h = `<div class="arm-head"><h2>Armory</h2><div class="arm-chips">${chip(C.w, C.wt, 'weapons')}${chip(C.r, C.rt, 'rarities')}${chip(C.f, C.ft, 'special finds')}</div></div>
      <p class="hint">Find an item in a match to discover it. The pips show which rarities you have. Click a card to inspect any rarity you've found.</p>`;
    for (const [title, ids] of ARM_CATS) {
      const got = ids.filter(id => A.w[id] && A.w[id].n).length;
      h += `<h3 class="arm-sec">${title}<i>${got} / ${ids.length}</i></h3><div class="arm-grid">` + ids.map(id => this.card(id, A.w[id])).join('') + '</div>';
    }
    h += `<h3 class="arm-sec">Special finds<i>${C.f} / ${C.ft}</i></h3><div class="arm-grid finds">` + ARM_FINDS.map(f => this.findCard(f, A.a[f.id])).join('') + '</div>';
    const foc = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.arm : null;
    root.innerHTML = h;
    if (foc) { const el = root.querySelector('[data-arm="' + foc + '"]'); if (el) el.focus({ preventScroll: true }); }
  },
  pips(wid, rec, big) { return '<span class="arm-pips' + (big ? ' big' : '') + '">' + armRange(wid).map(r => armSym(r, !!(rec && rec.r & (1 << r)))).join('') + '</span>'; },
  card(wid, rec) {
    const w = WEAPONS[wid], info = ARM_INFO[wid], rg = armRange(wid), got = rec && rec.n, top = rg[0] >= 5;
    const tags = (info.tag ? `<span class="arm-tag">${info.tag}</span>` : '') + (info.seasonal ? '<span class="arm-tag sea">seasonal</span>' : '');
    if (!got) return `<button class="arm-card unk" data-arm="w:${wid}" aria-label="${esc(w.name)}, not discovered">${tags}<span class="arm-art"><img src="${this.thumb(wid, rg[0], true)}" alt=""></span>
      <span class="arm-body"><b>${esc(w.name)}</b><span class="arm-cat">${info.cat}</span>${this.pips(wid, null)}<span class="arm-foot">Not discovered · ${esc(info.how)}</span></span></button>`;
    const n = rg.filter(r => rec.r & (1 << r)).length, b = rec.b;
    return `<button class="arm-card got${top ? ' top' : ''}" data-arm="w:${wid}" style="--rc:${RARITY[b].css}">${tags}<span class="arm-art"><img src="${this.thumb(wid, b, false)}" alt=""></span>
      <span class="arm-body"><b>${esc(w.name)}</b><span class="arm-cat">${info.cat} · ${armSym(b)}${RARITY[b].name}</span>${this.pips(wid, rec)}
      <span class="arm-foot">${n} / ${rg.length} rarities · best: ${RARITY[b].name} · picked up ${rec.n}×</span></span></button>`;
  },
  findName(f) { return f.id === 'chestskin' ? cosById('outfit', CHEST_SKIN).name : f.name; },
  date(t) { return t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'before the Armory'; },
  findCard(f, rec) {
    const got = rec && rec.n, nm = this.findName(f);
    return `<button class="arm-card find ${got ? 'got' : 'unk'}" data-arm="a:${f.id}" style="--rc:${RARITY[f.r].css}">${f.seasonal ? '<span class="arm-tag sea">seasonal</span>' : ''}
      <span class="arm-art"><svg viewBox="0 0 24 24" aria-hidden="true" style="color:${got ? f.col : '#4a5f88'}">${f.icon}</svg></span>
      <span class="arm-body"><b>${esc(nm)}</b>${armBadge(f.r)}<span class="arm-type" style="color:${f.col}">${f.type}</span>
      <span class="arm-foot">${got ? esc(f.fx[0]) + '<br>First claimed ' + this.date(rec.f) + ' · claimed ' + rec.n + '×' : 'Effects hidden until you claim it · ' + esc(f.how)}</span></span></button>`;
  },
  // ---- the dialog: inspect a weapon, an undiscovered weapon, or a special find
  open(key, from) {
    this.click(); this.from = from || null; const [k, id] = key.split(':'), A = this.data(), box = $('armBox');
    this.sel = null;
    if (k === 'a') {
      const f = ARM_FINDS.find(x => x.id === id), rec = A.a[id], nm = this.findName(f);
      box.className = 'arm-dlg small';
      box.innerHTML = `<div class="arm-dh"><div><h2>${esc(nm)}</h2><p>${armBadge(f.r)} <span style="color:${f.col}">${f.type}</span>${f.seasonal ? ' <span class="arm-tag sea">seasonal</span>' : ''}</p></div><button class="buy equip" data-armx>Close</button></div>`
        + (rec && rec.n ? `<h3>Effects</h3><ul class="arm-fx">${f.fx.map(x => '<li>' + esc(x) + '</li>').join('')}</ul><h3>Claim history</h3>
          <table class="arm-stats"><tr><th>First claimed</th><td>${this.date(rec.f)}</td></tr><tr><th>Times claimed</th><td>${rec.n}</td></tr>${rec.l && rec.l !== rec.f ? '<tr><th>Last claimed</th><td>' + this.date(rec.l) + '</td></tr>' : ''}</table>`
          : `<p class="arm-lockline">${ARM_LOCK} Not claimed yet. Its effects show here once it's yours.</p><h3>How to get it</h3><p>${esc(f.how)}</p>`);
    } else {
      const w = WEAPONS[id], info = ARM_INFO[id], rec = A.w[id], rg = armRange(id);
      if (!rec || !rec.n) {
        box.className = 'arm-dlg small';
        box.innerHTML = `<div class="arm-dh"><div><h2>${esc(w.name)}</h2><p>${info.cat} · Not discovered</p></div><button class="buy equip" data-armx>Close</button></div>
          <h3>Rarities</h3><p class="arm-range">${rg.map(r => '<span>' + armSym(r, false) + RARITY[r].name + '</span>').join('')}</p>${this.pips(id, null, true)}
          <h3>How to find it</h3><p>${esc(info.how)}</p>`;
      } else {
        this.sel = { wid: id, r: rec.b }; box.className = 'arm-dlg wide';
        box.innerHTML = `<div class="arm-dh"><div class="arm-rsel" role="radiogroup" aria-label="Rarity">${rg.map(r => { const ok = rec.r & (1 << r);
            return `<button type="button" role="radio" data-armr="${r}" style="--rc:${RARITY[r].css}" ${ok ? '' : 'disabled'} aria-label="${RARITY[r].name}${ok ? '' : ', not found yet'}">${ok ? armSym(r) : ARM_LOCK}<span>${RARITY[r].name}</span></button>`; }).join('')}
            <span class="arm-cnt">${rg.filter(r => rec.r & (1 << r)).length} / ${rg.length} discovered</span></div><button class="buy equip" data-armx>Close</button></div>
          <div class="arm-insp"><div class="arm-left"><div class="arm-view"><canvas id="armCv"></canvas><span class="hint">Drag to turn</span></div><div id="armInfo"></div></div><div class="arm-right"><table class="arm-stats" id="armStats"></table></div></div>`;
        this.fill();
        this.hookCanvas();
      }
    }
    const dlg = $('armDlg'); dlg.hidden = false;
    const x = box.querySelector('[data-armx]'); if (x) x.focus({ preventScroll: true });
  },
  close() {
    const dlg = $('armDlg'); if (dlg.hidden) return; dlg.hidden = true; this.sel = null; this.click();
    if (this.from && document.body.contains(this.from)) this.from.focus({ preventScroll: true });
  },
  setR(r) { if (!this.sel || this.sel.r === r) return; this.sel.r = r; this.click(); this.fill(); },
  fill() {
    const { wid, r } = this.sel, w = WEAPONS[wid], info = ARM_INFO[wid], s = wstat({ wid, rarity: r });
    for (const b of $('armBox').querySelectorAll('[data-armr]')) { const on = +b.dataset.armr === r; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }
    $('armBox').style.setProperty('--rc', RARITY[r].css);
    $('armInfo').innerHTML = `<h2>${esc(w.name)}</h2><p>${armBadge(r)} <span class="arm-cat">${info.cat}</span>${info.tag ? ' <span class="arm-tag">' + info.tag + '</span>' : ''}</p><p class="arm-desc">${esc(info.desc)}</p>`;
    const pel = s.pellets || 1, shot = s.dmg * pel, melee = !!(s.melee || s.voidg), f1 = x => (Math.round(x * 10) / 10).toLocaleString();
    const sus = melee ? shot * s.rate : shot * s.mag / (s.mag / s.rate + s.reload);
    const acc = sp => Math.round(100 * clamp(1 - sp / 0.09, 0, 1)), kick = ARM_KICK[w.type];
    const mult = r < 5 ? '×' + RARITY[r].dmg.toFixed(2) + ' damage · ×' + RARITY[r].rel.toFixed(2) + ' reload time' : 'Fixed: a named ' + RARITY[r].name + ' weapon';
    const rows = [
      [s.voidg ? 'Damage per skull' : pel > 1 ? 'Damage per pellet' : melee ? 'Damage per swing' : 'Damage per hit', f1(s.dmg)],
      pel > 1 ? [s.voidg ? 'Skulls per volley' : 'Pellets', pel] : null,
      pel > 1 ? [s.voidg ? 'Damage per volley' : 'Damage per shot', f1(shot)] : null,
      ['Headshot damage', melee || s.head === 1 ? f1(shot) + ' (no bonus)' : f1(shot * s.head) + ' (×' + s.head + ')'],
      s.voidg ? ['Volley rate', 'one every ' + f1(1 / s.rate) + ' s'] : [melee ? 'Swing rate' : 'Fire rate', f1(s.rate) + (melee ? ' swings' : ' shots') + ' / s'],
      ['Damage per second', f1(shot * s.rate)],
      ['DPS with reloads', melee ? f1(sus) + ' (never reloads)' : f1(sus)],
      ['Magazine', melee ? '—' : s.mag],
      ['Reload time', melee ? '—' : f1(s.reload) + ' s'],
      ['Range', s.range + ' m'],
      ['Accuracy', melee ? '—' : acc(s.spread) + ' hip · ' + acc(s.ads) + ' aimed'],
      ['Stability', kick ? Math.round(clamp(100 - kick * 1400, 0, 100)) + ' / 100' : '—'],
      ['Rarity bonus', mult],
      ['Special effect', info.ab ? '<b>' + info.ab[0] + '</b>: ' + esc(info.ab[1]) : 'None'],
    ].filter(Boolean);
    $('armStats').innerHTML = rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('');
    this.setModel(wid, r);
  },
  // ---- the live, turnable preview: drawn by the main renderer into a target, copied into the dialog's canvas
  setModel(wid, r) {
    this.stage(); if (this.pm) this.sc.remove(this.pm);
    const g = this.pm = this.model(wid, r); this.sc.add(g);
    this.prad = new THREE.Box3().setFromObject(g).getBoundingSphere(new THREE.Sphere()).radius;
  },
  hookCanvas() {
    const cv = $('armCv'); if (!cv) return;
    cv.addEventListener('pointerdown', e => { this.drag = { x: e.clientX }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!this.drag) return; this.yaw += (e.clientX - this.drag.x) * 0.012; this.drag.x = e.clientX; this.idleT = 2; });
    const up = () => { this.drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  },
  tick(dt) {
    if (!this.sel || !this.pm || $('armDlg').hidden) return;
    const pd = Input.pad; if (pd.on && Math.abs(pd.lx) > 0.15) { this.yaw += pd.lx * dt * 3; this.idleT = 2; }
    this.idleT -= dt; if (!this.drag && this.idleT <= 0) this.yaw += dt * 0.6;
    this.acc += dt; if (this.acc < 1 / 30) return; this.acc = 0;
    const cv = $('armCv'); if (!cv) return;
    const q = Math.min(1.5, devicePixelRatio || 1), W = Math.max(16, Math.min(720, Math.round(cv.clientWidth * q))), H = Math.max(16, Math.min(450, Math.round(cv.clientHeight * q)));
    if (!this.prt || this.prt.width !== W || this.prt.height !== H) { if (this.prt) this.prt.dispose(); this.prt = new THREE.WebGLRenderTarget(W, H); }
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    this.pm.rotation.set(0.18, this.yaw, 0);
    const cam = this.cam = this.pcam, R = this.prad || 0.5; cam.aspect = W / H; cam.fov = 30; cam.updateProjectionMatrix();
    const dist = R / Math.sin(cam.fov * Math.PI / 360) * (cam.aspect < 1.3 ? 1.3 / cam.aspect : 1) * 0.92;
    cam.position.set(0, R * 0.25, dist); cam.lookAt(0, 0, 0);
    cv.getContext('2d').putImageData(this.draw(this.prt, W, H), 0, 0);
  },
  // ---- input: mouse clicks, keyboard arrows / Enter / Escape (controller: src/90_input.js padMenu)
  bind() {
    $('tab-armory').addEventListener('click', e => { const b = e.target.closest('[data-arm]'); if (b) this.open(b.dataset.arm, b); });
    $('armDlg').addEventListener('click', e => {
      if (e.target === $('armDlg') || e.target.closest('[data-armx]')) { this.close(); return; }
      const r = e.target.closest('[data-armr]'); if (r && !r.disabled) this.setR(+r.dataset.armr);
    });
    addEventListener('keydown', e => {
      if (Match.state !== 'lobby') return;
      if (!$('armDlg').hidden) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.close(); return; }
        if (this.sel && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(document.activeElement && document.activeElement.tagName === 'INPUT')) {
          const ok = armRange(this.sel.wid).filter(r => this.data().w[this.sel.wid].r & (1 << r)), i = ok.indexOf(this.sel.r), n = ok[i + (e.key === 'ArrowRight' ? 1 : -1)];
          if (n != null) this.setR(n); e.preventDefault();
        }
        if (e.key === 'Tab') {   // keep focus inside the dialog
          const f = [...$('armBox').querySelectorAll('button:not([disabled])')]; if (f.length) { const i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus(); }
        }
        return;
      }
      if (Lobby.tab !== 'armory' || !/^Arrow/.test(e.key)) return;
      const cards = [...$('tab-armory').querySelectorAll('[data-arm]')]; if (!cards.length) return;
      const cur = document.activeElement; e.preventDefault();
      if (!cards.includes(cur)) { cards[0].focus(); return; }
      const dx = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, dy = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = null, bs = 1e9;
      for (const el of cards) { if (el === cur) continue; const q = el.getBoundingClientRect(), ex = q.left + q.width / 2 - cx, ey = q.top + q.height / 2 - cy, along = ex * dx + ey * dy, across = Math.abs(ex * dy) + Math.abs(ey * dx); if (along < 6) continue; const sc = along + across * 2.4; if (sc < bs) { bs = sc; best = el; } }
      if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }
    });
  },
  init() { this.data(); this.bind(); this.prewarm(); },
};
