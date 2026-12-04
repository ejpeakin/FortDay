// =====================================================================
//  Updates tab in the lobby: every change to FortDay, newest first, sorted into four kinds.
//  To add one, put an entry at the TOP of UPDATES:
//    { date: '2026-12-04', kind: 'small' | 'fix' | 'large' | 'season', title: 'Short title', notes: ['What changed, for players', ...] }
//  It starts empty on purpose: entries are added from now on.
// =====================================================================
const UPDATE_KINDS = [
  ['large', 'Large update', 'Big new features, modes and places', 'No large updates yet.'],
  ['small', 'Small update', 'New items, tweaks and balance changes', 'No small updates yet.'],
  ['fix', 'Bug fix', 'Things that were broken and now work', 'No bug fixes yet.'],
  ['season', 'New season changes', 'What a new season brings', 'No new season changes yet.'],
];
const UPDATES = [];
const Updates = {
  render() {
    const box = $('updList'); if (!box) return;
    const when = d => { const t = new Date(d + 'T12:00:00'); return isNaN(t) ? esc(String(d || '')) : t.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); };
    box.innerHTML = UPDATE_KINDS.map(([k, name, sub, none]) => {
      const list = UPDATES.filter(u => u.kind === k);
      const items = list.length ? list.map(u => '<li class="upd-item"><div class="upd-top"><b>' + esc(u.title || '') + '</b><time>' + when(u.date) + '</time></div>'
        + (u.notes && u.notes.length ? '<ul>' + u.notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul>' : '') + '</li>').join('')
        : '<li class="upd-none">' + none + '</li>';
      return '<section class="upd-cat upd-' + k + '"><h3>' + name + ' <span>' + list.length + '</span></h3><p class="hint">' + sub + '</p><ul class="upd-items">' + items + '</ul></section>';
    }).join('');
  },
};
