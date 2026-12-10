// =====================================================================
//  Santa's Gift Bag: a 1 in 1,000 find in any chest you open in Battle Royale (Solo, Duos, Trios, Squads) only. Each bag holds one free Item Shop
//  skin and one free Item Shop harvesting tool. You pick them in the Item Shop, where the Buy button turns into
//  "Take free · Gift Bag" for any skin or harvesting tool you don't own yet. Bags stack (Profile.d.bagSkin / bagTool).
//  Every match it is announced with a big banner the moment you land (#bagBanner, from onLand in src/50_physics.js).
//  For testing: window.__forceBag = true makes the next chest you open hold one.
// =====================================================================
const GIFT_BAG_CHANCE = 1 / 1000, GIFT_BAG_MODES = ['solo', 'duos', 'trios', 'squads'];   // Battle Royale only
const BAG_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true">'
  + '<path d="M22 24 C17 14 22 6 27 9 C29 4 35 4 37 9 C42 6 47 14 42 24 Z" fill="#e8343f" stroke="#4a040c" stroke-width="2.4" stroke-linejoin="round"/>'
  + '<path d="M18 27 C8 40 9 58 32 59 C55 58 56 40 46 27 Z" fill="#d11a2a" stroke="#4a040c" stroke-width="2.6" stroke-linejoin="round"/>'
  + '<path d="M44 32 C50 42 50 53 40 57 C47 50 47 41 44 32 Z" fill="#8e0a18"/>'
  + '<path d="M19 24.5 Q32 30 45 24.5 L45 29 Q32 34.5 19 29 Z" fill="#ffd24a" stroke="#7a4a00" stroke-width="1.6"/>'
  + '<circle cx="32" cy="29.5" r="3.4" fill="#fff3b0" stroke="#7a4a00" stroke-width="1.4"/>'
  + '<path d="M32 38 l2.6 5.4 5.9.8 -4.3 4.1 1 5.8 -5.2-2.8 -5.2 2.8 1-5.8 -4.3-4.1 5.9-.8z" fill="#ffd24a" stroke="#7a4a00" stroke-width="1.4" stroke-linejoin="round"/>'
  + '<path d="M24 33 C21 39 21 46 23 51" fill="none" stroke="rgba(255,255,255,.45)" stroke-width="2.4" stroke-linecap="round"/></svg>';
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
    HUD.banner('Something is jingling inside...', '', 1.2); this.bells(0.5);
    setTimeout(() => this.show(), 800);
  },
  bells(v) { try { Sfx.init(); [1568, 1760, 2093, 1760, 2349].forEach((f, i) => Sfx.tone(f, 0.18, 'triangle', 0.05 * v, 0, i * 0.07)); } catch (e) { /* no sound */ } },
  show() {
    if (!$('skinFind').hidden || !$('ticket').hidden) { setTimeout(() => this.show(), 600); return; }   // never on top of another reveal
    const d = Profile.d;
    $('gbLeft').textContent = (d.bagSkin > 1 || d.bagTool > 1) ? 'You have ' + d.bagSkin + ' free skin' + (d.bagSkin === 1 ? '' : 's') + ' and ' + d.bagTool + ' free harvesting tool' + (d.bagTool === 1 ? '' : 's') + ' to pick.' : '';
    if (Match.state === 'play' && !Net.inMatch) { Match.paused = true; if (document.pointerLockElement) document.exitPointerLock(); }
    else if (document.pointerLockElement) document.exitPointerLock();
    $('giftBag').hidden = false; Sfx.init();
    [784, 988, 1175, 1568, 1175, 1568, 1976].forEach((f, i) => Sfx.tone(f, i === 6 ? 0.8 : 0.2, 'triangle', 0.14, 0, 0.25 + i * 0.13));
    [392, 494, 587].forEach(f => Sfx.tone(f, 1.3, 'sine', 0.08, 0, 1.1));
    this.bells(1);
  },
  close() { $('giftBag').hidden = true; if (Match.state === 'play') Match.paused = false; HUD.dirty = true; },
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
