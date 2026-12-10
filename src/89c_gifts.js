// =====================================================================
//  Gifted accounts: these player names get everything when they sign in. That's every
//  cosmetic in every category (Shop, Battle Pass levels, code-only, chest-only and the win
//  umbrella), the Battle Pass and the Music Concert Ticket for the current season, the top
//  pass level and plenty of FortBux. It runs on every sign-in, so new items and new
//  seasons are covered too. Only checked against the name on a signed-in account (from
//  Supabase), never a guest's typed name. Called from CloudSave.signedIn (src/89b_cloudsave.js).
// =====================================================================
const GIFT_ALL_NAMES = ['darthmayo'], GIFT_COINS = 1000000;
// The owner's account (the database says who: owners and am_owner in supabase/schema.sql, the account with the Players
// tab) never runs out of FortBux: whenever it drops below half of OWNER_BUX it is filled back up. Called by Lobby.refresh,
// which runs after every purchase, and once the owner signs in. A guest or any other account is never touched.
const OWNER_BUX = 10000000;
function ownerBux() {
  const d = Profile.d; if (!Players.owner || !Social.user || (d.coins || 0) >= OWNER_BUX / 2) return false;
  d.coins = OWNER_BUX; Profile.save(); HUD.dirty = true; return true;
}
const Gifts = {
  apply(username) {
    if (!username || !GIFT_ALL_NAMES.includes(String(username).toLowerCase())) return false;
    const d = Profile.d, sid = Season.id();
    for (const [cat] of COS_CATS) for (const c of COS[cat]) d.owned[cat + ':' + c.id] = true;
    d.umbrella = true;
    d.passSeason = sid; d.passPick = sid; d.ticketSeason = sid;
    d.seasonXp = Math.max(d.seasonXp || 0, (PASS_TIERS - 1) * XP_PER_LEVEL);
    d.xp = Math.max(d.xp || 0, d.seasonXp);
    d.rp = Math.max(d.rp || 0, Profile.passFloor());
    d.coins = Math.max(d.coins || 0, GIFT_COINS);
    Profile.save();
    return true;
  },
};
