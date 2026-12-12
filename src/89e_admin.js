// =====================================================================
//  Admin accounts. Darthmayo is an admin: an ADMIN tag by the name, an Admin tab in the lobby that gifts any
//  cosmetic (one item, a whole category, or every cosmetic) to any player by their player name, and everything
//  in the game already (src/89c_gifts.js) plus the Dev tools (src/89d_dev.js).
//  Who is an admin is decided by the database (supabase/schema.sql: admins, am_admin), never by this page, so
//  nobody can make themselves an admin; ADMIN_NAMES below only decides where the ADMIN tag shows.
//  A gift waits in the database until the player signs in (or within a minute if they are on already); their
//  game then adds it to their locker and tells them who sent it.
// =====================================================================
const ADMIN_NAMES = ['darthmayo'];
const Admin = {
  on: false, msg: '', bad: false, busy: false, timer: null,
  isName(n) { return !!n && ADMIN_NAMES.includes(String(n).toLowerCase()); },
  tag(n) { return this.isName(n) ? ' <span class="adm-tag" title="Admin account">ADMIN</span>' : ''; },
  init() {
    const cat = $('admCat'); if (!cat) return;
    cat.innerHTML = '<option value="*">Every cosmetic</option>' + COS_CATS.map(([k, n]) => '<option value="' + k + '">' + esc(n) + '</option>').join('');
    cat.addEventListener('change', () => this.items());
    $('admSend').addEventListener('click', () => this.send());
    $('admName').addEventListener('keydown', e => { if (e.key === 'Enter') this.send(); e.stopPropagation(); });
    this.items();
  },
  // the item list for the chosen category
  items() {
    const c = $('admCat').value, sel = $('admItem');
    sel.disabled = c === '*';
    sel.innerHTML = c === '*' ? '<option value="*">Everything in every category</option>'
      : '<option value="*">Every one of them</option>' + COS[c].map(i => '<option value="' + esc(i.id) + '">' + esc(i.name) + '</option>').join('');
  },
  async signedIn() {
    const sb = Social.sb; if (!sb) return;
    const { data, error } = await sb.rpc('am_admin');
    this.on = !error && data === true;
    if (this.on) DevSkins.grant();   // admins get the dev skins (Redline)
    if (error) console.warn('FortDay admin: run supabase/schema.sql again', error.message);
    Lobby.refresh();
    this.claim();
    clearInterval(this.timer); this.timer = setInterval(() => { if (Match.state === 'lobby') this.claim(); }, 60000);
  },
  signedOut() { this.on = false; clearInterval(this.timer); this.timer = null; if (Lobby.tab === 'admin') Lobby.tab = 'play'; },
  // gifts sent to this account: into the locker, with a note saying who sent them
  async claim() {
    const sb = Social.sb; if (!sb || !Social.user || !CloudSave.on) return;
    const { data, error } = await sb.rpc('claim_gifts');
    if (error || !Array.isArray(data) || !data.length) return;
    const d = Profile.d;
    for (const g of data) {
      if (g.kind === 'purchase') {   // FortBux bought with real money (src/89f_buxshop.js); only these can carry FortBux
        let b = 0; for (const k of g.items || []) { const m = /^bux:(\d{1,6})$/.exec(k); if (m) b += +m[1]; }
        if (b > 0) { d.coins += b; BuxShop.arrived(b); }
        continue;
      }
      let n = 0;
      const give = key => { const [cat, id] = String(key).split(':'); if (COS[cat] && COS[cat].some(c => c.id === id) && !d.owned[cat + ':' + id]) { d.owned[cat + ':' + id] = true; n++; } };
      for (const k of g.items || []) { if (k === '*') { for (const [cat] of COS_CATS) for (const c of COS[cat]) if (c.unlock !== 'dev') give(cat + ':' + c.id); } else give(k); }   // (dev skins only one by one)
      Social.note((g.from || 'An admin') + ' gifted you ' + (g.label || 'a cosmetic') + '!' + (n ? '' : ' (You already had it.)'));
    }
    Profile.save(); Lobby.refresh(); HUD.dirty = true;
  },
  async send() {
    if (!this.on || this.busy) return;
    const name = $('admName').value.trim(), cat = $('admCat').value, id = $('admItem').value;
    if (!SOC_NAME.test(name)) return this.say('Type the player name of the account to gift.', true);
    let items, label;
    if (cat === '*') { items = ['*']; label = 'every cosmetic in FortDay'; }
    else if (id === '*') { items = COS[cat].filter(c => c.unlock !== 'dev').map(c => cat + ':' + c.id); label = 'every ' + (COS_CATS.find(c => c[0] === cat) || ['', cat])[1]; }
    else { const it = COS[cat].find(c => c.id === id); if (!it) return; items = [cat + ':' + id]; label = it.name; }
    this.busy = true; this.say('Sending…');
    const { data, error } = await Social.sb.rpc('admin_gift', { target: name, items, label });
    this.busy = false;
    if (error) return this.say(error.message || 'Could not send the gift.', true);
    if (!data || !data.ok) return this.say((data && data.msg) || 'Could not send the gift.', true);
    this.say('Gifted ' + label + ' to ' + data.name + '. They get it next time they are in the lobby.');
  },
  say(t, bad) { this.msg = t; this.bad = !!bad; const el = $('admMsg'); if (el) { el.textContent = t; el.classList.toggle('bad', !!bad); } },
  render() { const me = Social.me && Social.me.username; $('admWho').innerHTML = me ? 'Signed in as ' + esc(me) + this.tag(me) : ''; },
};
