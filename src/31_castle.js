// =====================================================================
//  Vaerius's Sanctum: a dark castle on the south side of the island, home of Vaerius and his three henchmen.
//  An outer curtain wall with round corner towers and purple cone roofs, a gatehouse, a courtyard behind
//  the walls, and a tall keep with spires and glowing purple windows. Vaerius waits inside the keep.
//  About 1.5 times the size of a vault. Its walls can't be mined through, like the vaults'.
//  The spot is found without the island's random numbers, so every other place stays where it was.
// =====================================================================
const CASTLE_NAME = "Vaerius's Sanctum";
const CASTLE_A = 20;          // the curtain wall's half width (a vault's is 13)
// at Christmas (src/11_xmas.js) the castle turns icy: pale silver stone, white trim, ice-blue roofs and banners, cyan glow
const CASTLE_ICE = { stone: 0xc9d1db, stone2: 0xaab4c0, trim: 0xeef2f6, floor: 0xb9c2cd, roof: 0x2d8fb4, roof2: 0x23779a, wood: 0x8f99a6, iron: 0x6c7684, banner: 0x1f9cc8, glow: 0x3ee8ff, glow2: 0xb2f6ff };
// Christmas loot: two Exotic Crates in the throne room, every match. Decided by the date in UTC (not the player's own
// clock) so everyone in an online match builds the same chests; ?xmas=1 / ?xmas=0 still force it for testing.
function castleXmasLoot() { const f = Xmas.forced(); if (f != null) return f; const d = new Date(), m = d.getUTCMonth(); return m === 11 || (m === 0 && d.getUTCDate() <= 6); }
const CASTLE_COL = { stone: 0x3d3946, stone2: 0x2f2c37, trim: 0x4a4554, floor: 0x37333f, roof: 0x3b2452, roof2: 0x2c1a3e, wood: 0x4a3324, iron: 0x1b1a20, banner: 0x4a1f73, glow: 0x9b3dff, glow2: 0xc58bff };

// The south side of the island, a little west of the middle; the nearest flat dry land that is clear of the towns.
function castleSpot() {
  const tx = -0.3 * W.R, tz = 0.84 * W.R;
  const ok = (x, z) => {
    const h = rawHeight(x, z); if (h < W.waterY + 1.5 || h > 40) return false;
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; for (const d of [18, 30]) if (rawHeight(x + Math.cos(a) * d, z + Math.sin(a) * d) < W.waterY + 0.8) return false; }
    if (Math.hypot(x, z) > W.R - 34) return false;
    return !W.pois.some(p => Math.hypot(p.x - x, p.z - z) < 92) && !W.vaults.some(p => Math.hypot(p.x - x, p.z - z) < 90);
  };
  for (let r = 0; r <= 320; r += 8) {
    const n = Math.max(1, Math.round(r * TAU / 8));
    for (let k = 0; k < n; k++) {
      const a = Math.PI * 0.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) / n * TAU;   // try straight in toward the middle first, then fan out both ways
      const x = tx - Math.cos(a) * r, z = tz - Math.sin(a) * r;
      if (ok(x, z)) return { x, z, r: 30, h: Math.max(rawHeight(x, z), W.waterY + 2.2), name: CASTLE_NAME, boss: 'vaerius', kind: 'castle' };
    }
  }
  return null;
}

function buildCastle(v, b, eb) {
  const C = Xmas.live ? CASTLE_ICE : CASTLE_COL, A = CASTLE_A, fy = v.h + 0.3, fz = v.z > 0 ? 1 : -1;   // the gate faces the middle of the island
  // local (u across, w back to front: the gate is at w = -A) to world
  const X = u => v.x + u, Z = w => v.z + w * fz;
  const rng = (w0, w1) => { const a = Z(w0), c = Z(w1); return a < c ? [a, c] : [c, a]; };
  const xr = (u0, u1) => u0 < u1 ? [X(u0), X(u1)] : [X(u1), X(u0)];
  const S = (u0, y0, w0, u1, y1, w1, hex, mat) => { const [x0, x1] = xr(u0, u1), [z0, z1] = rng(w0, w1); return solid(b, x0, y0, z0, x1, y1, z1, hex, mat || 'brick'); };
  const D = (u0, y0, w0, u1, y1, w1, hex) => { const [x0, x1] = xr(u0, u1), [z0, z1] = rng(w0, w1); b.box(x0, y0, z0, x1, y1, z1, hex); };
  const G = (u0, y0, w0, u1, y1, w1, hex) => { const [x0, x1] = xr(u0, u1), [z0, z1] = rng(w0, w1); eb.box(x0, y0, z0, x1, y1, z1, hex || C.glow); };
  const block = (u, w, hr, y0, y1) => Grid.add({ minX: X(u) - hr, maxX: X(u) + hr, minZ: Z(w) - hr, maxZ: Z(w) + hr, minY: y0, maxY: y1, kind: 'static', mat: 'brick', tough: true });
  const put = (g, u, y, w, hex) => { g.translate(X(u), y, Z(w)); b.geo(g, hex); g.dispose(); };
  const putE = (g, u, y, w, hex) => { g.translate(X(u), y, Z(w)); eb.geo(g, hex); g.dispose(); };
  // a round tower: stone drum, a wider crown, a dark purple cone roof with a glowing tip, and glowing slit windows
  const tower = (u, w, r, h, roofH) => {
    const y1 = fy + h;
    put(new THREE.CylinderGeometry(r, r * 1.06, h + 3, 14), u, fy - 3 + (h + 3) / 2, w, C.stone);
    put(new THREE.CylinderGeometry(r + 0.45, r + 0.2, 1.1, 14), u, y1 + 0.55, w, C.trim);
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, g = new THREE.BoxGeometry(0.9, 0.9, 0.5); g.rotateY(-a + Math.PI / 2); put(g, u + Math.cos(a) * (r + 0.2), y1 + 1.55, w + Math.sin(a) * (r + 0.2), C.trim); }
    put(new THREE.ConeGeometry(r + 0.8, roofH, 14), u, y1 + 1.1 + roofH / 2, w, C.roof);
    putE(new THREE.SphereGeometry(0.32, 8, 6), u, y1 + 1.1 + roofH + 0.15, w, C.glow2);
    for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + Math.PI / 4, g = new THREE.BoxGeometry(0.42, 1.5, 0.3); g.rotateY(-a + Math.PI / 2); putE(g, u + Math.cos(a) * (r + 0.02), fy + h * 0.62, w + Math.sin(a) * (r + 0.02), C.glow); }
    block(u, w, r * 0.82, fy - 3, y1 + 1.1);
  };
  // a slim spire: drum and a tall cone
  const spire = (u, w, r, y0, h, roofH) => {
    put(new THREE.CylinderGeometry(r, r, h, 10), u, y0 + h / 2, w, C.stone);
    put(new THREE.CylinderGeometry(r + 0.25, r, 0.6, 10), u, y0 + h + 0.3, w, C.trim);
    put(new THREE.ConeGeometry(r + 0.45, roofH, 10), u, y0 + h + 0.6 + roofH / 2, w, C.roof);
    putE(new THREE.SphereGeometry(0.22, 8, 6), u, y0 + h + 0.6 + roofH + 0.1, w, C.glow2);
    block(u, w, r * 0.8, y0, y0 + h + 0.6);
  };
  // battlements along a wall top running across (u) or back to front (w); 'o' is the outer edge
  const merlons = (alongU, f0, f1, at, o, y) => {
    for (let s = f0 + 0.6; s + 1.1 <= f1 + 0.01; s += 2.3) {
      if (alongU) S(s, y, at, s + 1.1, y + 1.2, at + o * 0.7, C.stone2); else S(at, y, s, at + o * 0.7, y + 1.2, s + 1.1, C.stone2);
    }
  };

  // ---- ground: a dark stone floor for the whole castle
  S(-A - 3, fy - 3, -A - 3, A + 3, fy, A + 3, C.floor);
  // ---- the curtain wall (8 m, 2 m thick), a 5 m wide gate in the front
  const WH = 8, T = 2, gw = 2.6, gt = 5.6;
  S(-A, fy, -A, -gw, fy + WH, -A + T, C.stone); S(gw, fy, -A, A, fy + WH, -A + T, C.stone);
  S(-gw, fy + gt, -A, gw, fy + WH, -A + T, C.stone);
  S(-A, fy, A - T, A, fy + WH, A, C.stone);
  S(-A, fy, -A + T, -A + T, fy + WH, A - T, C.stone); S(A - T, fy, -A + T, A, fy + WH, A - T, C.stone);
  // a darker band at the foot and a ledge under the battlements, outside
  for (const [u0, w0, u1, w1] of [[-A - 0.25, -A - 0.25, A + 0.25, -A + 0.1], [-A - 0.25, A - 0.1, A + 0.25, A + 0.25], [-A - 0.25, -A, -A + 0.1, A], [A - 0.1, -A, A + 0.25, A]]) {
    D(u0, fy - 0.5, w0, u1, fy + 1.2, w1, C.stone2); D(u0, fy + WH - 0.5, w0, u1, fy + WH, w1, C.trim);
  }
  merlons(true, -A, -gw - 3.2, -A, 1, fy + WH); merlons(true, gw + 3.2, A, -A, 1, fy + WH);
  merlons(true, -A, A, A - 0.7, 1, fy + WH);
  merlons(false, -A + 3.4, A - 3.4, -A, 1, fy + WH); merlons(false, -A + 3.4, A - 3.4, A - 0.7, 1, fy + WH);
  // a stair up to the wall walk, along the inside of the left wall
  { const [z0, z1] = rng(2, 16), up = fz > 0 ? 3 : 2; addRamp(b, X(-A + T), z0, X(-A + T + 2.6), z1, fy, WH, up, C.stone2, 'brick'); }
  // round towers at the four corners
  for (const su of [-1, 1]) for (const sw of [-1, 1]) tower(su * A, sw * A, 3.4, 13, 7.5);
  // ---- the gatehouse: two round towers either side of the gate, an arch, a half-raised iron gate and a glowing sigil
  tower(-gw - 2.4, -A + 0.4, 2.5, 11.5, 6); tower(gw + 2.4, -A + 0.4, 2.5, 11.5, 6);
  S(-gw, fy + WH, -A - 0.6, gw, fy + 10.6, -A + T, C.stone);
  D(-gw - 0.3, fy + gt - 0.5, -A - 0.35, gw + 0.3, fy + gt, -A, C.trim);
  for (let s = -gw + 0.3; s < gw; s += 0.65) D(s, fy + gt - 1.6, -A + 0.7, s + 0.14, fy + gt, -A + 0.9, C.iron);
  D(-gw, fy + gt - 1.7, -A + 0.7, gw, fy + gt - 1.5, -A + 0.9, C.iron);
  G(-0.7, fy + 7.4, -A - 0.66, 0.7, fy + 8.8, -A - 0.6); G(-1.2, fy + 7.95, -A - 0.66, 1.2, fy + 8.25, -A - 0.6);
  for (let s = -gw + 0.4; s + 0.9 <= gw; s += 1.8) S(s, fy + 10.6, -A - 0.6, s + 0.9, fy + 11.6, -A + 0.2, C.stone2);
  // purple banners on the front wall
  for (const u of [-12, -7, 7, 12]) { D(u - 0.75, fy + 2.4, -A - 0.12, u + 0.75, fy + 6.9, -A - 0.02, C.banner); G(u - 0.35, fy + 5.0, -A - 0.16, u + 0.35, fy + 5.7, -A - 0.11); D(u - 0.95, fy + 6.9, -A - 0.25, u + 0.95, fy + 7.1, -A - 0.02, C.iron); }
  // ---- the courtyard behind the walls: braziers with purple fire, crates and barrels for cover
  for (const [u, w] of [[-6, -15], [6, -15], [-15, -4], [15, -4]]) {
    S(u - 0.6, fy, w - 0.6, u + 0.6, fy + 1.1, w + 0.6, C.stone2); D(u - 0.85, fy + 1.1, w - 0.85, u + 0.85, fy + 1.45, w + 0.85, C.iron);
    G(u - 0.45, fy + 1.45, w - 0.45, u + 0.45, fy + 2.3, w + 0.45); G(u - 0.22, fy + 2.3, w - 0.22, u + 0.22, fy + 2.9, w + 0.22, C.glow2);
  }
  for (const [u, w, s] of [[-14, -14, 1.3], [-12.4, -14.4, 1.0], [-14.2, -12.3, 0.9], [13.5, -12, 1.3], [14.6, -14, 1.0], [10, 6, 1.2], [-11, 7, 1.1]]) {
    S(u - s / 2, fy, w - s / 2, u + s / 2, fy + s, w + s / 2, C.wood, 'wood'); D(u - s / 2 - 0.02, fy + s * 0.45, w - s / 2 - 0.02, u + s / 2 + 0.02, fy + s * 0.55, w + s / 2 + 0.02, C.iron);
  }
  // a dark path from the gate to the keep door
  D(-1.8, fy, -A + T, 1.8, fy + 0.04, -2, C.stone2);
  // ---- the keep: 24 x 18 m, 11 m tall, one tall hall inside
  const k0 = -12, k1 = 12, kf = -2, kb = 16, KH = 11, kt = 1.2, dw = 2.1, dh = 5.2;
  S(k0, fy, kf, -dw, fy + KH, kf + kt, C.stone); S(dw, fy, kf, k1, fy + KH, kf + kt, C.stone); S(-dw, fy + dh, kf, dw, fy + KH, kf + kt, C.stone);
  S(k0, fy, kb - kt, k1, fy + KH, kb, C.stone);
  S(k0, fy, kf + kt, k0 + kt, fy + KH, kb - kt, C.stone); S(k1 - kt, fy, kf + kt, k1, fy + KH, kb - kt, C.stone);
  S(k0 - 0.3, fy + KH, kf - 0.3, k1 + 0.3, fy + KH + 0.8, kb + 0.3, C.trim);   // roof
  D(k0 - 0.3, fy - 0.3, kf - 0.3, k1 + 0.3, fy + 1.0, kf, C.stone2); D(k0 - 0.3, fy + KH - 0.6, kf - 0.3, k1 + 0.3, fy + KH, kf, C.trim);
  merlons(true, k0, k1, kf - 0.3, 1, fy + KH + 0.8); merlons(false, kf + 1.6, kb - 1.6, k0 - 0.3, 1, fy + KH + 0.8); merlons(false, kf + 1.6, kb - 1.6, k1 + 0.3, -1, fy + KH + 0.8);
  // the door: a pointed arch frame and two open iron-bound doors
  D(-dw - 0.5, fy, kf - 0.3, -dw, fy + dh, kf, C.trim); D(dw, fy, kf - 0.3, dw + 0.5, fy + dh, kf, C.trim);
  D(-dw - 0.5, fy + dh, kf - 0.3, dw + 0.5, fy + dh + 0.5, kf, C.trim);
  G(-0.5, fy + dh + 0.9, kf - 0.34, 0.5, fy + dh + 1.6, kf - 0.3);
  D(-dw - 0.1, fy, kf + kt, -dw + 0.12, fy + dh - 0.1, kf + kt + 1.9, C.wood); D(dw - 0.12, fy, kf + kt, dw + 0.1, fy + dh - 0.1, kf + kt + 1.9, C.wood);
  // tall glowing purple windows on the front and sides
  const win = (u, w, wd, y0, y1, side) => { if (side) { const f = u; G(f - 0.06, y0, w - wd / 2, f + 0.06, y1, w + wd / 2); G(f - 0.07, y1, w - wd / 4, f + 0.07, y1 + wd * 0.5, w + wd / 4); } else { G(u - wd / 2, y0, w - 0.06, u + wd / 2, y1, w + 0.06); G(u - wd / 4, y1, w - 0.07, u + wd / 4, y1 + wd * 0.5, w + 0.07); } };
  for (const u of [-8, 8]) { win(u, kf - 0.04, 1.3, fy + 3.2, fy + 7.4, false); D(u - 0.9, fy + 2.8, kf - 0.25, u + 0.9, fy + 3.2, kf, C.trim); }
  for (const w of [3, 10]) { win(k0 - 0.04, w, 1.2, fy + 3.5, fy + 7.4, true); win(k1 + 0.04, w, 1.2, fy + 3.5, fy + 7.4, true); }
  // spires on the keep's four corners
  for (const u of [k0, k1]) for (const w of [kf, kb]) spire(u, w, 1.5, fy, KH + 3.5, 5.5);
  // the great tower rising from the back of the keep, with a big glowing window and a tall pointed roof
  const t0 = -4.5, t1 = 4.5, tw0 = 5, tw1 = 14, TY = fy + KH + 0.8, TH = 11;
  S(t0, TY, tw0, t1, TY + TH, tw1, C.stone);
  D(t0 - 0.3, TY + TH - 0.6, tw0 - 0.3, t1 + 0.3, TY + TH, tw1 + 0.3, C.trim);
  merlons(true, t0, t1, tw0 - 0.3, 1, TY + TH);
  { const g = new THREE.ConeGeometry(6.6, 9.5, 4); g.rotateY(Math.PI / 4); put(g, 0, TY + TH + 4.75, (tw0 + tw1) / 2, C.roof2); }
  putE(new THREE.SphereGeometry(0.4, 10, 8), 0, TY + TH + 9.7, (tw0 + tw1) / 2, C.glow2);
  win(0, tw0 - 0.05, 2.4, TY + 2.4, TY + 7.6, false); D(-1.7, TY + 2.0, tw0 - 0.3, 1.7, TY + 2.4, tw0, C.trim);
  G(-1.8, TY + 7.6 + 1.3, tw0 - 0.08, 1.8, TY + 7.6 + 1.5, tw0 - 0.02, C.glow2);
  for (const u of [t0, t1]) spire(u, tw0, 1.0, TY + TH - 1, 3, 4);
  // ---- inside the keep: pillars, a purple carpet, a raised dais and Vaerius's throne
  for (const u of [-6.5, 6.5]) for (const w of [3.5, 9.5]) { S(u - 0.7, fy, w - 0.7, u + 0.7, fy + KH, w + 0.7, C.stone2); G(u - 0.72, fy + 3.2, w - 0.72, u + 0.72, fy + 3.4, w + 0.72); }
  D(-1.6, fy, kf + kt, 1.6, fy + 0.04, 11, C.banner);
  S(-6, fy, 11, 6, fy + 0.4, kb - kt, C.stone2); G(-6, fy + 0.4, 10.96, 6, fy + 0.46, 11.04);
  S(-1.4, fy + 0.4, 12.6, 1.4, fy + 1.2, 13.9, C.iron); S(-1.4, fy + 1.2, 13.6, 1.4, fy + 5.2, 14.3, C.iron);
  S(-1.6, fy + 0.4, 12.6, -1.25, fy + 2.0, 14.3, C.iron); S(1.25, fy + 0.4, 12.6, 1.6, fy + 2.0, 14.3, C.iron);
  G(-1.2, fy + 4.4, 13.55, 1.2, fy + 4.7, 13.6); G(-0.35, fy + 5.2, 13.8, 0.35, fy + 6.1, 14.1, C.glow2);
  for (const u of [-4.5, 4.5]) G(u - 0.15, fy + 0.4, kb - kt - 0.12, u + 0.15, fy + 8.5, kb - kt - 0.02);   // glowing strips behind the throne
  for (const w of [1.5, 7, 12.5]) for (const u of [k0 + kt + 0.02, k1 - kt - 0.02]) G(u - 0.04, fy + 4.2, w - 0.2, u + 0.04, fy + 4.8, w + 0.2, C.glow2);   // wall torches
  // ---- loot: two chests by the throne, one in the courtyard, and a little floor loot
  const P = (u, w) => ({ x: X(u), y: fy, z: Z(w) });
  const path = [P(0, -A - 3), P(0, -A + 3), P(0, kf - 2), P(0, kf + 2.5)], rot = fz > 0 ? Math.PI : 0;
  addChest('chest', X(-8.5), fy, Z(13), rot, path);
  addChest('chest', X(8.5), fy, Z(13), rot, path);
  addChest('chest', X(-15.5), fy, Z(-8), rot + Math.PI / 2 * fz, path.slice(0, 2));
  if (castleXmasLoot()) for (const u of [-3.6, 3.6]) addChest('exotic', X(u), fy, Z(9.9), rot, path);   // Christmas: two Exotic Crates in front of the throne
  spawnSpot(X(12), fy, Z(-8), path.slice(0, 2)); spawnSpot(X(-4), fy, Z(-11), path.slice(0, 2));
  // where Vaerius and his henchmen stand
  v.fy = fy;
  v.bossAt = { x: X(0), z: Z(9) };
  v.henchAt = [{ x: X(-8), z: Z(-10) }, { x: X(8), z: Z(-10) }, { x: X(-3.5), z: Z(0.5) }];
  for (const [u0, w0, u1, w1] of [[-A, -A, A, A], [k0, kf, k1, kb]]) { const [z0, z1] = rng(w0, w1); W.footprints.push([X(u0), z0, X(u1), z1]); }
}
