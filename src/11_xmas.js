// =====================================================================
//  Christmas Takeover: a looks-only event from December 1 to January 6, by the player's own clock.
//  Nothing here changes how the game plays: no weapon stats, loot, drop rates, spawn spots, collision, AI,
//  boss abilities or controls (one exception: two Exotic Crates in Vaerius's throne room, src/31_castle.js). Each part asks Xmas.live when it is built (the island at the start of every
//  match, the lobby when the page loads), so on January 7 everything is back to its usual look by itself,
//  and the Christmas items players bought stay in their lockers for good.
//  To preview it outside those dates add ?xmas=1 to the page address (?xmas=0 turns it off).
//  The rest of the event: src/34_xmasworld.js (island, chests, guns, bosses, snow) and src/97d_xmaslobby.js (lobby, shop).
// =====================================================================
const Xmas = {
  live: false, _ov: undefined,
  // ?xmas=1 / ?xmas=0 in the page address, for testing
  forced() {
    if (this._ov === undefined) { let v = null; try { const q = new URLSearchParams(location.search).get('xmas'); if (q === '1' || q === '0') v = q === '1'; } catch (e) {} this._ov = v; }
    return this._ov;
  },
  // December 1, 12:00 AM through January 6, 11:59:59 PM, local time
  inWindow(d) { const m = d.getMonth(), day = d.getDate(); return m === 11 || (m === 0 && day <= 6); },
  on(now) { const f = this.forced(); return f != null ? f : this.inWindow(now || new Date()); },
  check() { this.live = this.on(); return this.live; },
  // an item from the Christmas Takeover shop that can't be bought any more (owned ones stay yours)
  gone(it) { return !!(it && it.xmas && !this.live); },

  // ---- the island in snow: same layout, heights, water level and seed; only colours change
  theme(th) {
    if (!this.live) return th;
    const n = th.night;
    return Object.assign({}, th, {
      skyTop: n ? 0x140d3c : 0x5873d0, skyHor: n ? 0x4a3a8c : 0xdcd6f6, fog: n ? 0x2c2660 : 0xd9def4,
      sun: n ? 0xc8b8ff : 0xfff0dc, hemiS: n ? 0x8a7ae0 : 0xdce6ff, hemiG: n ? 0x2a2450 : 0x8a93b8,
      grass: n ? 0xc4cce4 : 0xf1f5fb, grass2: n ? 0xb4bed8 : 0xe2eaf5, sand: n ? 0xb8bccc : 0xe6e8ee, rock: 0x8f97a8,
      snow: 0xffffff, plaza: n ? 0x5a5f78 : 0xc3ccda, water: 0x6fb8e0, xmas: true,
    });
  },
  // the ground colours that come from the island's style (dry grass, dirt, forest floor, roads)
  tc(TC) {
    if (!this.live) return;
    const n = W.theme.night, C = h => new THREE.Color(h);
    TC.dry = C(n ? 0xc8d0e6 : 0xf6f9ff); TC.dirt = C(n ? 0x8a90a8 : 0xc8d0dc); TC.floor = C(n ? 0xaab4d0 : 0xd8e2ee); TC.path = C(n ? 0x4a4e64 : 0xa8b2c4);
  },
  // swap the style's nature colours (grass tufts, bushes, flowers, moss on rocks, clouds) for frosty ones, or put them back
  _nat0: {},
  nat(style) {
    if (!this._nat0[style]) this._nat0[style] = NAT[style];
    const o = this._nat0[style];
    NAT[style] = !this.live ? o : Object.assign({}, o, {
      path: 0xa8b2c4, dirt: 0xc8d0dc, dry: 0xf2f6fc, moss: 0xffffff, tuft: [0xe8eef8, 0xd6e2ef, 0xf6f9fd], bush: [0x2f6a4a, 0x3a7a52, 0x285e42],
      berry: 0xd8202e, flowers: [0xd8202e, 0xffffff, 0xffd84a, 0x2f9a5a], cloud: o.glow ? 0x5a4a8a : 0xeef0fa, motes: 0xffffff,
    });
    return NAT[style];
  },
};
Xmas.check();

// ---- the Christmas Takeover shop: limited items, only on sale while the event is on
const XMAS_CANDY_WRAP = 0xc8102f;
const XMAS_JUICE = { coat: 0xb0121c, cuff: 0x8a0c14, knit: 0x9a9ba0 };
const XMAS_COS = {
  outfit: [
    // Juice Earth's holiday edition: the same detailed body in a long-sleeved red coat over a grey knit sweater (src/79c_juicemodel.js)
    Object.assign({}, COS.outfit.find(c => c.id === 'nova'), { id: 'novax', name: 'Juice Earth: Holiday Edition', shirt: XMAS_JUICE.coat, sleeve: XMAS_JUICE.coat, pants: 0x1d1d20, shoes: 0x121214, limitedSeason: undefined, xmas: true, unlock: 'shop', price: 2000 }),
    { id: 'kringle', build: 'heavy', name: 'Kringle Commander', r: 4, shirt: 0xc8102e, pants: 0xc8102e, skin: 0xf1c9a5, sleeve: 0xc8102e, hair: 0xf2f2f2, hat: 'santa', hatC: 0xc8102e, xbeard: true, boots: true, shoes: 0x141416, xmas: true, unlock: 'shop', price: 1500 },
    { id: 'frosty', build: 'heavy', name: 'Frost Buddy', r: 3, shirt: 0xf4f8ff, pants: 0xeef3fb, skin: 0xf8fbff, sleeve: 0xf4f8ff, hair: 0xf4f8ff, hat: 'snowtop', hatC: 0x17171c, scarf: 0xd8202e, carrot: true, shoes: 0x2a2a30, xmas: true, unlock: 'shop', price: 1200 },
    { id: 'jingle', build: 'slim', name: 'Jingle Elf', r: 3, shirt: 0x1f8a3e, pants: 0xc8102e, skin: 0xf2cfa8, sleeve: 0x1f8a3e, hair: 0x8a4a1e, hat: 'elf', hatC: 0x1f8a3e, elfEars: true, boots: true, shoes: 0x1f6b32, xmas: true, unlock: 'shop', price: 1200 },
    // Santa: the big man himself, with his own detailed body (src/79g_elfmodel.js)
    { id: 'santa', build: 'heavy', name: 'Santa', r: 4, shirt: 0xc8102e, pants: 0xc8102e, skin: 0xf1c9a5, sleeve: 0xc8102e, shoes: 0x141416, hat: 'none', personal: true, xmas: true, unlock: 'shop', price: 2000 },
    // Santa's Slave: a little Christmas elf with his own detailed body (src/79g_elfmodel.js)
    { id: 'santaslave', build: 'slim', name: "Santa's Slave", r: 3, shirt: 0x1f8a3e, pants: 0xc8102e, skin: 0xf2cfa8, sleeve: 0x1f8a3e, shoes: 0x1f6b32, hat: 'none', personal: true, xmas: true, unlock: 'shop', price: 1200 },
    // El Grinch: green, furry, grinning, with his own detailed body (src/79g_elfmodel.js); any car he gets into becomes his Snowplow Pickup
    { id: 'grinch', build: 'slim', name: 'El Grinch', r: 4, shirt: 0x5f9a26, pants: 0x5f9a26, skin: 0x5f9a26, sleeve: 0x5f9a26, shoes: 0x3f6e18, hat: 'none', personal: true, xmas: true, unlock: 'shop', price: 2000, car: 'plow' },
    { id: 'rudy', build: 'average', name: 'Cozy Reindeer', r: 3, shirt: 0xb3161f, pants: 0x2c3e66, skin: 0x8d5a3b, sleeve: 0x1f6b3a, hair: 0x3a2414, hat: 'antlers', hatC: 0x8a5a2b, rednose: true, scarf: 0x1f6b3a, xmas: true, unlock: 'shop', price: 1200 },
  ],
  backpack: [
    { id: 'giftsack', name: 'Christmas Stocking', r: 3, c: 0xc8102e, xmas: true, unlock: 'shop', price: 800 },
    { id: 'gingerbread', name: 'Gingerbread Man', r: 3, c: 0xa8632c, xmas: true, unlock: 'shop', price: 800 },   // a big iced cookie (src/34h_gingerpack.js)
  ],
  pickaxe: [{ id: 'candycane', name: 'Candy Cane Crusher', r: 3, c: 0xd8202e, xmas: true, unlock: 'shop', price: 800 }],
  car: [
    { id: 'sleigh', name: 'Christmas Sleigh', r: 5, xmas: true, unlock: 'shop', price: 2500, premium: true },   // leaves magic dust (src/75b_xmascars.js)
    { id: 'plow', name: "El Grinch's Snowplow", r: 4, xmas: true, unlock: 'with:outfit:grinch', premium: true },   // comes with El Grinch
  ],
  glider: [{ id: 'candywing', name: 'Candy Wing', r: 2, c: 0xd8202e, xmas: true, unlock: 'shop', price: 700 }],
  wrap: [
    { id: 'candy', name: 'Candy Cane', r: 3, c: XMAS_CANDY_WRAP, xmas: true, unlock: 'shop', price: 600 },
    { id: 'evergreen', name: 'Evergreen', r: 2, c: 0x1f6b3a, xmas: true, unlock: 'shop', price: 500 },
  ],
};
for (const cat in XMAS_COS) for (const c of XMAS_COS[cat]) { c.cat = cat; COS[cat].push(c); }

// ---- retired skins: taken out of the game (new ones are being made). Nobody can get them any more (Shop, Pass,
// chests, Christmas shop, Battle Pass pick) and bots don't wear them, but players who already own one keep it forever.
const RETIRED_SKINS = ['ranger', 'moss', 'comet', 'siren', 'toast', 'nightwarden', 'tycoon', 'stormborn', 'nova', 'moonwalk', 'tripy', 'uzi', 'headliner', 'week', 'bruno',
  'novax', 'kringle', 'frosty', 'jingle', 'rudy'];
for (const c of COS.outfit) if (RETIRED_SKINS.includes(c.id)) c.retired = true;

// ---- the Christmas skins' hats and extras, in the same head space as hatModel (src/40_actors.js)
const XmasHats = {
  // the white fur, the bent red cone and the pompom
  santa(add, top, c) {
    const fur = lam(0xf6f6f2), red = lam(c);
    add(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 22), fur, 0, top - 0.02, 0);
    const cone = add(new THREE.ConeGeometry(0.27, 0.42, 18), red, 0, top + 0.19, -0.03); cone.rotation.x = -0.3;
    const tip = add(new THREE.ConeGeometry(0.1, 0.24, 12), red, 0.1, top + 0.33, -0.14); tip.rotation.z = -1.1; tip.rotation.x = -0.3;
    add(new THREE.SphereGeometry(0.075, 12, 10), fur, 0.22, top + 0.27, -0.17);
  },
  elf(add, top, c) {
    add(new THREE.CylinderGeometry(0.29, 0.29, 0.08, 22), lam(0xc8102e), 0, top - 0.02, 0);
    const cone = add(new THREE.ConeGeometry(0.26, 0.6, 18), lam(c), 0, top + 0.28, -0.04); cone.rotation.x = -0.35;
    add(new THREE.SphereGeometry(0.055, 12, 10), new THREE.MeshPhongMaterial({ color: 0xf0c64a, shininess: 90, specular: 0x8a6a20 }), 0, top + 0.53, -0.2);
  },
  antlers(add, top, c) {
    const m = lam(c);
    for (const sx of [-1, 1]) {
      const a = add(new THREE.CylinderGeometry(0.025, 0.035, 0.36, 8), m, sx * 0.15, top + 0.12, -0.02); a.rotation.z = -sx * 0.45;
      for (const [y, ang, len] of [[0.16, 1.0, 0.16], [0.26, 0.4, 0.14], [0.3, 1.3, 0.12]]) { const t = add(new THREE.CylinderGeometry(0.018, 0.022, len, 7), m, sx * (0.15 + Math.sin(0.45) * y), top - 0.02 + y + len * 0.3, -0.02); t.rotation.z = -sx * ang; }
    }
  },
  snowtop(add, top, c, head, o, hs, skn) {
    hatModel(Object.assign({}, o, { hat: 'tophat', _xh: true }), head, hs, skn);   // _xh: the extras are already on
    const leaf = lam(0x1f7a3e), berry = basic(0xd8202e);
    for (const [x, rz] of [[0.18, 0.5], [0.24, -0.4]]) { const l = add(new THREE.SphereGeometry(0.05, 8, 6), leaf, x, top + 0.0, 0.17); l.scale.set(1.4, 0.4, 0.6); l.rotation.z = rz; }
    for (const [x, y] of [[0.2, 0.03], [0.225, 0.0], [0.195, -0.015]]) add(new THREE.SphereGeometry(0.022, 8, 6), berry, x, top + y, 0.2);
  },
  // pieces that go with any hat: scarf, carrot nose, red nose, pointed ears, white beard
  extras(o, add, skin) {
    if (o.scarf) {
      const s = lam(o.scarf), k = lam(new THREE.Color(o.scarf).multiplyScalar(0.8).getHex());
      const ring = add(new THREE.TorusGeometry(0.21, 0.055, 8, 22), s, 0, -0.34, 0.0); ring.rotation.x = Math.PI / 2;
      const tail = add(new THREE.BoxGeometry(0.09, 0.26, 0.04), k, 0.1, -0.47, 0.2); tail.rotation.z = 0.12;
      for (const y of [-0.42, -0.52]) add(new THREE.BoxGeometry(0.095, 0.02, 0.045), lam(0xf6f6f2), 0.105, y, 0.2);
    }
    if (o.carrot) { const n = add(new THREE.ConeGeometry(0.035, 0.2, 10), lam(0xff7a1a), 0, -0.05, 0.31); n.rotation.x = Math.PI / 2; }
    if (o.rednose) add(new THREE.SphereGeometry(0.045, 12, 10), basic(0xff2a2a), 0, -0.04, 0.245);
    if (o.elfEars) for (const sx of [-1, 1]) { const e = add(new THREE.ConeGeometry(0.05, 0.2, 8), lam(skin), sx * 0.29, 0.0, -0.02); e.rotation.z = -sx * 1.15; e.scale.set(1, 1, 0.45); }
    if (o.xbeard) {
      const w = lam(0xf4f4f2);
      for (const [x, y, z, r] of [[0, -0.2, 0.17, 0.13], [-0.13, -0.13, 0.15, 0.1], [0.13, -0.13, 0.15, 0.1], [0, -0.3, 0.13, 0.1], [-0.2, -0.05, 0.08, 0.08], [0.2, -0.05, 0.08, 0.08]]) { const b = add(new THREE.SphereGeometry(r, 12, 10), w, x, y, z); b.scale.set(1, 1, 0.75); }
      for (const sx of [-1, 1]) { const m = add(new THREE.SphereGeometry(0.06, 10, 8), w, sx * 0.06, -0.075, 0.24); m.scale.set(1.3, 0.55, 0.6); }
    }
  },
  // called first by hatModel: true when it drew the hat itself
  build(o, head, hs, skn) {
    const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; head.add(m); return m; };
    const top = 0.25 * hs[1], c = o.hatC;
    this.extras(o, add, o.skin);
    if (o.hat === 'santa') { this.santa(add, top, c); return true; }
    if (o.hat === 'elf') { this.elf(add, top, c); return true; }
    if (o.hat === 'antlers') { this.antlers(add, top, c); return true; }
    if (o.hat === 'snowtop') { this.snowtop(add, top, c, head, o, hs, skn); return true; }
    return false;
  },
};
