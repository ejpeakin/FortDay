// =====================================================================
//  The inventory panel: opens with the inventory key (Tab), the BAG button on touch screens, or the controller's
//  View button, and covers the left three quarters of the screen. It lists every item you carry with what it does
//  and its stats, your ammo and your building materials. Each item has a Drop button; the drop key (Y) drops
//  whatever you are holding. The hotbar stays on the right, so you can still drag items between slots.
// =====================================================================
// drop the item in slot i (1-5) on the ground in front of you
function dropItem(a, i) {
  if (!a || !a.alive || i < 1 || i > 5 || !a.inv[i] || a.state === 'bus' || a.vehicle || Match.mode === 'tutorial') return false;
  const it = a.inv[i];
  if (it.locked) { if (a === player) HUD.toast(itemName(it) + ' never leaves you'); return false; }   // Redline's M4 (src/41b_redlinem4.js)
  if (a.useT > 0 && a.useSlot === i) a.useT = 0;
  a.inv[i] = null;
  if (a.slot === i) { let n = 0; for (let k = 1; k <= 5; k++) if (a.inv[k] && a.inv[k].kind === 'weapon') { n = k; break; } a.slot = -1; switchSlot(a, n); }
  Pickups.spawn(it, a.pos.x + Math.sin(a.yaw) * 1.4, a.pos.y, a.pos.z + Math.cos(a.yaw) * 1.4, { drop: true });
  if (a === player) { Sfx.tone(420, 0.08, 'triangle', 0.1, -160); HUD.dirty = true; for (const s of HUD.slots) s._k = null; InvPanel.dirty = true; }
  return true;
}

// drop ammo or building materials (from the Inventory panel): one box of ammo or 30 materials a press, a little further
// out than items so you don't walk straight back over it (stock you dropped also waits a moment before it can be picked up)
function dropStock(a, kind, k) {
  if (!a || !a.alive || a.state === 'bus' || a.vehicle || Match.mode === 'tutorial') return false;
  const pool = kind === 'ammo' ? a.ammo : a.mats, have = (pool && pool[k]) || 0;
  if (have <= 0 || (kind === 'ammo' ? !AMMO[k] : !MATS[k])) return false;
  const n = Math.min(have, kind === 'ammo' ? AMMO[k].pick : 30);
  pool[k] -= n;
  const it = kind === 'ammo' ? { kind: 'ammo', ammo: k, count: n } : { kind: 'mats', mat: k, count: n };
  Pickups.spawn(it, a.pos.x + Math.sin(a.yaw) * 2.3, a.pos.y, a.pos.z + Math.cos(a.yaw) * 2.3, { drop: true });
  if (a === player) { Sfx.tone(420, 0.08, 'triangle', 0.1, -160); HUD.dirty = true; InvPanel.dirty = true; }
  return true;
}

const InvPanel = {
  on: false, dirty: false, t: 0, key: '',
  show() { this.on = true; this.key = ''; this.render(); $('invPanel').hidden = false; },
  hide() { this.on = false; $('invPanel').hidden = true; },
  // re-draw when anything it shows changes (ammo spent, materials farmed, items moved)
  tick(dt) {
    if (!this.on || !player) return;
    this.t -= dt; if (this.t > 0 && !this.dirty) return; this.t = 0.25; this.dirty = false;
    const a = player, k = JSON.stringify([a.inv.map(it => it ? [it.wid || it.hid || it.kind, it.rarity, it.mag, it.count] : 0), a.ammo, a.mats, a.slot]);
    if (k !== this.key) this.render();
  },
  stats(it) {
    const s = wstat(it), pel = s.pellets || 1, shot = s.dmg * pel, melee = !!(s.melee || s.voidg), f1 = x => (Math.round(x * 10) / 10).toLocaleString();
    const acc = sp => Math.round(100 * clamp(1 - sp / 0.09, 0, 1));
    const rows = [
      ['Damage', pel > 1 ? f1(s.dmg) + ' × ' + pel : f1(shot)],
      ['Headshot', melee || s.head === 1 ? '—' : f1(shot * s.head)],
      [s.voidg ? 'Volleys' : melee ? 'Swings' : 'Fire rate', f1(s.rate) + '/s'],
      ['DPS', f1(shot * s.rate)],
    ];
    if (s.inf) rows.push(['Magazine', 'never runs out']);
    else if (!melee) rows.push(['Magazine', (it.mag ?? s.mag) + ' / ' + s.mag], ['Reload', f1(s.reload) + ' s']);
    rows.push(['Range', Math.round(s.range) + ' m']);
    if (s.inf) rows.push(['Accuracy', acc(s.spread) + ' / ' + acc(s.ads)], ['Ammo', 'unlimited', 1]);
    else if (!melee) rows.push(['Accuracy', acc(s.spread) + ' / ' + acc(s.ads)], ['Ammo', AMMO[s.ammo] ? AMMO[s.ammo].name + ': ' + (player.ammo[s.ammo] || 0) + ' left' : '—', 1]);
    else rows.push(['Ammo', 'none needed', 1]);
    return rows;
  },
  card(it, i) {
    const a = player, held = a.slot === i, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const icon = it ? '<i class="ip-ic" style="background-image:url(' + Icons.get(it) + ')"></i>' : '<i class="ip-ic"></i>';
    const key = '<span class="ip-key">' + (i + 1) + '</span>' + (held ? '<span class="ip-held">HOLDING</span>' : '');
    if (i === 0) return '<div class="ip-card">' + key + icon + '<div class="ip-body"><h3>Harvesting Tool</h3><p class="ip-desc">Swing it at trees, rocks and walls for building materials. You always keep it.</p></div></div>';
    if (!it) return '<div class="ip-card ip-empty">' + key + '<div class="ip-body"><h3>Empty slot</h3><p class="ip-desc">Pick up a weapon or a heal to fill it.</p></div></div>';
    const drop = '<button class="ip-drop" type="button" data-drop="' + i + '">Drop</button>';
    if (it.kind === 'heal') {
      const H = HEALS[it.hid], r = RARITY[H.rarity || 0], does = [H.hp ? '+' + H.hp + ' health (up to ' + H.hpMax + ')' : '', H.sh ? '+' + H.sh + ' shield (up to ' + H.shMax + ')' : ''].filter(Boolean).join(', ');
      return '<div class="ip-card" style="--rc:' + r.css + '">' + key + icon + '<div class="ip-body"><h3>' + esc(H.name) + ' <small>×' + it.count + '</small></h3><span class="ip-rar">' + r.name + ' heal</span>'
        + '<p class="ip-desc">' + does + '. Takes ' + H.time + ' s to use. Holds up to ' + H.stack + '.</p>' + drop + '</div></div>';
    }
    if (it.kind !== 'weapon') return '';
    const w = WEAPONS[it.wid], r = RARITY[it.rarity], info = (typeof ARM_INFO !== 'undefined' && ARM_INFO[it.wid]) || {};
    const rows = this.stats(it).map(([k, v, wide]) => '<div' + (wide ? ' class="ip-w"' : '') + '><span>' + k + '</span><b>' + esc(v) + '</b></div>').join('')
      + '<p class="ip-key2">DPS: damage per second · Accuracy: hip / aimed, out of 100</p>';
    const ab = info.ab ? '<p class="ip-ab"><b>' + esc(info.ab[0]) + ':</b> ' + esc(info.ab[1]) + '</p>' : it.locked ? '<p class="ip-ab"><b>Always yours:</b> you start every match with it, it never runs out of ammo, and it can never be dropped, swapped, traded or lost.</p>' : '';
    return '<div class="ip-card" style="--rc:' + r.css + '">' + key + icon + '<div class="ip-body"><h3>' + esc(w.name) + '</h3><span class="ip-rar">' + r.name + (info.cat ? ' ' + esc(info.cat) : '') + '</span>'
      + (info.desc ? '<p class="ip-desc">' + esc(info.desc) + '</p>' : '') + '<div class="ip-stats">' + rows + '</div>' + ab + (it.locked ? '' : drop) + '</div></div>';
  },
  render() {
    const a = player; if (!a) return;
    this.key = JSON.stringify([a.inv.map(it => it ? [it.wid || it.hid || it.kind, it.rarity, it.mag, it.count] : 0), a.ammo, a.mats, a.slot]);
    const hex = h => '#' + h.toString(16).padStart(6, '0');
    let h = '<div class="ip-head"><h2>Inventory</h2><span>' + Keys.of('inventory') + ' or Esc to close · ' + Keys.of('drop') + ' (or d-pad down) drops what you hold · drag items between slots in the bar at the bottom right</span><button class="ip-x" type="button" data-ipclose="1" aria-label="Close">×</button></div>';
    h += '<div class="ip-cols"><section class="ip-items"><h4>Weapons and items</h4>';
    for (let i = 0; i <= 5; i++) h += this.card(a.inv[i], i);
    h += '</section><section class="ip-side"><h4>Ammo</h4>';
    for (const [k, A] of Object.entries(AMMO)) h += '<div class="ip-row"><i style="background:' + hex(A.color) + '"></i><span>' + A.name + '</span><b>' + (a.ammo[k] || 0) + '</b>' + (a.ammo[k] > 0 ? '<button class="ip-drop ip-drop-s" type="button" data-dropk="ammo:' + k + '" title="Drop ' + Math.min(a.ammo[k], A.pick) + '">Drop</button>' : '') + '</div>';
    h += '<h4>Building materials</h4>';
    for (const [k, M] of Object.entries(MATS)) h += '<div class="ip-row"><i style="background:' + hex(M.color) + '"></i><span>' + M.name + ' <small>' + M.hp + ' health per piece</small></span><b>' + ((a.mats && a.mats[k]) || 0) + '</b>' + (a.mats && a.mats[k] > 0 ? '<button class="ip-drop ip-drop-s" type="button" data-dropk="mats:' + k + '" title="Drop ' + Math.min(a.mats[k], 30) + '">Drop</button>' : '') + '</div>';
    h += '<p class="ip-note">Each wall, ramp, floor or cone costs 10. Drop gives away one box of ammo or 30 materials at a time, for a teammate to pick up.</p></section></div>';
    $('invPanel').innerHTML = h;
  },
  init() {
    $('invPanel').addEventListener('click', e => {
      const d = e.target.closest('[data-drop]'); if (d) { dropItem(player, +d.dataset.drop); this.render(); return; }
      const ds = e.target.closest('[data-dropk]'); if (ds) { const [kind, k] = ds.dataset.dropk.split(':'); dropStock(player, kind, k); this.render(); return; }
      if (e.target.closest('[data-ipclose]')) Inv.close();
    });
  },
};
