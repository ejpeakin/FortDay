'use strict';
// =====================================================================
//  FORTDAY — core utilities, data tables, profile, audio
// =====================================================================
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a, b) => b === undefined ? Math.random() * (a === undefined ? 1 : a) : a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const pickR = (R, arr) => arr[Math.floor(R() * arr.length)];
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const fmtTime = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const $ = id => document.getElementById(id);
const hexCss = h => '#' + h.toString(16).padStart(6, '0');
const IS_TOUCH = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || false;
// Chromebooks (Chrome OS) start in Performance Mode; if the player turns it off themselves, that choice sticks
const IS_CHROMEBOOK = /\bCrOS\b/.test(navigator.userAgent || '') || /chrome ?os/i.test((navigator.userAgentData && navigator.userAgentData.platform) || '');

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function weighted(list, r = Math.random) { let s = 0; for (const x of list) s += x.w; let v = r() * s; for (const x of list) { v -= x.w; if (v <= 0) return x; } return list[list.length - 1]; }

function makeNoise(seed) {
  const r = mulberry32(seed); const p = new Uint16Array(512); const perm = [];
  for (let i = 0; i < 256; i++) perm.push(i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const g = new Float32Array(256); for (let i = 0; i < 256; i++) g[i] = r() * 2 - 1;
  function n2(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y); const xf = x - xi, yf = y - yi; const X = xi & 255, Y = yi & 255;
    const a = g[p[p[X] + Y]], b = g[p[p[X + 1] + Y]], c = g[p[p[X] + Y + 1]], d = g[p[p[X + 1] + Y + 1]];
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }
  function fbm(x, y, o = 4) { let s = 0, a = 1, f = 1, n = 0; for (let i = 0; i < o; i++) { s += n2(x * f, y * f) * a; n += a; a *= 0.5; f *= 2.03; } return s / n; }
  return { n2, fbm };
}

// ---------------------------------------------------------------- rarity
const RARITY = [
  { name: 'Common', css: '#a3a9b3', hex: 0xa3a9b3, dmg: 1.00, rel: 1.00 },
  { name: 'Uncommon', css: '#4fd05a', hex: 0x4fd05a, dmg: 1.05, rel: 0.95 },
  { name: 'Rare', css: '#3f95ff', hex: 0x3f95ff, dmg: 1.10, rel: 0.90 },
  { name: 'Epic', css: '#b45cff', hex: 0xb45cff, dmg: 1.16, rel: 0.85 },
  { name: 'Legendary', css: '#ffad33', hex: 0xffad33, dmg: 1.22, rel: 0.80 },
  { name: 'Mythic', css: '#ffe066', hex: 0xffe066, dmg: 1, rel: 1 },
  { name: 'Exotic', css: '#2fe0d0', hex: 0x2fe0d0, dmg: 1, rel: 1 },
];

const AMMO = {
  light: { name: 'Light Ammo', short: 'LIGHT', color: 0x9fd0ff, pick: 30 },
  medium: { name: 'Medium Ammo', short: 'MED', color: 0x6fd36f, pick: 30 },
  heavy: { name: 'Heavy Ammo', short: 'HEAVY', color: 0xe0603a, pick: 6 },
  shells: { name: 'Shells', short: 'SHELLS', color: 0xf2c14e, pick: 8 },
  rockets: { name: 'Rockets', short: 'RKT', color: 0xbababa, pick: 2 },
};
const MATS = {
  wood: { name: 'Wood', hp: 150, color: 0xb07a40 },
  brick: { name: 'Brick', hp: 250, color: 0xb5523b },
  metal: { name: 'Metal', hp: 400, color: 0x8d99a6 },
};
const MAT_ORDER = ['wood', 'brick', 'metal'];

// type: model + bot logic; ammo; auto; head = headshot multiplier
const WEAPONS = {
  pistol: { name: 'Sidearm', short: 'PISTOL', type: 'pistol', dmg: 24, rate: 6.5, mag: 16, reload: 1.3, spread: 0.016, ads: 0.006, range: 140, ammo: 'light', auto: false, struct: 1, head: 1.75, minR: 0 },
  smg: { name: 'Buzzsaw SMG', short: 'SMG', type: 'smg', dmg: 16, rate: 11, mag: 30, reload: 2.0, spread: 0.038, ads: 0.010, range: 100, ammo: 'light', auto: true, struct: 1, head: 1.75, minR: 0 },
  ar: { name: 'Trailblazer AR', short: 'RIFLE', type: 'ar', dmg: 30, rate: 5.5, mag: 30, reload: 2.2, spread: 0.026, ads: 0.007, range: 220, ammo: 'medium', auto: true, struct: 1, head: 1.75, minR: 0 },
  shotgun: { name: 'Brawler Pump', short: 'PUMP', type: 'shotgun', dmg: 19, pellets: 10, rate: 1.15, mag: 5, reload: 4.2, spread: 0.075, ads: 0.042, range: 42, ammo: 'shells', auto: false, struct: 0.8, head: 1.75, minR: 0 },
  sniper: { name: 'Longshot Bolt', short: 'SNIPER', type: 'sniper', dmg: 105, rate: 0.6, mag: 1, reload: 2.4, spread: 0.06, ads: 0.0, range: 450, ammo: 'heavy', auto: false, struct: 1.2, head: 2.5, scope: true, minR: 1 },
  rocket: { name: 'Thunderclap RPG', short: 'RPG', type: 'rocket', dmg: 95, rate: 0.8, mag: 1, reload: 3.0, spread: 0.012, ads: 0.004, range: 300, ammo: 'rockets', auto: false, proj: 70, splash: 5.5, struct: 5, head: 1, minR: 2 },
  stormcaller: { name: "Warden's Stormcaller", short: 'MYTHIC', type: 'ar', dmg: 38, rate: 7, mag: 40, reload: 1.8, spread: 0.018, ads: 0.004, range: 240, ammo: 'medium', auto: true, struct: 1.2, head: 1.8, mythic: true },
  // Vaerius's own weapon (src/86c_voidgauntlets.js): three homing skulls a volley, a charged Death Ray (right click) and the
  // Shadow Shroud (ability key). No ammo and no reload; every ability has its own cooldown.
  voidgauntlets: { name: 'Gauntlets of the Void Whisperer', short: 'MYTHIC', type: 'void', dmg: 25, pellets: 3, rate: 0.5, mag: 1, reload: 0.01, spread: 0.012, ads: 0.006, range: 140, ammo: 'light', auto: true, struct: 1.2, head: 1, mythic: true, voidg: true },
  // Redline's own rifle (src/41b_redlinem4.js): only the player wearing Redline has it, every match, and it never leaves him
  rlm4: { name: "Redline's M4", short: 'M4', type: 'ar', dmg: 36, rate: 11, inf: true, acog: true, mag: 30, reload: 1.9, spread: 0.02, ads: 0.004, range: 240, ammo: 'medium', auto: true, struct: 1.2, head: 1.8, mythic: true, personal: true, m4: true },
  sledge: { name: "Maria's Sledge", short: 'MYTHIC', type: 'shotgun', dmg: 22, pellets: 10, rate: 1.7, mag: 8, reload: 3.2, spread: 0.065, ads: 0.036, range: 48, ammo: 'shells', auto: false, struct: 1.5, head: 1.75, mythic: true },
  frostbite: { name: 'Frostbite Rifle', short: 'EXOTIC', type: 'ar', dmg: 44, rate: 2.6, mag: 10, reload: 2.2, spread: 0.02, ads: 0.002, range: 300, ammo: 'heavy', auto: false, struct: 1, head: 2, slow: 2.5, exotic: true },
  // fun gun: fires a charged energy orb; the shockwave launches everyone caught in it up and away
  shock: { name: 'Shockwave Cannon', short: 'SHOCK', type: 'shock', dmg: 34, rate: 1.0, mag: 4, reload: 2.4, spread: 0.008, ads: 0.004, range: 120, ammo: 'medium', auto: false, proj: 46, splash: 5, struct: 0.8, head: 1, shock: 15, minR: 3 },
  // melee: every swing slices everyone in front of you within reach, about as hard as a close shotgun blast; no ammo, no reload
  katana: { name: 'Japanese Katana', short: 'KATANA', type: 'katana', dmg: 86, rate: 1.4, mag: 1, reload: 0.01, spread: 0, ads: 0, range: 3.6, ammo: 'light', auto: false, struct: 1.4, head: 1, melee: true, minR: 4 },
  kicker: { name: 'Kinetic Kicker', short: 'EXOTIC', type: 'shotgun', dmg: 16, pellets: 10, rate: 1.3, mag: 6, reload: 3.4, spread: 0.07, ads: 0.04, range: 38, ammo: 'shells', auto: false, struct: 1, head: 1.6, knock: 17, exotic: true },
  // ---- more of every kind, Common to Legendary, from floor loot, chests and supply drops. vis: extra parts on the family's
  // model so each one looks different (src/41_guns.js); tone colours the gun when the factory finish is on.
  // rifles
  ridgeback: { name: 'Ridgeback Heavy Rifle', short: 'HVY AR', type: 'ar', dmg: 36, rate: 4.2, mag: 20, reload: 2.4, spread: 0.022, ads: 0.005, range: 240, ammo: 'medium', auto: true, struct: 1.1, head: 1.75, minR: 0, vis: { tone: 0x8a7a58, mods: ['brake', 'grip'] } },
  hawkeye: { name: 'Hawkeye DMR', short: 'DMR', type: 'ar', dmg: 44, rate: 3.0, mag: 12, reload: 2.3, spread: 0.02, ads: 0.0015, range: 320, ammo: 'medium', auto: false, struct: 1, head: 2, scope: true, minR: 0, vis: { tone: 0x2e3a2c, mods: ['long', 'optic'] } },
  viper: { name: 'Viper Carbine', short: 'CARBINE', type: 'ar', dmg: 24, rate: 7.8, mag: 35, reload: 1.9, spread: 0.03, ads: 0.009, range: 180, ammo: 'medium', auto: true, struct: 1, head: 1.75, minR: 0, vis: { tone: 0x4a5a3a, mods: ['tac', 'ext'] } },
  // shotguns
  rattler: { name: 'Rattler Tactical Shotgun', short: 'TACTICAL', type: 'shotgun', dmg: 14, pellets: 10, rate: 2.1, mag: 8, reload: 4.6, spread: 0.085, ads: 0.05, range: 38, ammo: 'shells', auto: false, struct: 0.8, head: 1.75, minR: 0, vis: { tone: 0x2a2c33, mods: ['tac', 'optic'] } },
  twinfang: { name: 'Twin Fang Double Barrel', short: 'DOUBLE', type: 'shotgun', dmg: 23, pellets: 10, rate: 3.2, mag: 2, reload: 2.6, spread: 0.095, ads: 0.06, range: 30, ammo: 'shells', auto: false, struct: 0.8, head: 1.75, minR: 0, vis: { tone: 0x6a4a2a, mods: ['dbl'] } },
  stormdrum: { name: 'Storm Drum Shotgun', short: 'DRUM SG', type: 'shotgun', dmg: 12, pellets: 8, rate: 3.4, mag: 12, reload: 3.8, spread: 0.1, ads: 0.065, range: 30, ammo: 'shells', auto: true, struct: 0.7, head: 1.6, minR: 0, vis: { tone: 0x3a4250, mods: ['drum', 'grip'] } },
  // SMGs
  stinger: { name: 'Stinger SMG', short: 'STINGER', type: 'smg', dmg: 13, rate: 14, mag: 40, reload: 2.2, spread: 0.046, ads: 0.013, range: 85, ammo: 'light', auto: true, struct: 1, head: 1.75, minR: 0, vis: { tone: 0x2f3b52, mods: ['ext'] } },
  whisper: { name: 'Whisper SMG', short: 'WHISPER', type: 'smg', dmg: 17, rate: 9.5, mag: 30, reload: 2.0, spread: 0.032, ads: 0.008, range: 110, ammo: 'light', auto: true, struct: 1, head: 1.75, minR: 0, vis: { tone: 0x1f2226, mods: ['sup'] } },
  hornet: { name: 'Hornet Compact SMG', short: 'HORNET', type: 'smg', dmg: 21, rate: 7.5, mag: 25, reload: 1.8, spread: 0.028, ads: 0.007, range: 125, ammo: 'light', auto: true, struct: 1, head: 1.75, minR: 0, vis: { tone: 0x8a6a20, mods: ['tac', 'brake'] } },
  // snipers
  hunter: { name: 'Hunter Bolt Rifle', short: 'HUNTER', type: 'sniper', dmg: 88, rate: 0.85, mag: 3, reload: 2.6, spread: 0.055, ads: 0.0, range: 400, ammo: 'heavy', auto: false, struct: 1.1, head: 2.2, scope: true, minR: 0, vis: { tone: 0x5a3a22, mods: ['long'] } },
  quickscope: { name: 'Quickscope Semi-Auto', short: 'SEMI SNP', type: 'sniper', dmg: 66, rate: 1.7, mag: 8, reload: 2.8, spread: 0.05, ads: 0.0012, range: 380, ammo: 'heavy', auto: false, struct: 1, head: 2, scope: true, minR: 0, vis: { tone: 0x2a2e36, mods: ['ext', 'sup'] } },
  anvil: { name: 'Anvil Heavy Sniper', short: 'ANVIL', type: 'sniper', dmg: 135, rate: 0.42, mag: 1, reload: 3.0, spread: 0.07, ads: 0.0, range: 500, ammo: 'heavy', auto: false, struct: 3, head: 2.5, scope: true, minR: 0, vis: { tone: 0x3a3f2a, mods: ['brake', 'grip'] } },
  // pistols
  handcannon: { name: 'Thunder Hand Cannon', short: 'CANNON', type: 'pistol', dmg: 58, rate: 2.2, mag: 7, reload: 2.0, spread: 0.02, ads: 0.004, range: 150, ammo: 'light', auto: false, struct: 1.2, head: 2, minR: 0, vis: { tone: 0xb8bcc4, mods: ['long', 'brake'] } },
  rapidfire: { name: 'Rapidfire Auto Pistol', short: 'AUTO PST', type: 'pistol', dmg: 15, rate: 10, mag: 20, reload: 1.4, spread: 0.03, ads: 0.012, range: 100, ammo: 'light', auto: true, struct: 1, head: 1.75, minR: 0, vis: { tone: 0x2a2a30, mods: ['ext'] } },
  silencer: { name: 'Silent Sidearm', short: 'SILENT', type: 'pistol', dmg: 27, rate: 5.5, mag: 12, reload: 1.2, spread: 0.014, ads: 0.005, range: 140, ammo: 'light', auto: false, struct: 1, head: 1.9, minR: 0, vis: { tone: 0x3a4a5a, mods: ['sup', 'tac'] } },
  // the one new rocket launcher: four rockets before it reloads
  quadlauncher: { name: 'Quad Launcher', short: 'QUAD', type: 'rocket', dmg: 72, rate: 1.6, mag: 4, reload: 3.8, spread: 0.016, ads: 0.006, range: 280, ammo: 'rockets', auto: false, proj: 60, splash: 4.5, struct: 4, head: 1, minR: 0, vis: { tone: 0x4a5a3a, mods: ['quad'] } },
};
const KATANAS_PER_MATCH = 5;   // hidden in 5 random chests each match
const GUN_SIZE = { shock: [0.16, 0.2, 0.7], katana: [0.06, 0.07, 1.2], pistol: [0.1, 0.18, 0.42], smg: [0.12, 0.2, 0.62], ar: [0.12, 0.2, 0.95], shotgun: [0.14, 0.18, 0.92], sniper: [0.11, 0.18, 1.35], rocket: [0.26, 0.26, 1.25] };
// Battle Royale team sizes (Solo is 1, Storm Rumble is its own thing)
const TEAM_SIZE = { solo: 1, duos: 2, trios: 3, squads: 4 };
function isTeamMode(m) { return TEAM_SIZE[m] > 1; }
const MODE_NAME = { solo: 'Solo', duos: 'Duos', trios: 'Trios', squads: 'Squads', rumble: 'Storm Rumble', tutorial: 'Tutorial', playground: 'Playground' };
// each family keeps the same share of the loot as before; the new guns split it with the original
const WEAPON_POOL = [{ w: 9, id: 'ar' }, { w: 5, id: 'ridgeback' }, { w: 5, id: 'hawkeye' }, { w: 5, id: 'viper' },
  { w: 8, id: 'shotgun' }, { w: 4, id: 'rattler' }, { w: 4, id: 'twinfang' }, { w: 4, id: 'stormdrum' },
  { w: 6, id: 'smg' }, { w: 4, id: 'stinger' }, { w: 4, id: 'whisper' }, { w: 4, id: 'hornet' },
  { w: 7, id: 'pistol' }, { w: 3, id: 'handcannon' }, { w: 3, id: 'rapidfire' }, { w: 3, id: 'silencer' },
  { w: 3, id: 'sniper' }, { w: 2, id: 'hunter' }, { w: 2, id: 'quickscope' }, { w: 2, id: 'anvil' },
  { w: 3, id: 'rocket' }, { w: 2, id: 'quadlauncher' }, { w: 4, id: 'shock' }];
// 1 in 50 ordinary chests on the island becomes an Exotic Crate each match (src/85_match.js)
const EXOTIC_SWAP = 0.02;
const RAR_FLOOR = [{ w: 38, r: 0 }, { w: 34, r: 1 }, { w: 19, r: 2 }, { w: 7, r: 3 }, { w: 2, r: 4 }];
const RAR_CHEST = [{ w: 16, r: 0 }, { w: 34, r: 1 }, { w: 31, r: 2 }, { w: 14, r: 3 }, { w: 5, r: 4 }];
const RAR_SUPPLY = [{ w: 60, r: 3 }, { w: 40, r: 4 }];

const HEALS = {
  bandage: { name: 'Bandages', short: 'BAND', rarity: 0, time: 2.2, hp: 15, hpMax: 75, stack: 15, pick: 5, color: 0xeeeeee },
  medkit: { name: 'Med-Kit', short: 'MED', rarity: 1, time: 5, hp: 100, hpMax: 100, stack: 3, pick: 1, color: 0xffffff },
  mini: { name: 'Mini Shield Vial', short: 'MINI', rarity: 1, time: 1.2, sh: 25, shMax: 50, stack: 6, pick: 3, color: 0x58b8ff },
  shield: { name: 'Shield Potion', short: 'SHIELD', rarity: 2, time: 3, sh: 50, shMax: 100, stack: 3, pick: 1, color: 0x2a7cff },
};
const HEAL_POOL = [{ w: 30, id: 'bandage' }, { w: 16, id: 'medkit' }, { w: 32, id: 'mini' }, { w: 22, id: 'shield' }];

function makeWeapon(id, r) { return { kind: 'weapon', wid: id, rarity: r, mag: WEAPONS[id].mag }; }
function rollWeapon(table) { const id = weighted(WEAPON_POOL).id; let r = weighted(table).r; r = Math.max(r, WEAPONS[id].minR); return makeWeapon(id, r); }
function rollHeal() { const id = weighted(HEAL_POOL).id; return { kind: 'heal', hid: id, count: HEALS[id].pick }; }
function ammoFor(wid, mult = 1) { const a = WEAPONS[wid].ammo; return { kind: 'ammo', ammo: a, count: Math.round(AMMO[a].pick * mult) }; }
function itemName(it) {
  if (!it) return '';
  if (it.kind === 'weapon') { const w = WEAPONS[it.wid]; return it.rarity >= 5 ? w.name : RARITY[it.rarity].name + ' ' + w.name; }
  if (it.kind === 'heal') return HEALS[it.hid].name + (it.count > 1 ? ' ×' + it.count : '');
  if (it.kind === 'ammo') return AMMO[it.ammo].name + ' ×' + it.count;
  if (it.kind === 'mats') return MATS[it.mat].name + ' ×' + it.count;
  if (it.kind === 'pick') return 'Harvesting Tool';
  if (it.kind === 'tag') { const n = Reboot.nameOf(it); return n === 'you' ? 'Your Rescue Tag' : n + '\u2019s Rescue Tag'; }
  return '';
}
function itemRarity(it) { return it.kind === 'weapon' ? it.rarity : it.kind === 'heal' ? HEALS[it.hid].rarity : it.kind === 'tag' ? 6 : 0; }
const _stat = {};
function wstat(it) {
  const k = it.wid + it.rarity; let s = _stat[k]; if (s) return s;
  const b = WEAPONS[it.wid]; s = Object.assign({}, b);
  if (it.rarity < 5) { s.dmg = b.dmg * RARITY[it.rarity].dmg; s.reload = b.reload * RARITY[it.rarity].rel; }
  return (_stat[k] = s);
}

// ---------------------------------------------------------------- islands (seasons / chapters)
const THEMES = {
  greenvale: {
    name: 'Greenvale', tag: 'Chapter 1 · Classic suburbs', swatch: 'linear-gradient(160deg,#7fd36a,#2f7d4a)', seed: 1701,
    skyTop: 0x4f9be8, skyHor: 0xcde9ff, fog: 0xc4e2fb, fogNear: 200, fogFar: 640, sun: 0xfff1d6, sunI: 1.0, hemiS: 0xbfd8ff, hemiG: 0x4f6a3a, hemiI: 0.62,
    grass: 0x5a9c45, grass2: 0x47863a, sand: 0xe7d6a0, rock: 0x8a8d93, snow: 0xf3f6f9, snowLine: 48, plaza: 0x9d9a8f, water: 0x2a8dd4, waterY: 0,
    base: 3, rough: 22, mount: 210, mBias: 0, style: 'town', trees: { type: 'mixed', n: 700 }, rocks: 220, cars: true, night: false,
    pois: ['Maple Commons', 'Rustwater Yard', 'Pinecrest Plaza', 'Juniper Junction', 'Saltmarsh Docks', 'Cinder Quarry', 'Lantern Row', 'Briar Hollow', 'Kettle Creek', 'Hearth Hill', 'Copper Fields', 'Willow Bend', 'Old Mill Row', 'Foxglove Farms', 'Gull Point'],
  },
  floodtide: {
    name: 'Floodtide', tag: 'Chapter 2 · Flooded world', swatch: 'linear-gradient(160deg,#58c7e8,#1f5f9a)', seed: 2902,
    skyTop: 0x6aaee0, skyHor: 0xdaf1ff, fog: 0xcfe9f7, fogNear: 180, fogFar: 600, sun: 0xfff6e0, sunI: 0.95, hemiS: 0xcfe6ff, hemiG: 0x3a6a6a, hemiI: 0.65,
    grass: 0x66ad50, grass2: 0x4f9443, sand: 0xf0e2b0, rock: 0x7f8a8f, snow: 0, snowLine: 0, plaza: 0xa8a090, water: 0x2aa3c9, waterY: 4.5,
    base: 1, rough: 26, mount: 130, mBias: 0, style: 'flood', trees: { type: 'palm', n: 420 }, rocks: 140, cars: true, night: false,
    pois: ['Sunken Square', 'Pier Nine', 'Driftwood Isle', 'Mangrove Mile', 'Tidecall Terrace', 'Lighthouse Leap', 'Barnacle Bay', 'Floodgate', 'Coral Quarters', 'Kelp Corner', 'Anchor Arcade', 'Stilt Village', 'Rainfall Row', 'Harbor Heights', 'Seaglass Shore'],
  },
  neon: {
    name: 'Neon Sprawl', tag: 'Chapter 3 · Cyber metropolis', swatch: 'linear-gradient(160deg,#ff2fd0,#2a1b6e 60%,#2fe7ff)', seed: 3303,
    skyTop: 0x0b0824, skyHor: 0x3b1d66, fog: 0x2a1650, fogNear: 140, fogFar: 520, sun: 0xb9a8ff, sunI: 0.55, hemiS: 0x6a5acd, hemiG: 0x1a1030, hemiI: 0.55,
    grass: 0x2f5a5a, grass2: 0x264a52, sand: 0x6b6a7a, rock: 0x4a4e5e, snow: 0, snowLine: 0, plaza: 0x2c2c3a, water: 0x1d3a7a, waterY: 0,
    base: 3, rough: 14, mount: 150, mBias: -0.02, style: 'city', trees: { type: 'neon', n: 320 }, rocks: 120, cars: true, night: true,
    pois: ['Voltage Strip', 'Chrome Heights', 'Holo Bazaar', 'Datacore Docks', 'Pixel Park', 'Neon Spire', 'Glitch Gardens', 'Synth Station', 'Laser Lanes', 'Circuit Court', 'Arcade Alley', 'Bassline Block', 'Grid Garage', 'Vapor Vista', 'Prism Plaza'],
  },
  olympia: {
    name: 'Olympia Rise', tag: 'Chapter 4 · Mythic realm', swatch: 'linear-gradient(160deg,#ffd27a,#e0805a 55%,#7c5bc4)', seed: 4404,
    skyTop: 0x6d7fd6, skyHor: 0xffd7a6, fog: 0xf5d2b0, fogNear: 200, fogFar: 650, sun: 0xffd9a0, sunI: 1.05, hemiS: 0xffe2c4, hemiG: 0x5a6a3a, hemiI: 0.6,
    grass: 0x78ad55, grass2: 0x619445, sand: 0xf1e2bd, rock: 0xb8b2a6, snow: 0xffffff, snowLine: 44, plaza: 0xe8e0cc, water: 0x2f8fc9, waterY: 0,
    base: 4, rough: 26, mount: 330, mBias: 0.02, style: 'temple', trees: { type: 'cypress', n: 560 }, rocks: 260, cars: true, night: false,
    pois: ['Marble Agora', 'Oracle Steps', "Titan's Rest", 'Laurel Grove', 'Ember Forge', 'Siren Shoals', 'Pegasus Peak', 'Golden Stoa', 'Hydra Hollow', 'Lyre Landing', 'Olive Terrace', 'Muse Market', 'Comet Columns', 'Sunrise Shrine', 'Amber Amphitheater'],
  },
  dune: {
    name: 'Dune Reach', tag: 'Chapter 5 · Desert wastes', swatch: 'linear-gradient(160deg,#f6c27a,#b4612f)', seed: 5505,
    skyTop: 0x6fa6d8, skyHor: 0xf7ddb0, fog: 0xf0d6a8, fogNear: 170, fogFar: 600, sun: 0xfff0cf, sunI: 1.1, hemiS: 0xffe7c4, hemiG: 0x8a6a40, hemiI: 0.6,
    grass: 0xd9b276, grass2: 0xcfa065, sand: 0xe8cc94, rock: 0xb0764a, snow: 0, snowLine: 0, plaza: 0xbfa17a, water: 0x3a9ab8, waterY: -5,
    base: 4, rough: 18, mount: 200, mBias: 0, style: 'desert', trees: { type: 'cactus', n: 380 }, rocks: 300, cars: true, night: false,
    pois: ['Dustbowl Depot', 'Mirage Motel', 'Scorpion Gulch', 'Sunscar Mesa', 'Oasis Outpost', 'Rattlesnake Row', 'Bonepit', 'Sandstorm Silo', 'Cactus Crossing', 'Tumbleweed Town', 'Coyote Camp', 'Rustbucket Ranch', 'Dune Diner', 'Canyon Crossroads', 'Saguaro Springs'],
  },
};
const THEME_ORDER = ['greenvale', 'floodtide', 'neon', 'olympia', 'dune'];
// Map rotation: everyone starts on Greenvale. 30 days after a player's first match the next island opens and
// the previous one closes, in THEME_ORDER, starting over after the last.
// ---------------------------------------------------------------- keybinds
// [action, label, default key]. The game reacts to an action's default key name internally, so touch buttons and
// controllers keep working whatever a player binds; Keys translates the real key or mouse button they press.
const KEY_ACTIONS = [
  ['forward', 'Move forward', 'KeyW'], ['back', 'Move back', 'KeyS'], ['left', 'Move left', 'KeyA'], ['right', 'Move right', 'KeyD'],
  ['jump', 'Jump / leave bus / glider', 'Space'], ['sprint', 'Sprint', 'ShiftLeft'], ['crouch', 'Crouch (hold)', 'AltLeft'],
  ['fire', 'Fire / harvest / build', 'Mouse0'], ['ads', 'Aim / scope (hold)', 'Mouse2'], ['scope', 'Scope in / out (press)', 'KeyV'], ['reload', 'Reload', 'KeyR'], ['use', 'Pick up / open / drive', 'KeyE'],
  ['slot1', 'Harvesting tool', 'Digit1'], ['slot2', 'Slot 2', 'Digit2'], ['slot3', 'Slot 3', 'Digit3'], ['slot4', 'Slot 4', 'Digit4'], ['slot5', 'Slot 5', 'Digit5'], ['slot6', 'Slot 6', 'Digit6'],
  ['build', 'Build mode on / off', 'KeyQ'], ['wall', 'Build wall', 'KeyZ'], ['ramp', 'Build ramp', 'KeyX'], ['floor', 'Build floor', 'KeyC'], ['cone', 'Build cone (roof)', 'KeyF'], ['material', 'Switch material', 'KeyG'],
  ['map', 'Full map', 'KeyM'], ['inventory', 'Inventory: items, stats, ammo and materials', 'Tab'], ['drop', 'Drop held item', 'KeyY'],
  ['talk', 'Team voice: push to talk (hold)', 'KeyT'], ['ability', 'Weapon ability (Shadow Shroud)', 'KeyH'], ['fly', 'Fly (Redline)', 'KeyB'], ['emote', 'Hip Hop emote', 'KeyJ'],
];
const KEY_DEF = Object.fromEntries(KEY_ACTIONS.map(k => [k[0], k[2]]));
const Keys = {
  get(act) { const k = Profile.d.keys && Profile.d.keys[act]; return typeof k === 'string' && k ? k : KEY_DEF[act]; },
  token(act) { return KEY_DEF[act]; },
  actionsFor(code) { const out = []; for (const [a] of KEY_ACTIONS) { const k = this.get(a); if (k === code || (k === 'ShiftLeft' && code === 'ShiftRight') || (k === 'ControlLeft' && code === 'ControlRight') || (k === 'AltLeft' && code === 'AltRight')) out.push(a); } return out; },
  held(act, keys) { const k = this.get(act); return !!(keys[k] || (k === 'ShiftLeft' && keys.ShiftRight) || (k === 'ControlLeft' && keys.ControlRight) || (k === 'AltLeft' && keys.AltRight)); },
  bound(code) { return this.actionsFor(code).length > 0; },
  // swap with whatever already used that key, so every action always has a key
  set(act, code) {
    const d = Profile.d; if (!d.keys || typeof d.keys !== 'object') d.keys = {};
    const old = this.get(act); for (const [a] of KEY_ACTIONS) if (a !== act && this.get(a) === code) d.keys[a] = old;
    d.keys[act] = code; Profile.save();
  },
  reset() { Profile.d.keys = {}; Profile.save(); },
  name(code) {
    if (!code) return '—';
    const M = { Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', MetaLeft: 'Search', CapsLock: 'Caps Lock', Tab: 'Tab', Enter: 'Enter', Backspace: 'Backspace', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/' };
    if (M[code]) return M[code];
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    if (/^Digit\d$/.test(code)) return code.slice(5);
    if (/^Numpad/.test(code)) return 'Num ' + code.slice(6);
    return code.replace(/([a-z])([A-Z])/g, '$1 $2');
  },
  of(act) { return this.name(this.get(act)); },
};
// at or below this much health a player drops and crawls until a Med-Kit gets them back up
const CRAWL_HP = 25;
const GLIDER_AUTO = 65;   // metres above the ground where the glider opens on its own (was 34)
const MAP_DAYS = 30, DAY_MS = 86400000;
const MapRotation = {
  start() { const f = Profile.d.firstPlay; return Number.isFinite(f) && f > 0 ? f : 0; },
  index(now = Date.now()) { const f = this.start(); return f ? Math.floor(Math.max(0, now - f) / (MAP_DAYS * DAY_MS)) % THEME_ORDER.length : 0; },
  current() { return THEME_ORDER[this.index()]; },
  next() { return THEME_ORDER[(this.index() + 1) % THEME_ORDER.length]; },
  msLeft(now = Date.now()) { const f = this.start(); if (!f) return MAP_DAYS * DAY_MS; const p = MAP_DAYS * DAY_MS; return p - (Math.max(0, now - f) % p); },
  left() { const ms = this.msLeft(), d = Math.floor(ms / DAY_MS); if (d >= 1) return d + (d === 1 ? ' day' : ' days'); const h = Math.max(1, Math.ceil(ms / 3600000)); return h + (h === 1 ? ' hour' : ' hours'); },
  began() { if (!this.start()) { Profile.d.firstPlay = Date.now(); Profile.save(); } },
};

const STYLES = {
  town: { walls: [0xe8e0cf, 0xcfd9e3, 0xf2d9a6, 0xd9c1ad, 0xc4dcbc], roofs: [0xb5483a, 0x3e6fb0, 0x56565e, 0x7a4b2a], found: 0x9a948a, mat: 'wood' },
  flood: { walls: [0xf0eee6, 0xa9d6e5, 0xf4c9a8, 0xd8e8c8], roofs: [0x2c7da0, 0xe07a5f, 0x3d405b], found: 0x6b5a46, mat: 'wood' },
  city: { walls: [0x2a2f45, 0x34304f, 0x1f2a3a, 0x3b3550], roofs: [0x15151f, 0x222233], found: 0x2b2b38, mat: 'metal', neon: [0xff2fd0, 0x2fe7ff, 0xffe14a, 0x7cff4f] },
  temple: { walls: [0xf1ede4, 0xe9e3d6, 0xf6f1e8], roofs: [0xd8a82a, 0xc0603a, 0x2f5fa8], found: 0xcfc8b8, mat: 'brick', columns: true },
  desert: { walls: [0xd9a86c, 0xe3b98a, 0xc98f5a, 0xeed2a8], roofs: [0xb07040, 0x8f5a35, 0xd9a86c], found: 0xa77b52, mat: 'brick' },
};

// ---------------------------------------------------------------- cosmetics (all original, all purely visual)
const COS = {
  outfit: [
    { id: 'rae', build: 'average', hair: 0x1a120c, name: 'Rookie Rae', r: 0, shirt: 0xe85d75, pants: 0x2c3e66, skin: 0x8d5a3b, sleeve: 0xf3f3f3, hat: 'bun', hatC: 0x2b1a12 },
    { id: 'ranger', build: 'average', hair: 0x5a3a1a, name: 'Rookie Ranger', r: 0, shirt: 0x2fa3a0, pants: 0x5b4a3a, skin: 0xe0b48c, sleeve: 0x2fa3a0, hat: 'cap', hatC: 0xff8a3d, badge: 0xff8a3d },
    { id: 'moss', build: 'heavy', hair: 0x3f6a2a, name: 'Moss Golem', r: 1, shirt: 0x4f7a3a, pants: 0x3e2f22, skin: 0x6f9a4c, sleeve: 0x4f7a3a, hat: 'leaves', hatC: 0x8bc34a, unlock: 'tier:3' },
    { id: 'comet', build: 'average', hair: 0x6a4a2a, name: 'Comet Cadet', r: 2, shirt: 0xeeeeee, pants: 0xdddddd, skin: 0xf0c9a0, sleeve: 0xff7a2a, hat: 'helmet', hatC: 0xf4f4f4, unlock: 'tier:6' },
    { id: 'siren', build: 'slim', hair: 0x2be3ff, name: 'Circuit Siren', r: 2, shirt: 0x1b1b3a, pants: 0x2be3ff, skin: 0xc9a0ff, sleeve: 0xff2fd0, hat: 'antenna', hatC: 0x2be3ff, unlock: 'tier:10' },
    { id: 'toast', build: 'average', name: 'Sir Toastworth', r: 3, shirt: 0xc98a3c, pants: 0x6b4a2b, skin: 0xf2d29b, sleeve: 0xc98a3c, hat: 'toast', hatC: 0xb06a2a, head: [1.7, 1.55, 0.5], unlock: 'tier:14' },
    // chest find only: a 1 in 1,000 roll on any chest you open, once per player (never sold, no code, not on the Pass)
    // rockstar in black and red: his black horns over black dreads with red-dyed tips, black long-sleeve with a red winged
    // emblem and red sleeve stripes, black jeans with a red side stripe, silver chain with a red star, I AM MUSIC in white on the back
    { id: 'nightwarden', build: 'slim', name: 'Play Carti', r: 5, shirt: 0x131317, pants: 0x141418, skin: 0x6a4330, sleeve: 0x131317, hair: 0x0c0b0d,
      hat: 'dreads', hatC: 0x0c0b0d, tip: 0xd0142c, tipCut: [17, 18], hairSeed: 9090, horns: 0x17171b, rockstar: 0xd0142c, chain: 'star', back: 'I AM MUSIC', backFill: '#ffffff', backEdge: '#0c0b0d', personal: true, unlock: 'chest' },
    { id: 'tycoon', build: 'heavy', hair: 0x1a1a1a, name: 'Gilt Tycoon', r: 4, shirt: 0xd4a72c, pants: 0xd4a72c, skin: 0xe8c06a, sleeve: 0x1a1a1a, hat: 'tophat', hatC: 0x1a1a1a, unlock: 'tier:25' },
    { id: 'stormborn', build: 'average', hair: 0x0e0e10, name: 'Pluma Peso', r: 4, shirt: 0x141416, pants: 0x17181d, skin: 0xf1cdb0, sleeve: 0x141416, hat: 'none', hoodie: true, jeans: true, shiesty: 0x0e0e10, sneakers: 0xf6f6f4, stripes: 0xe6e8ee, unlock: 'tier:30' },
    { id: 'nova', build: 'average', name: 'Juice Earth', r: 4, shirt: 0xf3f2ee, pants: 0xe8731e, skin: 0x70482f, sleeve: 0xf3f2ee,
      hat: 'dreads', hatC: 0x110c0a, tip: 0xb8792e, knot: true, limitedSeason: 0, collar: true, cargo: true, chain: true, beard: true, shoes: 0x6b4423, boots: true, back: '999', chestLogo: '999', personal: true, unlock: 'shop', price: 5000 },
    // Juice Earth's detailed body in a stage outfit: black sequined jacket over a silver sequined shirt, one white
    // sequined glove, black trousers, white socks and black loafers (the colours are swapped on the model in src/79c_juicemodel.js)
    { id: 'moonwalk', build: 'average', name: 'The Moonwalker', r: 4, shirt: 0xc4c8d0, pants: 0x121215, skin: 0xac7654, sleeve: 0x141418, jacket: 0x141418,
      hat: 'afro', afroSize: 0.7, hairSeed: 1979, hatC: 0x0c0a09, collar: true, shoes: 0x0c0c0e, personal: true, unlock: 'shop', price: 3500, music: true },
    // Redline, the dev skin: only for the people making FortDay (unlock 'dev', src/79h_redline.js). A detailed body of his own in
    // one black skintight suit with red zig-zags, a red lightning bolt, a red visor and red high-tops, moving with his own animations
    { id: 'redline', build: 'muscular', name: 'Redline', r: 5, shirt: 0x151518, pants: 0x151518, skin: 0x151518, sleeve: 0x151518, hair: 0x151518, hat: 'none', shoes: 0xd8122a, personal: true, unlock: 'dev' },
    { id: 'tripy', build: 'slim', name: 'Tripy Red', r: 4, shirt: 0x161618, pants: 0x18181c, skin: 0x8a5a3c, sleeve: 0x161618, hair: 0x6a0c10,
      hat: 'dreads', hatC: 0x6a0c10, tip: 0xff2a2a, hairSeed: 777, hoodie: true, cargo: true, shades: 0x0c0c0e, faceTats: true, drip: 0xe0142a, personal: true, unlock: 'shop', price: 1500 },
    { id: 'uzi', build: 'slim', name: 'Lil Uzi', r: 4, shirt: 0xff4fa8, jacket: 0x141418, pants: 0x121216, skin: 0x7a4a30, sleeve: 0x141418, hair: 0x141010, shoes: 0xf2f2f2,
      hat: 'spikes', hatC: 0x141010, tip: 0x1c1616, spikeScale: 0.55, hairSeed: 1212, leather: true, studBelt: true, earring: true, baggy: true, faceTats: 'uzi', personal: true, unlock: 'shop', price: 1500 },
    { id: 'headliner', build: 'muscular', name: 'Headliner', r: 4, shirt: 0x1a1426, pants: 0x101018, skin: 0xc68a5e, sleeve: 0xffd84a, hair: 0x2a1a10, hat: 'headphones', hatC: 0xff3fa6,
      jacket: 0xffd84a, leather: true, studBelt: true, unlock: 'shop', price: 1500, music: true },
    { id: 'week', build: 'slim', name: 'The Week', r: 4, shirt: 0x17171c, pants: 0x17171c, skin: 0x6e4630, sleeve: 0x17171c, hair: 0x0e0b0a, shoes: 0x0c0c0e,
      hat: 'afro', afroSize: 0.8, lineup: true, hatC: 0x0e0b0a, suit: true, tieC: 0xb3121e, mustache: true, shades: 0x0a0a0c, personal: true, unlock: 'shop', price: 1500 },
    // retro showman: black fedora with a gold band, black silk shirt printed with gold moons and stars, gold moon chain
    { id: 'bruno', build: 'slim', name: 'Bruno Moon', r: 4, shirt: 0x16141d, pants: 0xefe6d2, skin: 0xb07a52, sleeve: 0x16141d, hair: 0x15100c, shoes: 0xf4f4f2, sneakers: 0xf6f6f4,
      hat: 'fedora', hatC: 0x17171c, band: 0xd4a72c, print: 0xd8b04a, chain: 'gold', shades: 0x0b0b0e, mustache: true, back: 'MOON', backFill: '#d8b04a', backEdge: '#16141d', personal: true, unlock: 'shop', price: 1500, music: true },
    // a masked special-forces soldier in green camouflage on a detailed body of his own (src/79m_operator.js); far away a plain camo body
    { id: 'operator', build: 'muscular', name: 'Night Operator', r: 4, shirt: 0x4b5a3a, pants: 0x46523a, skin: 0x262624, sleeve: 0x4b5a3a, shoes: 0x7a6040, hat: 'helmet', hatC: 0x46503a, personal: true, unlock: 'shop', price: 1500 },
    // a big round white rabbit with long ears, on a detailed body of its own (src/79f_bunnymodel.js); far away a plain white heavy body
    { id: 'bigbun', build: 'heavy', name: 'BIG CHUNGUS', r: 4, shirt: 0xf2f1ee, pants: 0xf2f1ee, skin: 0xf2e4e2, sleeve: 0xf2f1ee, shoes: 0xf2f1ee, hat: 'none', personal: true, unlock: 'shop', price: 2000 },
  ],
  backpack: [
    { id: 'none', name: 'No Backpack', r: 0 },
    { id: 'ruck', name: 'Trail Rucksack', r: 0, c: 0x6b5a3a },
    { id: 'tank', name: 'Jet Tank', r: 1, c: 0x9aa4b0, unlock: 'tier:4' },
    { id: 'shell', name: 'Turtle Shell', r: 2, c: 0x3f8a4a, unlock: 'tier:13' },
    { id: 'crate', name: 'Loot Crate', r: 3, c: 0xd9a521, unlock: 'tier:24' },
    { id: 'boombox', name: 'Boombox', r: 3, c: 0x2a2a32, unlock: 'shop', price: 1000, music: true },
  ],
  pickaxe: [
    { id: 'pick', name: 'Standard Pick', r: 0, c: 0x9aa4b0 },
    { id: 'wrench', name: 'Big Wrench', r: 1, c: 0xc0392b, unlock: 'tier:8' },
    { id: 'baguette', name: 'Le Baguette', r: 2, c: 0xd9a35b, unlock: 'tier:17' },
    { id: 'crystal', name: 'Crystal Cleaver', r: 3, c: 0x2fe0d0, unlock: 'tier:23' },
    { id: 'axe', name: 'Electric Axe', r: 4, c: 0xd8202e, unlock: 'shop', price: 1200, music: true },
    { id: 'treeaxe', name: "Santa's Tree Axe", r: 3, c: 0xc8202e, unlock: 'shop', price: 800 },   // the uploaded hatchet (src/34j_treeaxe.js), in the Item Shop all year
  ],
  glider: [
    { id: 'sail', name: 'Sky Sail', r: 0, c: 0x3aa8ff },
    { id: 'kite', name: 'Storm Kite', r: 2, c: 0x8b3dff, unlock: 'tier:9' },
    { id: 'gold', name: 'Golden Wing', r: 4, c: 0xffc93d, unlock: 'tier:20' },
    { id: 'vinyl', name: 'Vinyl Glider', r: 3, c: 0x141418, unlock: 'shop', price: 1000, music: true },
    { id: 'umbrella', name: 'Champion Umbrella', r: 5, c: 0xffffff, unlock: 'win' },
  ],
  wrap: [
    { id: 'none', name: 'Factory Finish', r: 0, c: 0x3a3a42 },
    { id: 'carbon', name: 'Carbon Weave', r: 1, c: 0x1c1c1f, unlock: 'tier:2' },
    { id: 'lava', name: 'Lava Flow', r: 2, c: 0xe8481a, unlock: 'tier:12' },
    { id: 'galaxy', name: 'Deep Galaxy', r: 3, c: 0x5a32d6, unlock: 'tier:22' },
    { id: 'chrome', name: 'Liquid Chrome', r: 4, c: 0xdfe6ee, unlock: 'tier:27' },
    { id: 'eq', name: 'Equalizer', r: 3, c: 0x1c1030, unlock: 'shop', price: 800, music: true },
  ],
  car: [
    { id: 'street', name: 'Street Coupe', r: 0 },
    { id: 'midnight', name: 'Good Riddance Car', r: 5, unlock: 'shop', price: 1500, premium: true },
    { id: 'limo', name: 'Stretch Limo', r: 5, unlock: 'shop', price: 2500, premium: true },
  ],
  emote: [
    { id: 'groove', name: 'Groove', r: 0 },
    { id: 'robot', name: 'Robo Bop', r: 1, unlock: 'tier:5' },
    { id: 'jacks', name: 'Jumping Jacks', r: 2, unlock: 'tier:16' },
    { id: 'wave', name: 'Big Wave', r: 3, unlock: 'tier:28' },
    { id: 'airguitar', name: 'Air Guitar', r: 3, unlock: 'shop', price: 600, music: true },
    { id: 'micdrop', name: 'Mic Drop', r: 2, unlock: 'shop', price: 500, music: true },
    { id: 'spin', name: 'Spin Cycle', r: 1, unlock: 'tier:7' },
    { id: 'bounce', name: 'Bass Bounce', r: 2, unlock: 'shop', price: 500, music: true },
    { id: 'headbang', name: 'Headbanger', r: 2, unlock: 'shop', price: 500, music: true },
    { id: 'flex', name: 'Big Flex', r: 3, unlock: 'shop', price: 800 },
    { id: 'slowmo', name: 'Slow Motion', r: 3, unlock: 'shop', price: 800 },
    { id: 'tornado', name: 'Tornado', r: 4, unlock: 'shop', price: 1200 },
    { id: 'spitbars', name: 'Spit Bars', r: 3, unlock: 'shop', price: 800, music: true },
    { id: 'hiphop', name: 'Hip Hop', r: 2 },   // the only emote in the game: J for everyone (src/79n_mixclips.js)
  ],
};
const COS_CATS = [['outfit', 'Skins'], ['backpack', 'Back Bling'], ['pickaxe', 'Harvest Tool'], ['glider', 'Glider'], ['wrap', 'Weapon Wrap'], ['car', 'Car']];   // no Emote: emotes are taken out of the game (they stay listed in COS.emote, unused)
for (const [cat] of COS_CATS) for (const c of COS[cat]) c.cat = cat;
for (const c of COS.emote) c.cat = 'emote';
const RARITY_PRICE = [0, 400, 800, 1200, 1500, 2500, 2000];
// Skin codes: each unlocks one skin (or the Battle Pass, or adds FortBux once per player: 'bux:<amount>'). Only a hash of each code is stored here, so the codes cannot be read from the page.
const SKIN_CODES = {"19902829705e941ce714cf7cc7c9157bc57d7f0859c1462635fd66fe6c793528": "outfit:grinch", "e4f342835a9dbc919f07e6cfc91805975b1979ac0b6c8bb7274741c6ba9c91d2": "outfit:santa", "da3864794584fd9e740ac6cbf8fd6b06099e31df4b0635212e96c26bfc6b055b": "outfit:santaslave", "fc3dffd337049df455be317a16e4dcba2a03b625b923f29b374d9f471fb0bb20": "bux:1000", "b988f760c06661598b2306f9190cf3e2b49eede966a437b893f9cec8b7da4e94": "outfit:moss", "c9f8ccf00415edf51af71a754d7ff028524b44e8460a6b3ae71782999a660226": "outfit:comet", "6c20490c4a51a9daf0e4a506051bbef481b69064ad73f1dc55c730b4ab67669c": "outfit:siren", "0482d235e2b487cb4bd726f72f61f4bccaf818d6490108418b5bb454e75286a0": "outfit:toast", "d29e86b0e73b5f53bad9eef6e3cac179a1b954cceca8fab647db777288b95123": "outfit:nightwarden", "d415b6c930bf893cab24401df88e72dc4ef49125a8d35fdbb3d22dc5145ba25e": "outfit:tycoon", "b24e8cb0fb398c0acc64c00a5f55ae9b9277e60bb507b1d55388c2a1b5be067b": "outfit:stormborn", "a45886e085b42acdb18940bc409c2d3ba927f3cebcd7f6ad8120cca9a917c400": "outfit:headliner", "7fb23ee2720fbf9744db86140a291c9da1d319b81592f0d64691b2490c78bd26": "outfit:nova", "768389476f280ee7e04103893784363c1d8311b1a1ef76ec7c9c8b6d9125123c": "outfit:tripy", "b6f82df325a16d8401efe178553f6f17bdd69e8c5a82e7dcfb9f41f699165f30": "outfit:uzi", "e9baf6540e4d5eda6e4c4c2b68fd2fe8b2d5c7a6578b203ce98be105e8b03812": "outfit:week", "c907d9f07f41c71149f205303f5622819a6f43976b44d5dd421273e606371b68": "pass:0", "291912e12ef30a4b3401e7cb8887c1ea700d09f630132fff575fd2aeb0ee6c4b": "pass:1", "9b0da9c9785a3074db00a30e5f234bce17a5a848c9ae513467461d6bce7eaeff": "pass:2", "7b5073b681f6200f743b65ec53942f4504fe5c9c6ffe84ebe79348d9b1eae9e9": "pass:3", "cb55869d673af61bf155e943966c9b3695fc53b7116e0eda4024bc599ad00ef6": "pass:4", "04fac98027fa41f081eb18e0d30ff1f05d618c75341622b07f5b2add48272005": "pass:5"};
async function redeemCode(raw) {
  const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 8) return { err: 'Type the whole code, like ABCD-EFGH-JKLM.' };
  if (!window.crypto || !crypto.subtle) return { err: 'This browser cannot check codes. Try Chrome, Edge, Firefox or Safari.' };
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('fortday:' + code));
  const hex = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join(''), hit = SKIN_CODES[hex];
  if (!hit) return { err: 'That code does not work. Check the letters and try again.' };
  if (hit.startsWith('bux:')) {   // a FortBux code: adds that many FortBux, once per player
    const used = Profile.d.usedCodes || (Profile.d.usedCodes = {});
    if (used[hex]) return { err: 'You already used that code.' };
    const n = +hit.slice(4); used[hex] = true; Profile.d.coins += n; Profile.save(); return { bux: n };
  }
  if (hit.startsWith('pass:')) {   // a Battle Pass code (the $1 option): only for the season it was made for
    const sid = +hit.slice(5);
    if (sid < Season.id()) return { err: 'That Battle Pass code was for an earlier season.' };
    if (sid > Season.id()) return { err: 'That Battle Pass code is for ' + Season.name(sid) + '. Use it when that season starts.' };
    if (Profile.hasPass()) return { pass: true, had: true };
    Profile.d.passSeason = sid; Profile.d.rp = Math.max(Profile.d.rp, Profile.passFloor()); Profile.save(); return { pass: true };
  }
  const [cat, id] = hit.split(':'), it = cosById(cat, id); if (!it) return { err: 'That code does not work.' };
  if (it.unlock === 'chest' && !Profile.owns(it)) return { err: it.name + ' can only be found in chests now (1 in 1,000).' };
  const had = Profile.owns(it); Profile.d.owned[cat + ':' + id] = true; Profile.d.eq[cat] = id; Profile.save();
  return { it, had };
}
function itemPrice(c) { return c.price || RARITY_PRICE[c.r] || 0; }
const COIN = 'FortBux';
const PASS_TIERS = 30, XP_PER_TIER = 5000, XP_PER_LEVEL = 50000, DAILY_XP = 500, LEVEL_COINS = 50, MATCH_COINS_MAX = 100, PASS_PRICE = 5000, PASS_USD = '$1',
  // the $1 checkout page (e.g. a Stripe Payment Link). After paying it should send the buyer back to
  // https://ejpeakin.github.io/FortDay/?bp=<this season's checkout code>, which unlocks the pass automatically.
  PASS_PAY_URL = '', PASS_RANK = 4 /* Diamond */, TICKET_CHANCE = 1 / 10000, CHEST_SKIN = 'nightwarden', CHEST_SKIN_CHANCE = 1 / 1000;
// ---------------------------------------------------------------- seasons: 30 days each, the first is Music Festival 2026
// a new season starts on the 1st of every month (the player's own clock); Season 1 is November 2026 (it began on the 16th)
const SEASON_START = { y: 2026, m: 10 }, SEASON_NAMES = ['Music Festival 2026'];
const Season = {
  id(now = new Date()) { return Math.max(0, (now.getFullYear() - SEASON_START.y) * 12 + now.getMonth() - SEASON_START.m); },
  name(id = this.id()) { return SEASON_NAMES[id] || 'Season ' + (id + 1); },
  endsAt(id = this.id()) { return new Date(SEASON_START.y, SEASON_START.m + id + 1, 1).getTime(); },   // midnight on the 1st of the next month
  daysLeft() { return Math.max(0, Math.ceil((this.endsAt() - Date.now()) / 864e5)); },
};
// FortBux for a good Battle Royale: better finishes and eliminations pay more, and the higher your rank the
// bigger the multiplier (Bronze x1 ... Diamond x2 ... Legend x2.5). Never more than MATCH_COINS_MAX in one match.
const RANK_COIN_MULT = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5];
function matchCoins(place, teams, kills, rankI) {
  if (!place) return { coins: 0, base: 0, mult: 1, capped: false };
  const f = place / Math.max(1, teams);
  const base = (place === 1 ? 40 : f <= 0.05 ? 20 : f <= 0.1 ? 12 : f <= 0.25 ? 6 : 0) + Math.min(10, kills || 0) * 2;
  const mult = RANK_COIN_MULT[rankI] || 1, raw = Math.round(base * mult);
  return { coins: Math.min(MATCH_COINS_MAX, raw), base, mult, capped: raw > MATCH_COINS_MAX };
}
// ranked points for one Battle Royale: top finishes gain, the bottom half loses more the worse you place,
// and higher ranks lose more for a bad game. Each elimination is +10.
function rankPoints(place, teams, kills, rankI) {
  const f = place / Math.max(1, teams);
  let rp = place === 1 ? 120 : f <= 0.05 ? 60 : f <= 0.1 ? 35 : f <= 0.25 ? 10 : f <= 0.5 ? -30 : f <= 0.75 ? -50 : -75;
  if (rp < 0) rp = Math.round(rp * (1 + (rankI || 0) * 0.15));
  return rp + (kills || 0) * 10;
}
const RANKS = [['Bronze', 0], ['Silver', 300], ['Gold', 700], ['Platinum', 1200], ['Diamond', 1800], ['Apex', 2600], ['Legend', 3500]];
function cosById(cat, id) { return COS[cat].find(c => c.id === id) || COS[cat][0]; }
function passRewards() {
  const out = {};
  for (const [cat] of COS_CATS) for (const c of COS[cat]) if (c.unlock && c.unlock.startsWith('tier:') && !c.retired) out[+c.unlock.slice(5)] = { cat, item: c };
  return out;
}

// ---------------------------------------------------------------- profile (per-viewer, localStorage)
const Profile = {
  d: {
    xp: 0, wins: 0, matches: 0, kills: 0, top10: 0, chests: 0, rp: 0, umbrella: false, coins: 0, owned: {},
    eq: { outfit: 'rae', body: 'woman', backpack: 'ruck', pickaxe: 'pick', glider: 'sail', wrap: 'none', emote: 'groove', car: 'street' },
    sens: 1, shadows: !IS_TOUCH, mode: 'solo', build: true, theme: 'greenvale', ranked: false, novaGiven: true,
    season: -1, seasonXp: 0, firstBonus: false, thankSeason: -1, ticketSeason: -1, bagSkin: 0, bagTool: 0, bagsFound: 0, passSeason: -1, passPick: -1, skinsPaid: true, keys: {}, gfxV: 2, perf: false,
  },
  load() {
    try {
      const s = localStorage.getItem('stormbreak.v1');
      if (s) { const o = JSON.parse(s); const eq = Object.assign({}, this.d.eq, o.eq || {}); Object.assign(this.d, o); this.d.eq = eq; if (!this.d.owned || typeof this.d.owned !== 'object') this.d.owned = {}; if (!this.d.novaGiven) { this.d.eq.outfit = 'nova'; this.d.novaGiven = true; } if (typeof this.d.coins !== 'number') this.d.coins = 1500;
        // these four skins used to be free: players who already had a save keep them
        // earlier builds could save shadows off or Fast graphics on their own: start everyone from full quality once
        if (o.gfxV !== 2) { this.d.shadows = !IS_TOUCH; this.d.gfx = 'auto'; this.d.gfxV = 2; this.save(); }
        if (typeof this.d.chests !== 'number') this.d.chests = 0;
        // the short-lived Lil Play Carti skin became Play Carti
        if (this.d.owned['outfit:lilcarti']) { delete this.d.owned['outfit:lilcarti']; this.d.owned['outfit:nightwarden'] = true; }
        // El Grinch used to come with his Snowplow: players who have him keep it now that it is sold on its own
        if (this.d.owned['outfit:grinch']) this.d.owned['car:plow'] = true;
        if (this.d.eq.outfit === 'lilcarti') this.d.eq.outfit = this.d.owned['outfit:nightwarden'] ? 'nightwarden' : 'rae';
        if (!o.skinsPaid) { for (const id of ['nova', 'tripy', 'uzi', 'week']) this.d.owned['outfit:' + id] = true; this.d.skinsPaid = true; this.save(); } }
    } catch (e) { /* storage unavailable */ }
  },
  onSave: null,   // set by CloudSave (src/89b_cloudsave.js): signed-in players' progress is also kept on their account
  save() { try { localStorage.setItem('stormbreak.v1', JSON.stringify(this.d)); } catch (e) { /* ignore */ } if (this.onSave) this.onSave(); },
  // season bookkeeping: a new season starts the level track again (earned items stay owned) and ends any ticket
  syncSeason() {
    const d = this.d, id = Season.id();
    if (d.season === id) return;
    if (d.season === -1 && d.xp > 0) {   // profiles from before levels: keep every pass item they had reached
      const old = Math.min(PASS_TIERS, 1 + Math.floor(d.xp / 1000)), rw = passRewards();
      for (let t = 1; t <= old; t++) if (rw[t]) d.owned[rw[t].cat + ':' + rw[t].item.id] = true;
    }
    d.season = id; d.seasonXp = 0;
    for (const [cat] of COS_CATS) if (!this.unlocked(cosById(cat, d.eq[cat]))) d.eq[cat] = COS[cat].find(c => !c.unlock).id;
    if (!d.eq.body) d.eq.body = 'woman';
    this.save();
  },
  ticket() { return this.d.ticketSeason === Season.id(); },
  // the first time you open FortDay each day: +DAILY_XP (returns what addXp gave, or null if already collected today)
  today() { const t = new Date(); return t.getFullYear() * 10000 + (t.getMonth() + 1) * 100 + t.getDate(); },
  daily() { const d = this.d, k = this.today(); if (!(k > (d.lastDaily || 0))) return null; d.lastDaily = k; const lv = this.addXp(DAILY_XP); this.save(); return lv; },
  tier() { return 1 + Math.floor(this.d.seasonXp / XP_PER_LEVEL); },
  // add XP; every level gained pays FortBux and makes that level's pass item yours for good
  addXp(n) {
    const d = this.d, l0 = this.tier(); d.xp += n; d.seasonXp += n; const l1 = this.tier(), got = [];
    if (l1 > l0) { d.coins += (l1 - l0) * LEVEL_COINS; const rw = passRewards(); for (let t = l0 + 1; t <= l1; t++) if (rw[t]) { d.owned[rw[t].cat + ':' + rw[t].item.id] = true; got.push(rw[t].item); } }
    return { l0, l1, coins: (l1 - l0) * LEVEL_COINS, got };
  },
  owns(item) { return !!(this.d.owned[item.cat + ':' + item.id] || (item.cat === 'car' && this.d.owned[item.id])); },
  unlocked(item) {
    const u = item.unlock; if (!u) return true;
    if (this.owns(item)) return true;
    if (item.retired) return false;   // a retired skin: only the players who already had it
    if (u === 'chest') return false;   // only by finding it in a chest
    if (u === 'dev') return false;   // a dev skin: only the owner's and admin accounts get it (DevSkins.grant, src/79h_redline.js)
    if (this.ticket()) return true;   // Music Concert Ticket: the whole shop for the rest of the season
    if (u === 'win') return !!this.d.umbrella;
    if (u === 'shop') return !!this.d.owned[item.id];
    if (u.startsWith('tier:')) return this.tier() >= +u.slice(5);
    if (u.startsWith('with:')) { const [c, i] = u.slice(5).split(':'), w = cosById(c, i); return !!w && this.unlocked(w); }   // comes with another item (El Grinch's Snowplow with El Grinch)
    return true;
  },
  rankIdx() { let i = 0; for (let k = 0; k < RANKS.length; k++) if (this.d.rp >= RANKS[k][1]) i = k; return this.hasPass() ? Math.max(i, PASS_RANK) : i; },
  // Battle Pass: bought with FortBux for one season. Diamond rank right away (and never below it that season),
  // so good matches pay more FortBux, plus one free Shop skin of your choice each season you have it.
  hasPass() { return this.d.passSeason === Season.id(); },
  passPickLeft() { return this.hasPass() && this.d.passPick !== Season.id(); },
  passFloor() { return this.hasPass() ? RANKS[PASS_RANK][1] : 0; },
  buyPass() {
    const d = this.d; if (this.hasPass()) return { had: true };
    if (d.coins < PASS_PRICE) return { err: 'You need ' + (PASS_PRICE - d.coins).toLocaleString() + ' more ' + COIN + ' for the Battle Pass.' };
    d.coins -= PASS_PRICE; d.passSeason = Season.id(); d.rp = Math.max(d.rp, this.passFloor()); this.save(); return { ok: true };
  },
  // once per save, when skins were retired: Pass skins this player had already reached become theirs for good
  keepRetired() {
    const d = this.d; if (d.retiredKept) return;
    for (const c of COS.outfit) if (c.retired && c.unlock && c.unlock.startsWith('tier:') && this.tier() >= +c.unlock.slice(5)) d.owned['outfit:' + c.id] = true;
    d.retiredKept = true; this.save();
  },
  canClaim(it) { return !!it && this.passPickLeft() && it.cat === 'outfit' && it.unlock !== 'chest' && !it.retired && !this.owns(it) && !!it.unlock; },
  claimPassSkin(it) {
    if (!this.canClaim(it)) return false;
    const d = this.d; d.owned['outfit:' + it.id] = true; d.eq.outfit = it.id; d.passPick = Season.id(); this.save(); return true;
  },
};
Profile.fresh = JSON.parse(JSON.stringify(Profile.d)); Profile.defEq = Profile.fresh.eq;   // a brand-new player's save (CloudSave uses it)
Profile.load(); Profile.syncSeason();
if (IS_CHROMEBOOK && !Profile.d.perfChosen && !Profile.d.perf) { Profile.d.perf = true; Profile.save(); }

// ---------------------------------------------------------------- audio (synthesised, starts after first click)
const Sfx = {
  ctx: null, out: null, nb: null, live: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      this.ctx = new C(); this.out = this.ctx.createGain(); this.out.gain.value = 0.42; this.out.connect(this.ctx.destination);
      const n = this.ctx.sampleRate; const b = this.ctx.createBuffer(1, n, n); const d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.nb = b;
      if (typeof SFX_SIDEARM_MP3 !== 'undefined') { this.clip('sidearm', SFX_SIDEARM_MP3, 0); this.clip('rpg', SFX_RPG_MP3, 0); this.clip('auto', SFX_AUTO_MP3, 0); }   // decode the recorded shots now, ready for the first one
    } catch (e) { this.ctx = null; }
  },
  vol(x, y, z) {
    if (x === undefined || !camera) return 1;
    const dx = camera.position.x - x, dy = camera.position.y - y, dz = camera.position.z - z;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz); return d > 240 ? 0 : 1 / (1 + d / 16);
  },
  noise(dur, freq, q, vol, type = 'bandpass') {
    const c = this.ctx; if (!c || vol < 0.01 || this.live > 18) return;
    this.live++; const t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.nb;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.03);
    s.onended = () => { this.live--; };
  },
  tone(freq, dur, type = 'sine', vol = 0.2, slide = 0, delay = 0) {
    const c = this.ctx; if (!c || vol < 0.01 || this.live > 18) return;
    this.live++; const t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + 0.03); o.onended = () => { this.live--; };
  },
  // recorded sounds (base64 MP3 in src/10b_sfxdata.js): decoded once on first use; until then the made-up sound plays
  bufs: {},
  clip(key, b64, vol, rate = 1) {
    const c = this.ctx; if (!c) return false;
    const b = this.bufs[key];
    if (!b) {
      this.bufs[key] = 'loading';
      try { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        c.decodeAudioData(u.buffer, buf => { this.bufs[key] = buf; }, () => { this.bufs[key] = 'bad'; }); } catch (e) { this.bufs[key] = 'bad'; }
      return false;
    }
    if (typeof b === 'string') return false;   // still decoding (or couldn't be): the caller plays its made-up sound
    if (vol < 0.01 || this.live > 18) return true;
    this.live++; const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
    const g = c.createGain(); g.gain.value = vol; s.connect(g); g.connect(this.out); s.start(); s.onended = () => { this.live--; };
    return true;
  },
  shot(type, x, y, z) {
    const v = this.vol(x, y, z); if (v < 0.02) return;
    if (type === 'rocket' && typeof SFX_RPG_MP3 !== 'undefined' && this.clip('rpg', SFX_RPG_MP3, 0.7 * v, 0.97 + Math.random() * 0.06)) return;   // launch bang and roar
    if (type === 'auto' || type === 'autosmg') { if (typeof SFX_AUTO_MP3 !== 'undefined' && this.clip('auto', SFX_AUTO_MP3, 0.72 * v, (type === 'autosmg' ? 1.1 : 0.98) + Math.random() * 0.06)) return; type = type === 'autosmg' ? 'smg' : 'ar'; }   // automatic fire: a recorded AK shot each bullet (a touch higher for SMGs)
    if (type === 'sidearm') { if (typeof SFX_SIDEARM_MP3 !== 'undefined' && this.clip('sidearm', SFX_SIDEARM_MP3, 0.62 * v, 0.95 + Math.random() * 0.1)) return; type = 'pistol'; }   // the Sidearm's revolver crack
    const P = { pistol: [0.12, 1900, 0.8, 0.45], smg: [0.08, 2300, 0.9, 0.32], ar: [0.14, 1300, 0.7, 0.45], shotgun: [0.32, 650, 0.5, 0.75], sniper: [0.55, 560, 0.4, 0.85], rocket: [0.5, 260, 0.6, 0.6] }[type] || [0.1, 1500, 1, 0.4];
    this.noise(P[0], P[1], P[2], P[3] * v); this.noise(P[0] * 0.7, 140, 1, P[3] * v * 0.7, 'lowpass');
  },
  hit(head) { this.tone(head ? 1500 : 980, 0.07, 'square', head ? 0.12 : 0.08); },
  boom(x, y, z) { const v = this.vol(x, y, z); this.noise(0.9, 120, 0.7, 0.9 * v, 'lowpass'); this.noise(0.4, 600, 0.5, 0.4 * v); },
  build() { this.noise(0.09, 420, 2, 0.35); this.tone(180, 0.08, 'triangle', 0.12); },
  harvest(mat) { const f = mat === 'wood' ? 520 : mat === 'brick' ? 340 : 1400; this.noise(0.08, f, 3, 0.4); },
  pickup() { this.tone(660, 0.08, 'triangle', 0.15); this.tone(990, 0.1, 'triangle', 0.12, 0, 0.06); },
  chest() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.12, 0, i * 0.06)); },
  gulp() { this.tone(300, 0.15, 'sine', 0.2, 300); },
  elim() { this.tone(880, 0.12, 'square', 0.1); this.tone(1320, 0.18, 'square', 0.08, 0, 0.08); },
  horn() { this.tone(330, 0.5, 'sawtooth', 0.12); this.tone(415, 0.5, 'sawtooth', 0.1, 0, 0.02); },
  whale() { this.tone(90, 3.0, 'sine', 0.35, 70); this.tone(140, 2.6, 'sine', 0.2, -40, 0.4); },
  storm() { this.noise(1.2, 220, 0.4, 0.14, 'lowpass'); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.16, 0, i * 0.12)); },
  // Battle Royale win: a rising fanfare, a held major chord and four drum hits
  victory() {
    const N = [523, 659, 784, 1046, 784, 1046, 1318, 1568]; N.forEach((f, i) => this.tone(f, i === N.length - 1 ? 1.1 : 0.2, 'triangle', 0.15, 0, i * 0.11));
    [262, 330, 392, 523].forEach(f => this.tone(f, 1.8, 'sine', 0.07, 0, 0.88));
    [523, 659, 784].forEach(f => this.tone(f * 2, 0.9, 'square', 0.025, 0, 0.88));
    for (let i = 0; i < 4; i++) setTimeout(() => this.noise(0.28, 110, 1, 0.3, 'lowpass'), 880 + i * 230);
  },
};
