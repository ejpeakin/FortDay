// =====================================================================
//  Big buildings: two- and three-storey brick and concrete blocks you can go into. Window gaps on every floor,
//  a ramp up each floor at the back (stacked one above the other, so you climb all the way to the flat roof,
//  which has a low wall round it), crates for cover, and loot on every floor and sometimes the roof.
//  Some stand in the towns (buildPOI, src/30_world.js), and BIG_LONE more stand on their own around the island
//  (the landmark type 'block', src/33_landmarks.js). Like houses they belong to one building (beginBld/endBld),
//  so they can be shot down.
// =====================================================================
const BIG_LONE = 6;          // big buildings standing on their own around the island
const BIG_IN_TOWN = 0.3;     // the share of a town's plots that get a big building instead of a cabin
const BIG_FLOOR_H = 4.4;     // height of each storey
const BIG_COLS = {
  town: [[0xb85a3c, 0x7a3a28], [0xc9c2b4, 0x8a857a], [0x8a9aa8, 0x5a6670], [0xd8c49a, 0x9a8a68]],
  flood: [[0xe8e2d4, 0x9aa0a0], [0x9ab8c4, 0x5a7a88], [0xd8c49a, 0x9a8a68]],
  city: [[0x3a3f55, 0x22252f], [0x4a4560, 0x2a2638], [0x555a66, 0x30333c]],
  temple: [[0xe8e0cc, 0xb8a888], [0xd8c8a8, 0xa89878]],
  desert: [[0xd8b88a, 0x9a7a52], [0xc4744c, 0x8a4a2e], [0xe0caa0, 0xa08a62]],
};

// door: the side facing the way in ('-z', '+z', '-x' or '+x'); p.h is the ground height
function buildBigBuilding(b, eb, p, cx, cz, R, door) {
  const style = W.theme.style, [wc, tc] = pickR(R, BIG_COLS[style] || BIG_COLS.town), mat = style === 'city' ? 'metal' : 'brick';
  const Wd = pickR(R, [14, 16, 16]), Dp = pickR(R, [12, 14]), nF = R() < 0.55 ? 3 : 2, H = BIG_FLOOR_H, th = 0.4, fy = p.h + 0.3;
  // a local frame: u along the front wall, v from the front (-v, where the door is) to the back
  const M = { '-z': [1, 0, 0, 1], '+z': [-1, 0, 0, -1], '-x': [0, 1, 1, 0], '+x': [0, -1, -1, 0] }[door];
  const pt = (u, v) => ({ x: cx + M[0] * u + M[1] * v, z: cz + M[2] * u + M[3] * v });
  const box = (u0, v0, u1, v1) => { const a = pt(u0, v0), c = pt(u1, v1); return [Math.min(a.x, c.x), Math.min(a.z, c.z), Math.max(a.x, c.x), Math.max(a.z, c.z)]; };
  const sol = (u0, y0, v0, u1, y1, v1, hex, look) => { const [x0, z0, x1, z1] = box(u0, v0, u1, v1); return solid(look || b, x0, y0, z0, x1, y1, z1, hex, mat); };
  const deco = (u0, y0, v0, u1, y1, v1, hex) => { const [x0, z0, x1, z1] = box(u0, v0, u1, v1); b.box(x0, y0, z0, x1, y1, z1, hex); };
  const uDir = M[0] === 1 ? 0 : M[0] === -1 ? 1 : M[2] === 1 ? 2 : 3;   // which way a ramp rising along +u climbs (addRamp's dir)
  const hu = Wd / 2, hv = Dp / 2, top = fy + nF * H;
  const [bx0, bz0, bx1, bz1] = box(-hu, -hv, hu, hv);
  beginBld(b, eb, mat, Math.round(2600 + nF * 900));
  sol(-hu - 0.3, fy - 3.2, -hv - 0.3, hu + 0.3, fy, hv + 0.3, tc);   // foundation
  deco(-hu + th, fy + 0.01, -hv + th, hu - th, fy + 0.04, hv - th, shade(wc, 0.55));   // ground floor
  // the ramps: against the back wall, rising along +u
  const RL = 6.6, RW = 2.6, ru0 = -hu + th + 1.4, ru1 = ru0 + RL, rv1 = hv - th, rv0 = rv1 - RW, rvc = (rv0 + rv1) / 2;
  const doorC = R() < 0.5 ? 0 : (R() < 0.5 ? -1 : 1) * (hu - 3);
  const wallAt = (side, f) => {
    const y0 = fy + f * H, y1 = y0 + H, gaps = [];
    const len = side === '-v' || side === '+v' ? Wd : Dp, n = Math.max(1, Math.floor((len - 2) / 3.4));
    for (let i = 0; i < n; i++) {
      const c = -len / 2 + (i + 0.5) * len / n;
      if (side === '-v' && f === 0 && Math.abs(c - doorC) < 2.6) continue;
      if (side === '+v' && c > ru0 - 1.2 && c < ru1 + 0.6) continue;   // no windows beside the ramp
      gaps.push({ c, w: 1.5, b: 1.05, t: 2.7 });
    }
    if (side === '-v' && f === 0) gaps.push({ c: doorC, w: 2.4, b: 0, t: 3.1 });
    const g = gaps.length ? gaps : null;
    // wallSeg works in world axes: map this local wall onto them
    if (side === '-v' || side === '+v') {
      const v = side === '-v' ? -hv + th / 2 : hv - th / 2, a = pt(-hu, v), c = pt(hu, v), axis = Math.abs(a.x - c.x) > 0.01 ? 'x' : 'z';
      const s = axis === 'x' ? Math.sign(c.x - a.x) : Math.sign(c.z - a.z), A0 = axis === 'x' ? Math.min(a.x, c.x) : Math.min(a.z, c.z), A1 = axis === 'x' ? Math.max(a.x, c.x) : Math.max(a.z, c.z), mid = axis === 'x' ? (a.x + c.x) / 2 : (a.z + c.z) / 2;
      wallSeg(b, axis, A0, A1, axis === 'x' ? a.z : a.x, y0, y1, th, g && g.map(o => ({ ...o, c: mid + s * o.c })), wc, mat);
    } else {
      const u = side === '-u' ? -hu + th / 2 : hu - th / 2, a = pt(u, -hv + th), c = pt(u, hv - th), axis = Math.abs(a.x - c.x) > 0.01 ? 'x' : 'z';
      const s = axis === 'x' ? Math.sign(c.x - a.x) : Math.sign(c.z - a.z), A0 = axis === 'x' ? Math.min(a.x, c.x) : Math.min(a.z, c.z), A1 = axis === 'x' ? Math.max(a.x, c.x) : Math.max(a.z, c.z), mid = axis === 'x' ? (a.x + c.x) / 2 : (a.z + c.z) / 2;
      wallSeg(b, axis, A0, A1, axis === 'x' ? a.z : a.x, y0, y1, th, g && g.map(o => ({ ...o, c: mid + s * o.c * (Dp - 2 * th) / Dp })), wc, mat);
    }
  };
  const doorP = pt(doorC, -hv), DN = DOORN[door], doorOut = { x: doorP.x + DN[0] * 2.6, y: fy, z: doorP.z + DN[1] * 2.6 }, doorIn = { x: doorP.x - DN[0] * 2.2, y: fy, z: doorP.z - DN[1] * 2.2 };
  const path = [doorOut, doorIn];
  const free = (f) => {   // a spot on floor f clear of the ramps, the hole and the door
    for (let i = 0; i < 20; i++) {
      const u = lerp(-hu + 1.6, hu - 1.6, R()), v = lerp(-hv + 1.6, hv - 1.6, R());
      if (u > ru0 - 1.6 && u < ru1 + 1.6 && v > rv0 - 1.4) continue;
      if (f === 0 && Math.abs(u - doorC) < 2.5 && v < -hv + 3) continue;
      return pt(u, v);
    }
    return pt(hu - 2, -hv + 2.5);
  };
  for (let f = 0; f < nF; f++) {
    const y0 = fy + f * H, y1 = y0 + H;
    for (const side of ['-v', '+v', '-u', '+u']) wallAt(side, f);
    // the floor above (or the roof): a slab with a hole over this floor's ramp
    sol(-hu, y1 - 0.3, -hv, ru0, y1, hv, shade(wc, 0.6)); sol(ru1, y1 - 0.3, -hv, hu, y1, hv, shade(wc, 0.6)); sol(ru0, y1 - 0.3, -hv, ru1, y1, rv0, shade(wc, 0.6));
    const [rx0, rz0, rx1, rz1] = box(ru0, rv0, ru1, rv1); addRamp(b, rx0, rz0, rx1, rz1, y0, H, uDir, shade(tc, 0.9), mat);
    // a band of trim round the outside at each floor, and a crate or two for cover
    deco(-hu - 0.12, y1 - 0.35, -hv - 0.12, hu + 0.12, y1 + 0.05, hv + 0.12, tc);
    for (let k = 0; k < (R() < 0.5 ? 1 : 2); k++) { const q = free(f), s = 0.6 + R() * 0.25; solid(b, q.x - s, y0, q.z - s, q.x + s, y0 + s * 1.6, q.z + s, pickR(R, [0x8a6a42, 0x6a7a52, 0x5a6a7a]), 'wood'); }
    // loot on this floor (the bots know the way up: round the hole to each ramp's foot, then up it)
    if (f > 0) {
      const b0 = pt(ru0 - 1.3, rvc), t0 = pt(ru1 + 1.3, rvc), side = pt(ru1 + 1.3, rv0 - 2.2), side2 = pt(ru0 - 1.3, rv0 - 2.2);
      if (f > 1) path.push({ x: side.x, y: y0 - H, z: side.z }, { x: side2.x, y: y0 - H, z: side2.z });
      path.push({ x: b0.x, y: y0 - H, z: b0.z }, { x: t0.x, y: y0, z: t0.z });
    }
    if (R() < 0.8) { const q = free(f); addChest('chest', q.x, y0, q.z, R() * TAU, path.concat([{ x: q.x, y: y0, z: q.z }]), false, f > 0); }
    { const q = free(f); spawnSpot(q.x, y0, q.z, f ? path.slice() : [doorOut, doorIn]); }
  }
  // the roof: a low wall round it and a vent box, sometimes a chest
  for (const [u0, v0, u1, v1] of [[-hu, -hv, hu, -hv + th], [-hu, hv - th, hu, hv], [-hu, -hv, -hu + th, hv], [hu - th, -hv, hu, hv]]) sol(u0, top, v0, u1, top + 1.0, v1, tc);
  sol(hu - 3.4, top, -hv + 1.2, hu - 1.2, top + 1.3, -hv + 2.8, 0x8a8d93);
  if (R() < 0.45) { const q = pt(hu - 2.2, 0); addChest('chest', q.x, top, q.z, R() * TAU, null, true); }
  // a step at the door
  { const [x0, z0, x1, z1] = box(doorC - 1.6, -hv - 1.2, doorC + 1.6, -hv); solid(b, x0, fy - 0.32, z0, x1, fy - 0.02, z1, shade(tc, 1.1), 'brick'); }
  endBld(bx0, bz0, bx1, bz1, fy, top + 1.3);
  W.footprints.push([bx0, bz0, bx1, bz1]);
}

// a big building standing on its own (landmark type 'block'): the door faces the nearest path
function buildBlock(s, R, b, eb) {
  let door = '-z', best = 1e9;
  for (const [d, [dx, dz]] of Object.entries(DOORN)) { const q = pathDist(s.x + dx * 30, s.z + dz * 30); if (q < best) { best = q; door = d; } }
  buildBigBuilding(b, eb, s, s.x, s.z, R, door);
}
