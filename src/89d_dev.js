// =====================================================================
//  Dev tools: a Dev section in the pause menu for the developer accounts below. Only checked against the
//  player name of a signed-in account (from Supabase), never a guest's typed name. They work in offline
//  matches only, so they never change an online match for other people.
//  - God mode: nothing hurts you. Fly: hold jump to rise and crouch to sink. Storm off. Never run out (ammo,
//    materials and the magazine stay full).
//  - Give any weapon at any rarity, full heals, teleport to where you look or to a boss, make Maria pulse now,
//    clear the bots around you.
// =====================================================================
const DEV_NAMES = ['darthmayo'];
const Dev = {
  god: false, fly: false, noStorm: false, refill: false,
  // a developer account is signed in
  allowed() { const n = Social.me && Social.me.username; return !!n && DEV_NAMES.includes(String(n).toLowerCase().replace(/[\s_]/g, '')); },
  // the tools are on right now (a developer, in an offline match)
  on() { return this.allowed() && !Net.inMatch && Match.state === 'play'; },
  init() {
    const sel = $('devWpn'); if (!sel) return;
    sel.innerHTML = Object.keys(WEAPONS).filter(id => !WEAPONS[id].personal).map(id => '<option value="' + id + '">' + esc(WEAPONS[id].name) + '</option>').join('');
    $('devRar').innerHTML = RARITY.map((r, i) => '<option value="' + i + '">' + r.name + '</option>').join('');
    $('devRar').value = '4';
    for (const k of ['god', 'fly', 'noStorm', 'refill']) $('dev_' + k).addEventListener('click', () => { this[k] = !this[k]; if (k === 'fly' && !this.fly && player) player.devFly = false; this.say(this.labels[k] + (this[k] ? ' on' : ' off')); this.sync(); });
    const act = (id, f) => $(id).addEventListener('click', () => { if (!this.on()) return this.say('Dev tools work in offline matches.'); f(); HUD.dirty = true; });
    act('devGive', () => {
      const id = $('devWpn').value, w = WEAPONS[id]; if (!w) return;
      const r = w.exotic ? 6 : w.mythic ? 5 : Math.max(w.minR || 0, Math.min(4, +$('devRar').value || 0));
      const it = makeWeapon(id, r), left = giveItem(player, it);
      player.ammo[w.ammo] = Math.max(player.ammo[w.ammo] || 0, 300);
      if (left) Pickups.spawn(left, player.pos.x, player.pos.y, player.pos.z);
      Guard.run('armory', () => Armory.recordWeapon(it));
      this.say((left ? 'Dropped at your feet (your slots are full): ' : 'Given: ') + RARITY[r].name + ' ' + w.name);
    });
    act('devHeal', () => { player.hp = 100; player.shield = 100; if (player.overMax) player.over = player.overMax; player.pulseLock = 0; player.pulseShield = 0; giveItem(player, { kind: 'heal', hid: 'medkit', count: 3 }); giveItem(player, { kind: 'heal', hid: 'shield', count: 3 }); this.say('Health and shield full, heals added'); });
    act('devMats', () => { for (const m of MAT_ORDER) player.mats[m] = 999; for (const k in player.ammo) player.ammo[k] = 999; this.say('999 of every material and ammo'); });
    act('devLook', () => {
      const d = new THREE.Vector3(); camera.getWorldDirection(d);
      const h = raycast(camera.position.x, camera.position.y, camera.position.z, d.x, d.y, d.z, 900, player, false);
      const x = h.type ? h.x - d.x * 1.5 : camera.position.x + d.x * 300, z = h.type ? h.z - d.z * 1.5 : camera.position.z + d.z * 300;
      this.tp(x, z); this.say('Teleported to where you were looking');
    });
    act('devBoss', () => {
      const bs = actors.filter(a => a.boss && a.alive); if (!bs.length) return this.say('No boss is left this match');
      this._bi = ((this._bi || 0) + 1) % bs.length; const b = bs[this._bi];
      this.tp(b.pos.x, b.pos.z + 14); this.say('Teleported to ' + b.name);
    });
    act('devPulse', () => { const m = actors.find(a => BossPulse.isMaria(a) && a.alive); if (!m) return this.say('Maria is not in this match'); m.pulseCD = 0.01; this.say('Maria pulses when someone is near her'); });
    act('devClear', () => {
      let n = 0; for (const a of actors) if (a !== player && a.alive && a.ai && !a.boss && a.pos.distanceTo(player.pos) < 120 && (a.team !== player.team)) { a.invuln = 0; damageActor(a, 9999, player, { raw: true }); n++; }
      this.say(n ? 'Cleared ' + n + ' bot' + (n > 1 ? 's' : '') + ' near you' : 'No bots within 120 m');
    });
    this.sync();
  },
  labels: { god: 'God mode', fly: 'Fly', noStorm: 'Storm off', refill: 'Never run out' },
  tp(x, z) {
    player.state = 'ground'; player.vehicle = null;
    player.pos.set(x, Math.max(groundH(x, z), W.waterY) + 2, z); player.vel.set(0, 0, 0); player.noFallT = Match.time + 4;
  },
  say(t) { const m = $('devMsg'); if (m) m.textContent = t; },
  // the pause menu shows the Dev section to a developer
  sync() {
    const box = $('devBox'); if (!box) return;
    box.hidden = !this.allowed();
    if (box.hidden) return;
    $('devNote').hidden = !Net.inMatch;
    for (const k of ['god', 'fly', 'noStorm', 'refill']) { const b = $('dev_' + k); b.classList.toggle('on', this[k]); b.textContent = this.labels[k] + ': ' + (this[k] ? 'ON' : 'off'); }
  },
  // every frame of a match
  tick() {
    if (!player) return;
    if (!this.on()) { player.devFly = false; return; }
    if (this.god && player.alive) { player.invuln = Math.max(player.invuln, 0.5); if (player.crawl) player.hp = Math.max(player.hp, 1); }
    player.devFly = this.fly && player.alive && player.state === 'ground' && !player.vehicle;
    if (player.devFly) player.noFallT = Match.time + 3;
    if (this.refill && player.alive) {
      for (const m of MAT_ORDER) if (player.mats[m] < 999) player.mats[m] = 999;
      for (const k in player.ammo) if (player.ammo[k] < 999) player.ammo[k] = 999;
      const w = player.inv[player.slot]; if (w && w.kind === 'weapon' && WEAPONS[w.wid] && w.mag < WEAPONS[w.wid].mag) w.mag = WEAPONS[w.wid].mag;
    }
  },
  reset() { this.god = this.fly = this.noStorm = this.refill = false; this.sync(); },
};
