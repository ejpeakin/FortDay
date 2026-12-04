// =====================================================================
//  Updates tab in the lobby: every change to FortDay, newest first, sorted into four kinds.
//  To add one, put an entry at the TOP of UPDATES:
//    { date: '2026-12-04T18:30Z', kind: 'small' | 'fix' | 'large' | 'season', title: 'Short title', notes: ['What changed, for players', ...] }
//  date is when it went live, in UTC (a date alone counts as noon UTC that day).
//  Every update stays in the list for good, under its own kind, until someone edits or removes it here. Only its
//  announcement (the NEW tag on it and the dot on the tab) goes away on its own: after 1 day for small updates,
//  large updates and bug fixes, after 3 days for a new season (UPDATE_KINDS below).
//  It starts empty on purpose: entries are added from now on.
// =====================================================================
const UPDATE_KINDS = [
  // [kind, heading, what it covers, when there are none, how many days it is announced]
  ['large', 'Large update', 'Big new features, modes and places', 'No large updates yet.', 1],
  ['small', 'Small update', 'New items, tweaks and balance changes', 'No small updates yet.', 1],
  ['fix', 'Bug fix', 'Things that were broken and now work', 'No bug fixes yet.', 1],
  ['season', 'New season changes', 'What a new season brings', 'No new season changes yet.', 3],
];
const UPDATES = [
  { date: '2026-12-04T18:11Z', kind: 'fix', title: 'Faster joining of parties', notes: [
    'Joining a friend\'s party connects much faster: your browser now tries a few good relay servers instead of a long list of slow ones.',
    'If the first try to reach the party gets lost, the game tries again after a few seconds instead of making you wait 20 seconds for an error.',
  ] },
  { date: '2026-12-04T18:03Z', kind: 'small', title: 'A simpler Updates tab', notes: [
    'No more Announcements card at the top: every update is listed under its own kind.',
    'New updates are marked NEW for a day, and new season changes for 3 days.',
  ] },
  { date: '2026-12-04T17:57Z', kind: 'small', title: 'Juice Earth: Holiday Edition', notes: [
    'A new limited skin in the Christmas Takeover section of the Item Shop: Juice Earth in a long red coat over a grey knit sweater, with black pants and boots.',
    'It is only in the shop until January 6. Once you have it, it stays yours.',
  ] },
  { date: '2026-12-04T17:51Z', kind: 'large', title: 'New mode: Playground', notes: [
    'A free-play mode in the mode picker. You start on a small grassy islet with a build grid and a few trees.',
    'Every weapon in the game is on a stand. Walk up to one to take it, and step on a coloured pad to pick the rarity. Med-Kits and Shield Potions are there too.',
    'Unlimited materials and ammo, so you can practise building as much as you like.',
    'A walled 1v1 arena for you and friends from your room. If you are eliminated you come back in 3 seconds with your loadout, on an arena pad if you were fighting there.',
    'Step on the teleporter to drop onto the full island. "Back to the Playground" in the pause menu brings you back.',
    'No storm, no bus and no bots. The Playground is always unranked and gives no rewards.',
  ] },
  { date: '2026-12-04T16:55Z', kind: 'season', title: 'Christmas Takeover', notes: [
    'From December 1 to January 6 the island is snowed in: snowy ground, frosted trees, snow on roofs, rocks and cars, icy water and a winter sky.',
    'Christmas trees with presents in every town square, wreaths, candy canes, string lights, snowmen and lanterns along the roads.',
    'Gentle falling snow, with the odd light snowstorm that never makes it harder to see.',
    'Every chest is a wrapped present, Exotic chests are shimmering exotic presents and supply drops are big presents. Loot is exactly the same.',
    'Festive finishes on every weapon. Rarity colours stay, and every stat is unchanged.',
    'The Warden and Maria dress up for Christmas: Santa hats, red and white, capes and lights. Same fight as always.',
    'A new limited Christmas Takeover section in the Item Shop: 4 skins, a Gift Sack, a Candy Cane Crusher, the Candy Wing glider and 2 wraps. Once you have them, they stay yours.',
    'A Christmas lobby with a big tree, presents, snow and warm lights. Everything goes back to normal by itself on January 7.',
  ] },
];
const Updates = {
  // when an entry went live (ms), or NaN
  at(u) { const d = String(u.date || ''); return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + 'T12:00:00Z' : d); },
  kind(k) { return UPDATE_KINDS.find(x => x[0] === k); },
  // every update that is out (not one dated in the future), newest first
  all(now = Date.now()) { return UPDATES.filter(u => { const t = this.at(u); return Number.isFinite(t) && this.kind(u.kind) && t <= now; }).sort((a, b) => this.at(b) - this.at(a)); },
  // still announced: within 1 day of going live (3 days for a new season)
  isNew(u, now = Date.now()) { const k = this.kind(u.kind); return !!k && now - this.at(u) < k[4] * 864e5; },
  news(now = Date.now()) { return this.all(now).filter(u => this.isNew(u, now)); },
  // the dot on the Updates tab while something is announced (called by Lobby.refresh)
  badge() { const d = $('updDot'); if (d) { const on = this.news().length > 0; if (d.hidden === on) d.hidden = !on; } },
  render() {
    const box = $('updList'); if (!box) return;
    const when = u => new Date(this.at(u)).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    const notes = u => u.notes && u.notes.length ? '<ul>' + u.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '';
    const all = this.all();
    box.innerHTML = UPDATE_KINDS.map(([k, name, sub, none]) => {
      const list = all.filter(u => u.kind === k);
      const items = list.length ? list.map(u => '<li class="upd-item"><div class="upd-top"><b>' + esc(u.title || '') + (this.isNew(u) ? ' <span class="upd-new">NEW</span>' : '') + '</b><time>' + when(u) + '</time></div>' + notes(u) + '</li>').join('')
        : '<li class="upd-none">' + none + '</li>';
      return '<section class="upd-cat upd-' + k + '"><h3>' + name + ' <span>' + list.length + '</span></h3><p class="hint">' + sub + '</p><ul class="upd-items">' + items + '</ul></section>';
    }).join('');
    this.badge();
  },
};
