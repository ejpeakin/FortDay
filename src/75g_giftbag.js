// =====================================================================
//  Santa's Gift Bag: a 1 in 1,000 find in any chest you open in Battle Royale (Solo, Duos, Trios, Squads) only. Each bag holds one free Item Shop
//  skin and one free Item Shop harvesting tool. You pick them in the Item Shop, where the Buy button turns into
//  "Take free · Gift Bag" for any skin or harvesting tool you don't own yet. Bags stack (Profile.d.bagSkin / bagTool).
//  Every match it is announced with a big banner the moment you land (#bagBanner, from onLand in src/50_physics.js).
//  For testing: window.__forceBag = true makes the next chest you open hold one.
// =====================================================================
const GIFT_BAG_CHANCE = 1 / 1000, GIFT_BAG_MODES = ['solo', 'duos', 'trios', 'squads'];   // Battle Royale only
// Santa's sack: red velvet, a fluffy white fur cuff, presents and pine poking out of the top, a red-and-white twisted
// drawstring with white pompoms. Parts have classes so the reveal can animate them (.gbs-gifts pop up, .gbs-pom swing).
const BAG_SVG = '<svg viewBox="0 0 120 152" aria-hidden="true">'
  // presents and pine sprigs poking out of the top
  + '<g class="gbs-gifts">'
  + '<path d="M30 30 l-8-10 M30 30 l-12-3 M30 30 l-4-13 M88 28 l9-9 M88 28 l12-2 M88 28 l3-13" stroke="#2f6b34" stroke-width="3.2" stroke-linecap="round"/>'
  + '<circle cx="22" cy="20" r="2.6" fill="#d11a2a"/><circle cx="99" cy="18" r="2.6" fill="#d11a2a"/><circle cx="93" cy="14" r="2.2" fill="#d11a2a"/>'
  + '<rect x="36" y="14" width="26" height="22" rx="2" fill="#e0a72e" stroke="#7a4a00" stroke-width="1.6" transform="rotate(-8 49 25)"/>'
  + '<path d="M46 13 l2 23 M36 24 l26-3" stroke="#c8102e" stroke-width="4" transform="rotate(-8 49 25)"/>'
  + '<path d="M47 13 c-6-7 -12 0 -3 1 M47 13 c6-7 12 0 3 1" fill="none" stroke="#c8102e" stroke-width="2.6" transform="rotate(-8 49 25)"/>'
  + '<rect x="58" y="10" width="26" height="26" rx="2" fill="#b3122a" stroke="#4a040c" stroke-width="1.6" transform="rotate(6 71 23)"/>'
  + '<path d="M71 10 v26 M58 23 h26" stroke="#ffd24a" stroke-width="3.2" transform="rotate(6 71 23)"/>'
  + '<circle cx="77" cy="18" r="1.4" fill="#fff"/><circle cx="64" cy="30" r="1.4" fill="#fff"/></g>'
  // the red velvet sack, with soft folds and a sheen
  + '<path d="M22 46 C8 78 2 118 10 140 C30 152 90 152 110 140 C118 118 112 78 98 46 Z" fill="#c4121f" stroke="#5a0610" stroke-width="2.6" stroke-linejoin="round"/>'
  + '<path d="M40 54 C33 84 32 116 36 146 M62 54 C60 90 62 120 64 149 M84 54 C89 86 92 116 94 144" fill="none" stroke="#8e0a18" stroke-width="3" stroke-linecap="round" opacity=".75"/>'
  + '<path d="M28 60 C20 86 18 110 22 132" fill="none" stroke="#ff6b6b" stroke-width="5" stroke-linecap="round" opacity=".55"/>'
  + '<path d="M50 62 C46 88 46 112 49 134" fill="none" stroke="#ff8a8a" stroke-width="3" stroke-linecap="round" opacity=".35"/>'
  // the fluffy white fur cuff
  + '<path d="M14 40 q6-8 13-3 q6-7 13-1 q7-6 14 0 q7-6 14 0 q7-6 14 0 q7-5 13 1 q7-4 12 4 q5 7 0 13 q-6 6-13 2 q-6 6-14 1 q-7 5-14 0 q-7 5-14 0 q-7 5-14 0 q-7 5-13-1 q-8 3-12-5 q-3-6 1-11 Z" fill="#fbfbf8" stroke="#bcc3cc" stroke-width="1.6" stroke-linejoin="round"/>'
  + '<path d="M22 46 q8 3 16 0 M50 44 q8 3 16 0 M78 45 q8 3 16 0" fill="none" stroke="#d9dee4" stroke-width="2" stroke-linecap="round"/>'
  // the twisted red-and-white drawstring with white pompoms
  + '<g class="gbs-pom"><path d="M20 52 C16 64 14 72 14 80" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>'
  + '<path d="M20 52 C16 64 14 72 14 80" fill="none" stroke="#d11a2a" stroke-width="4" stroke-dasharray="3 3" stroke-linecap="butt"/>'
  + '<circle cx="14" cy="84" r="6" fill="#fbfbf8" stroke="#bcc3cc" stroke-width="1.4"/></g>'
  + '<g class="gbs-pom gbs-pom2"><path d="M100 52 C104 64 106 74 106 84" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>'
  + '<path d="M100 52 C104 64 106 74 106 84" fill="none" stroke="#d11a2a" stroke-width="4" stroke-dasharray="3 3" stroke-linecap="butt"/>'
  + '<circle cx="106" cy="88" r="6" fill="#fbfbf8" stroke="#bcc3cc" stroke-width="1.4"/></g>'
  + '</svg>';
// the shop gives this item free from a gift bag you hold
function bagFree(c) {
  const d = Profile.d; if (!c || !shopSells(c) || Profile.unlocked(c)) return false;
  return (c.cat === 'outfit' && d.bagSkin > 0) || (c.cat === 'pickaxe' && d.bagTool > 0);
}
const GiftBag = {
  roll(c) {
    if (!GIFT_BAG_MODES.includes(Match.mode)) return;
    if (!(Math.random() < GIFT_BAG_CHANCE || window.__forceBag)) return;
    window.__forceBag = false;
    const d = Profile.d; d.bagSkin = (d.bagSkin || 0) + 1; d.bagTool = (d.bagTool || 0) + 1; d.bagsFound = (d.bagsFound || 0) + 1; Profile.save();
    HUD.banner('Something is jingling inside...', '', 0.7); this.bells(0.5);   // then the reveal
    setTimeout(() => this.show(), 800);
  },
  bells(v) { try { Sfx.init(); [1568, 1760, 2093, 1760, 2349].forEach((f, i) => Sfx.tone(f, 0.18, 'triangle', 0.05 * v, 0, i * 0.07)); } catch (e) { /* no sound */ } },
  // the find, in the game like any big moment: no background and no pause. A gold flash and a band of light with
  // lightning at the sides, the sack drops in, shakes and pops its presents out, then YOU FOUND / SANTA'S GIFT BAG.
  // It fades away by itself after about five seconds.
  show() {
    if (!$('skinFind').hidden || !$('ticket').hidden) { setTimeout(() => this.show(), 600); return; }   // never on top of another reveal
    const d = Profile.d, el = $('giftBag');
    $('gbLeft').textContent = (d.bagSkin > 1 || d.bagTool > 1) ? ' · you have ' + d.bagSkin + ' skin' + (d.bagSkin === 1 ? '' : 's') + ' and ' + d.bagTool + ' tool' + (d.bagTool === 1 ? '' : 's') + ' to pick' : '';
    el.hidden = true; void el.offsetWidth; el.hidden = false;   // (restarts every animation)
    const bag = $('gbBag'); bag.innerHTML = ''; void bag.offsetWidth; bag.innerHTML = BAG_SVG;
    Sfx.init();
    [784, 988, 1175, 1568, 1175, 1568, 1976].forEach((f, i) => Sfx.tone(f, i === 6 ? 0.8 : 0.2, 'triangle', 0.14, 0, 0.1 + i * 0.11));
    [392, 494, 587].forEach(f => Sfx.tone(f, 1.3, 'sine', 0.08, 0, 0.9));
    this.bells(1);
    clearTimeout(this._fT); this._fT = setTimeout(() => this.close(), 5500);
  },
  close() { clearTimeout(this._fT); $('giftBag').hidden = true; HUD.dirty = true; },
  // take a free item from the bag (from the Shop's buy button)
  claim(it) {
    const d = Profile.d; if (!bagFree(it)) return false;
    if (it.cat === 'outfit') d.bagSkin--; else d.bagTool--;
    d.owned[it.cat + ':' + it.id] = true; d.eq[it.cat] = it.id; Profile.save(); return true;
  },
  // the landing announcement: once per match, when you first touch the ground after the bus
  told: -1,
  landed() {
    if (!GIFT_BAG_MODES.includes(Match.mode)) return;
    if (this.told === Match.serial) return; this.told = Match.serial;
    const d = Profile.d, el = $('bagBanner'), have = (d.bagSkin || 0) + (d.bagTool || 0) > 0;
    $('bbSub').innerHTML = have ? 'You have an unopened bag! Pick your free skin and harvesting tool in the <b>Item Shop</b>.'
      : 'Hidden in <b>1 in 1,000 Battle Royale chests</b>: open it for <b>1 free Shop skin</b> + <b>1 free harvesting tool</b>.';
    clearTimeout(this._t); const serial = Match.serial;
    this._t = setTimeout(() => {   // after the landing messages (First to land!, +XP) have cleared
      if (Match.state !== 'play' || Match.serial !== serial) return;
      el.classList.remove('go'); void el.offsetWidth; el.hidden = false; el.classList.add('go'); this.bells(0.8);
      this._t = setTimeout(() => { el.hidden = true; el.classList.remove('go'); }, 7000);
    }, 2600);
  },
  hide() { clearTimeout(this._t); const el = $('bagBanner'); if (el) { el.hidden = true; el.classList.remove('go'); } },
};
