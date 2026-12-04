// =====================================================================
//  Updates tab in the lobby: every change to FortDay, newest first, sorted into four kinds.
//  To add one, put an entry at the TOP of UPDATES:
//    { date: '2026-12-04T18:30Z', kind: 'small' | 'fix' | 'large' | 'season', title: 'Short title', notes: ['What changed, for players', ...] }
//  date is when it went live, in UTC (a date alone counts as noon UTC that day).
//  Each entry shows for a while and then disappears: small updates, large updates and bug fixes for 1 day,
//  new season announcements for 1 week (UPDATE_KINDS below).
//  It starts empty on purpose: entries are added from now on.
// =====================================================================
const UPDATE_KINDS = [
  // [kind, heading, what it covers, when there are none, how long each one shows (days)]
  ['large', 'Large update', 'Big new features, modes and places · shown for a day', 'No large updates right now.', 1],
  ['small', 'Small update', 'New items, tweaks and balance changes · shown for a day', 'No small updates right now.', 1],
  ['fix', 'Bug fix', 'Things that were broken and now work · shown for a day', 'No bug fixes right now.', 1],
  ['season', 'New season changes', 'What a new season brings · shown for a week', 'No new season changes right now.', 7],
];
const UPDATES = [];
const Updates = {
  // when an entry went live (ms), or NaN
  at(u) { const d = String(u.date || ''); return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + 'T12:00:00Z' : d); },
  // the entries still showing: newest first, each until its kind's time is up
  live(now = Date.now()) {
    const days = {}; for (const k of UPDATE_KINDS) days[k[0]] = k[4];
    return UPDATES.filter(u => { const t = this.at(u); return Number.isFinite(t) && days[u.kind] && now >= t && now - t < days[u.kind] * 864e5; }).sort((a, b) => this.at(b) - this.at(a));
  },
  render() {
    const box = $('updList'); if (!box) return;
    const when = u => new Date(this.at(u)).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    const live = this.live();
    box.innerHTML = UPDATE_KINDS.map(([k, name, sub, none]) => {
      const list = live.filter(u => u.kind === k);
      const items = list.length ? list.map(u => '<li class="upd-item"><div class="upd-top"><b>' + esc(u.title || '') + '</b><time>' + when(u) + '</time></div>'
        + (u.notes && u.notes.length ? '<ul>' + u.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '') + '</li>').join('')
        : '<li class="upd-none">' + none + '</li>';
      return '<section class="upd-cat upd-' + k + '"><h3>' + name + ' <span>' + list.length + '</span></h3><p class="hint">' + sub + '</p><ul class="upd-items">' + items + '</ul></section>';
    }).join('');
  },
};
