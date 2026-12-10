// =====================================================================
//  Buying FortBux with real money, from the Shop's "Get FortBux" button.
//  Each pack is a Stripe Payment Link. The page sends the buyer there with their account id (client_reference_id),
//  and nothing here gives any FortBux: once the payment goes through, Stripe tells the Supabase function
//  supabase/functions/stripe (which checks Stripe's signature), that records the order once and leaves the FortBux
//  waiting as a "purchase" gift for that account, and the game collects it with the other gifts (Admin.claim in
//  src/89e_admin.js). So a link or a made-up address can never hand out free FortBux.
//  Setup for the humans: "Selling FortBux" in supabase/SETUP.md. Until a pack's `url` is filled in, its button says
//  buying is not switched on yet.
//  The function knows the packs by their price, so keep `cents` here the same as PACKS in supabase/functions/stripe.
// =====================================================================
const BUX_PACKS = [
  { bux: 1000, usd: '$0.99', cents: 99, url: '' },
  { bux: 2800, usd: '$2.49', cents: 249, url: '' },
  { bux: 5000, usd: '$4.99', cents: 499, url: '' },
  { bux: 13500, usd: '$9.99', cents: 999, url: '', best: true },
];
const BuxShop = {
  open: false, waitT: null,
  init() {
    $('buxBtn').addEventListener('click', () => { Sfx.init(); this.open = !this.open; this.say(''); this.render(); });
    $('buxPacks').addEventListener('click', e => { const b = e.target.closest('[data-pack]'); if (b) this.buy(BUX_PACKS[+b.dataset.pack]); });
    this.render();
    this.back();
  },
  render() {
    $('buxBox').hidden = !this.open; $('buxBtn').setAttribute('aria-expanded', this.open);
    if (!this.open) return;
    $('buxPacks').innerHTML = BUX_PACKS.map((p, i) =>
      '<button class="bux-pack' + (p.best ? ' best' : '') + '" data-pack="' + i + '" type="button">' + (p.best ? '<em>Best value</em>' : '') +
      '<i class="coin big"></i><b class="num">' + p.bux.toLocaleString() + '</b><span>' + COIN + '</span><u>' + p.usd + '</u></button>').join('');
  },
  say(t, bad) { const m = $('buxMsg'); m.textContent = t; m.classList.toggle('bad', !!bad); },
  buy(p) {
    if (!p) return;
    if (!p.url) return this.say('Buying FortBux is not switched on yet. Check back soon!', true);
    if (!Social.sb) return this.say('Buying FortBux needs FortDay accounts, which are not switched on here.', true);
    if (!Social.user) { this.say('Sign in first, so your FortBux go to your account.', true); Social.open(); return; }
    let u; try { u = new URL(p.url); u.searchParams.set('client_reference_id', Social.user.id); } catch (e) { return this.say('That pack’s checkout link is broken. Tell the FortDay team.', true); }
    const w = window.open(u.toString(), '_blank');
    if (w) w.opener = null; else location.href = u.toString();   // a blocked pop-up: go there in this tab instead
    this.say('Finish paying on the secure Stripe page. Your FortBux arrive here a few seconds after, while you stay signed in.');
    this.watch();
  },
  // look for the FortBux every few seconds for a while after a checkout opens (they arrive as a gift)
  watch() {
    clearInterval(this.waitT); let n = 0;
    this.waitT = setInterval(() => { if (++n > 60) clearInterval(this.waitT); if (Social.user && Match.state === 'lobby') Admin.claim(); }, 6000);
  },
  // back from the checkout page: ?fortbux=thanks (Stripe's "after payment" link)
  back() {
    let q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
    if (q.get('fortbux') !== 'thanks') return;
    q.delete('fortbux'); try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } catch (e) { /* sandboxed */ }
    Lobby.tab = 'shop'; this.open = true; Lobby.refresh(); this.render();
    this.say('Thanks for your purchase! Your FortBux arrive in a few seconds once you are signed in.');
    this.watch();
  },
  // a paid pack arrived (from Admin.claim)
  arrived(n) {
    clearInterval(this.waitT); Sfx.chest();
    Social.note('Your ' + n.toLocaleString() + ' ' + COIN + ' arrived. Thanks for supporting FortDay!');
    if (this.open) this.say('+' + n.toLocaleString() + ' ' + COIN + ' added. Thank you!');
  },
};
