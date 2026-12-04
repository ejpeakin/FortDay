// =====================================================================
//  Christmas Takeover on the island (looks only; see src/11_xmas.js for the dates).
//  - snow on roofs, rock tops, cars and tree crowns; the ground, sky and water colours come from Xmas.theme
//  - decorations: a big tree with presents in every town square, wreaths and candy canes by front doors,
//    string lights under the eaves, small trees inside two-storey houses, snowmen, and lanterns along the roads.
//    None of them has collision, so they never block a path, a shot or a build; they use their own random
//    numbers, so loot, spawn spots and cars land exactly where they would without the event.
//  - every chest is a wrapped present (Exotic chests a shimmering exotic present, supply drops a big present)
//  - every weapon in its Factory Finish gets a festive finish; the rarity parts keep their rarity colour
//  - the bosses wear Santa hats, red and white, a cape, snowy shoulder pads and lights
//  - gentle falling snow with an occasional light snowstorm that never thickens the fog
// =====================================================================
const XMAS_SNOW = new THREE.Color(0xfbfdff);
const XmasWorld = {
  // ---- snow settles on anything that faces up: geo is a merged, coloured geometry (trees)
  frostGeo(geo, k = 0.85) {
    const P = geo.attributes.position, N = geo.attributes.normal, Cl = geo.attributes.color; if (!N || !Cl) return;
    const c = new THREE.Color();
    for (let i = 0; i < P.count; i++) {
      const ny = N.getY(i); if (ny < 0.3 || P.getY(i) < 1.2) continue;
      const t = smooth(0.3, 0.8, ny) * k; c.setRGB(Cl.getX(i), Cl.getY(i), Cl.getZ(i)).lerp(XMAS_SNOW, t); Cl.setXYZ(i, c.r, c.g, c.b);
    }
    Cl.needsUpdate = true;
  },
  // ---- snow on roofs and ledges in a batch of buildings, before it becomes a mesh (inside floors stay clean)
  frostBatch(b) {
    if (!Xmas.live || !b.count) return;
    const P = b.p, N = b.n, C = b.c, hs = W.houses.filter(h => h.b === b), c = new THREE.Color();
    for (let i = 0; i < P.length; i += 9) {
      const ny = N[i + 1]; if (ny < 0.45) continue;
      const cx = (P[i] + P[i + 3] + P[i + 6]) / 3, cy = (P[i + 1] + P[i + 4] + P[i + 7]) / 3, cz = (P[i + 2] + P[i + 5] + P[i + 8]) / 3;
      if (cy < groundH(cx, cz) + 2.2) continue;
      let inside = false;
      for (const h of hs) if (cx > h.x0 - 0.1 && cx < h.x1 + 0.1 && cz > h.z0 - 0.1 && cz < h.z1 + 0.1 && cy < h.y1 - (h.y1 - h.y0 > 12 ? 6.2 : 3.1)) { inside = true; break; }
      if (inside) continue;
      const t = smooth(0.45, 0.85, ny) * 0.92;
      for (let v = 0; v < 3; v++) { const j = i + v * 3; c.setRGB(C[j], C[j + 1], C[j + 2]).lerp(XMAS_SNOW, t); C[j] = c.r; C[j + 1] = c.g; C[j + 2] = c.b; }
    }
  },
  // ---- the decorations, all in two batches (lit and glowing) for the whole island
  decorate() {
    if (!Xmas.live) return;
    const R = mulberry32(W.theme.seed * 31 + 11), b = new Batch(), eb = new Batch(), fast = GFX.fast || Perf.on;
    const LIGHTS = [0xff3a3a, 0x3aff6a, 0xffd23a, 0x3ab8ff, 0xff7ad8];
    const clearOf = (x, z, r) => !W.chests.some(c => Math.hypot(c.x - x, c.z - z) < r) && !W.carList.some(c => Math.hypot(c.x - x, c.z - z) < r + 2.5) && !Pickups.list.some(q => Math.hypot(q.x - x, q.z - z) < r);   // never over loot on the floor
    // a big decorated tree with presents in each town square
    for (const p of W.pois) {
      for (let t = 0; t < 12; t++) {
        const a = R() * TAU, x = p.x + Math.cos(a) * 7.5, z = p.z + Math.sin(a) * 7.5;
        if (!clearOf(x, z, 3.5) || W.footprints.some(f => x > f[0] - 3 && x < f[2] + 3 && z > f[1] - 3 && z < f[3] + 3)) continue;
        this.tree(b, eb, x, p.h + 0.3, z, 1.25, R, fast); break;
      }
      // snowmen at the edge of town
      for (let k = 0, made = 0; k < 10 && made < 2; k++) {
        const a = R() * TAU, r = p.r * (0.75 + R() * 0.25), x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = groundH(x, z);
        if (y < W.waterY + 0.5 || !clearOf(x, z, 2) || W.footprints.some(f => x > f[0] - 1.5 && x < f[2] + 1.5 && z > f[1] - 1.5 && z < f[3] + 1.5)) continue;
        this.snowman(b, x, y, z, Math.atan2(p.x - x, p.z - z)); made++;
      }
    }
    // houses: lights under the eaves, wreaths and candy canes by the front door, a little tree inside the big ones
    for (const h of W.houses) {
      const tower = h.y1 - h.y0 > 12, y = tower ? h.y1 - 5.6 : h.y1 - 3.25, gap = fast ? 3 : 2, o = 0.14;
      const sides = [[h.x0 - o, h.z0 - o, h.x1 + o, h.z0 - o], [h.x1 + o, h.z0 - o, h.x1 + o, h.z1 + o], [h.x1 + o, h.z1 + o, h.x0 - o, h.z1 + o], [h.x0 - o, h.z1 + o, h.x0 - o, h.z0 - o]];
      let n = 0;
      for (const [ax, az, bx, bz] of sides) {
        const L = Math.hypot(bx - ax, bz - az), cnt = Math.max(2, Math.floor(L / gap));
        b.box(Math.min(ax, bx) - 0.015, y + 0.07, Math.min(az, bz) - 0.015, Math.max(ax, bx) + 0.015, y + 0.1, Math.max(az, bz) + 0.015, 0x1c3a24);   // the wire
        for (let i = 0; i < cnt; i++) { const t = (i + 0.5) / cnt, sag = Math.sin(t * Math.PI * cnt) * 0.0; eb.geo(new THREE.OctahedronGeometry(0.12, 0).scale(1, 1.3, 1).translate(lerp(ax, bx, t), y - sag, lerp(az, bz, t)), LIGHTS[n++ % LIGHTS.length]); }
      }
      if (tower || !h.doorOut) continue;
      const dx = h.doorOut.x - h.x, dz = h.doorOut.z - h.z, alongX = Math.abs(dz) >= Math.abs(dx);
      const fx = alongX ? h.x : (dx > 0 ? h.x1 + 0.06 : h.x0 - 0.06), fz = alongX ? (dz > 0 ? h.z1 + 0.06 : h.z0 - 0.06) : h.z, nx = alongX ? 0 : Math.sign(dx), nz = alongX ? Math.sign(dz) : 0;
      for (const s of [-1, 1]) {
        const wx = fx + (alongX ? s * 1.9 : 0), wz = fz + (alongX ? 0 : s * 1.9);
        this.wreath(b, eb, wx, h.y0 + 2.1, wz, alongX ? 0 : Math.PI / 2);
        const cx = fx + (alongX ? s * 1.45 : 0) + nx * 0.7, cz = fz + (alongX ? 0 : s * 1.45) + nz * 0.7;
        this.candyCane(b, cx, h.y0, cz, Math.atan2(nx, nz) + (s > 0 ? Math.PI : 0));
      }
      if (h.y1 - h.y0 > 9 && h.doorIn) {   // two storeys: a small tree in the corner furthest from the door
        const cs = [[h.x0 + 1.1, h.z0 + 1.1], [h.x1 - 1.1, h.z0 + 1.1], [h.x0 + 1.1, h.z1 - 1.1], [h.x1 - 1.1, h.z1 - 1.1]].sort((p, q) => Math.hypot(q[0] - h.doorIn.x, q[1] - h.doorIn.z) - Math.hypot(p[0] - h.doorIn.x, p[1] - h.doorIn.z));
        for (const [x, z] of cs) if (!W.chests.some(c => Math.hypot(c.x - x, c.z - z) < 2.6)) { this.tree(b, eb, x, h.y0, z, 0.42, R, true); break; }
      }
    }
    // warm lanterns along the roads
    let acc = 0, side = 1;
    for (const path of W.paths) for (let i = 1; i < path.pts.length; i++) {
      const [ax, az] = path.pts[i - 1], [bx, bz] = path.pts[i], L = Math.hypot(bx - ax, bz - az); if (!L) continue;
      acc += L; if (acc < (fast ? 40 : 26)) continue; acc = 0; side = -side;
      const ux = (bx - ax) / L, uz = (bz - az) / L, x = bx - uz * 4.2 * side, z = bz + ux * 4.2 * side, y = groundH(x, z);
      if (y < W.waterY + 0.4 || nearSite(x, z, 1) || W.footprints.some(f => x > f[0] - 1 && x < f[2] + 1 && z > f[1] - 1 && z < f[3] + 1)) continue;
      this.lantern(b, eb, x, y, z);
    }
    if (b.count) W.group.add(b.mesh(MAT.batch, !fast));
    if (eb.count) W.group.add(eb.mesh(MAT.glow, false));
  },
  tree(b, eb, x, y, z, s, R, few) {
    b.geo(new THREE.CylinderGeometry(0.22 * s, 0.3 * s, 1.0 * s, 7).translate(x, y + 0.5 * s, z), 0x5a3a22);
    const tiers = 4, lights = [0xff3a3a, 0xffd23a, 0x3ab8ff, 0xffffff, 0xff7ad8];
    let top = y;
    for (let i = 0; i < tiers; i++) {
      const r = (2.1 - i * 0.45) * s, h = 1.9 * s, cy = y + (0.8 + i * 1.15) * s;
      b.geo(new THREE.ConeGeometry(r, h, 12).translate(x, cy + h / 2, z), i % 2 ? 0x1f6b3a : 0x237a44);
      b.geo(new THREE.ConeGeometry(r * 0.55, h * 0.3, 12).translate(x, cy + h * 0.85, z), 0xf4f8fc);   // snow on the tip of each tier
      const nb = few ? 2 : 7;
      for (let k = 0; k < nb; k++) {
        const a = k / nb * TAU + i * 0.7 + R() * 0.4, f = 0.25 + R() * 0.4, rr = r * (1 - f) + 0.05 * s, oy = cy + h * f;
        eb.geo(new THREE.OctahedronGeometry(0.14 * s, 0).translate(x + Math.cos(a) * rr, oy, z + Math.sin(a) * rr), lights[(k + i) % lights.length]);
      }
      top = cy + h;
    }
    eb.geo(new THREE.OctahedronGeometry(0.38 * s, 0).scale(1, 1.25, 0.45).translate(x, top + 0.2 * s, z), 0xffe066);
    eb.geo(new THREE.OctahedronGeometry(0.3 * s, 0).scale(1.25, 0.45, 0.45).translate(x, top + 0.2 * s, z), 0xffe066);
    // presents round the trunk
    const cols = [[0xc8202e, 0xffd24a], [0x1f8a4a, 0xffffff], [0x3a6fd8, 0xffd24a], [0xffd24a, 0xc8202e], [0xf4f4f4, 0xc8202e]];
    for (let k = 0; k < (few ? 2 : 5); k++) {
      const a = k / 5 * TAU + 0.4, d = (1.3 + R() * 0.5) * s, w = (0.5 + R() * 0.3) * s, hh = (0.4 + R() * 0.3) * s, [wc, rc] = cols[k % cols.length];
      this.present(b, x + Math.cos(a) * d, y, z + Math.sin(a) * d, w, hh, wc, rc);
    }
  },
  present(b, x, y, z, w, h, wc, rc) {
    b.box(x - w / 2, y, z - w / 2, x + w / 2, y + h, z + w / 2, wc);
    b.box(x - w / 2 - 0.01, y, z - w * 0.08, x + w / 2 + 0.01, y + h + 0.01, z + w * 0.08, rc);
    b.box(x - w * 0.08, y, z - w / 2 - 0.01, x + w * 0.08, y + h + 0.01, z + w / 2 + 0.01, rc);
    for (const s of [-1, 1]) b.geo(new THREE.TorusGeometry(w * 0.14, w * 0.04, 4, 8).rotateY(s * 0.8).translate(x + s * w * 0.1, y + h + w * 0.1, z), rc);
  },
  wreath(b, eb, x, y, z, ry) {
    b.geo(new THREE.TorusGeometry(0.3, 0.075, 4, 10).rotateY(ry).translate(x, y, z), 0x1f6b3a);
    b.geo(new THREE.BoxGeometry(0.22, 0.12, 0.06).rotateY(ry).translate(x, y - 0.36, z), 0xc8202e);   // bow
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; const ox = Math.cos(a) * 0.3, oy = Math.sin(a) * 0.3; eb.geo(new THREE.OctahedronGeometry(0.06, 0).translate(x + Math.cos(ry) * ox, y + oy, z - Math.sin(ry) * ox), i % 2 ? 0xff3a3a : 0xffd23a); }
  },
  candyCane(b, x, y, z, ry) {
    const H = 1.2;
    for (let i = 0; i < 5; i++) b.geo(new THREE.CylinderGeometry(0.06, 0.06, H / 5, 6, 1, true).translate(x, y + (i + 0.5) * H / 5, z), i % 2 ? 0xd8202e : 0xf6f6f2);
    b.geo(new THREE.TorusGeometry(0.16, 0.06, 4, 6, Math.PI).rotateY(ry).translate(x + Math.sin(ry) * 0.16, y + H, z + Math.cos(ry) * 0.16), 0xd8202e);
  },
  snowman(b, x, y, z, ry) {
    const W2 = 0xf6f8fc, m = new THREE.Matrix4().makeRotationY(ry), put = (g, hex) => b.geo(g.applyMatrix4(m).translate(x, y, z), hex);
    put(new THREE.SphereGeometry(0.75, 10, 7).translate(0, 0.62, 0), W2); put(new THREE.SphereGeometry(0.55, 10, 7).translate(0, 1.55, 0), W2); put(new THREE.SphereGeometry(0.38, 10, 7).translate(0, 2.25, 0), W2);
    for (const sx of [-1, 1]) put(new THREE.SphereGeometry(0.05, 6, 4).translate(sx * 0.13, 2.33, 0.33), 0x16161a);
    for (const yy of [1.4, 1.62, 1.84]) put(new THREE.SphereGeometry(0.05, 6, 4).translate(0, yy, 0.53), 0x16161a);
    put(new THREE.ConeGeometry(0.06, 0.32, 8).rotateX(Math.PI / 2).translate(0, 2.22, 0.5), 0xff7a1a);
    put(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 14).translate(0, 2.58, 0), 0x16161a); put(new THREE.CylinderGeometry(0.24, 0.26, 0.4, 14).translate(0, 2.8, 0), 0x16161a);
    put(new THREE.CylinderGeometry(0.265, 0.265, 0.08, 14).translate(0, 2.66, 0), 0xc8202e);
    put(new THREE.TorusGeometry(0.36, 0.08, 6, 14).rotateX(Math.PI / 2).translate(0, 1.95, 0), 0xc8202e);
    for (const sx of [-1, 1]) put(new THREE.CylinderGeometry(0.025, 0.035, 0.9, 5).rotateZ(sx * 1.0).translate(sx * 0.85, 1.85, 0), 0x5a3a22);
  },
  lantern(b, eb, x, y, z) {
    b.geo(new THREE.CylinderGeometry(0.06, 0.09, 3.0, 6).translate(x, y + 1.5, z), 0x24262e);
    b.box(x - 0.2, y + 3.0, z - 0.2, x + 0.2, y + 3.06, z + 0.2, 0x24262e);
    eb.box(x - 0.15, y + 3.06, z - 0.15, x + 0.15, y + 3.42, z + 0.15, 0xffd27a);
    b.geo(new THREE.ConeGeometry(0.26, 0.24, 4).rotateY(Math.PI / 4).translate(x, y + 3.54, z), 0xf4f8fc);
    b.geo(new THREE.TorusGeometry(0.13, 0.035, 5, 10).translate(x, y + 2.6, z + 0.08), 0x1f6b3a);
    b.box(x - 0.08, y + 2.38, z + 0.06, x + 0.08, y + 2.48, z + 0.12, 0xc8202e);
  },
  // ---- a little snow on the roof of every parked car
  snowCar(mesh) {
    if (!Xmas.live || !mesh) return;
    mesh.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(mesh), inv = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
    const top = new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.max.y, (bb.min.z + bb.max.z) / 2).applyMatrix4(inv);
    const sz = bb.getSize(new THREE.Vector3()), k = 1 / (mesh.scale.x || 1), long = Math.max(sz.x, sz.z), short = Math.min(sz.x, sz.z);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 6, 0, TAU, 0, Math.PI / 2), lam(0xf8fbff));
    cap.scale.set(short * 0.34 * k, 0.12 * k, long * 0.22 * k); cap.position.set(top.x, top.y - 0.05 * k, top.z); mesh.add(cap);
  },
  // ---- chests are presents (same size, same lid and glow, so they read as loot exactly as before)
  _pg: {},
  presentGeo(kind) {
    if (this._pg[kind]) return this._pg[kind];
    const S = { chest: [0xc8202e, 0xa81822, 0xffd24a, 0xffef9a], exotic: [0x1fb0a4, 0x168a80, 0xf6f0ff, 0xff5fd0], supply: [0x2f6fd0, 0x2559b0, 0xf4f8ff, 0xffffff] }[kind];
    const [w1, w2, rib, dec] = S, W2 = 1.1, H = 0.55, D = 0.72, R = D / 2, L = [], LL = [];
    const box = (list, sx, sy, sz, x, y, z, hex, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(sx, sy, sz); if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); list.push([g.translate(x, y, z), hex]); };
    box(L, W2, H, D, 0, H / 2, 0, w1);
    // the wrapping paper's pattern: stripes on the Exotic present, snowflake dots on the others
    if (kind === 'exotic') for (let i = -3; i <= 3; i++) { box(L, 0.07, H * 1.3, 0.012, i * 0.16, H / 2, R + 0.003, dec, 0, 0, 0.6); box(L, 0.07, H * 1.3, 0.012, i * 0.16, H / 2, -R - 0.003, dec, 0, 0, -0.6); }
    else for (const [x, y] of [[-0.38, 0.14], [-0.26, 0.4], [0.27, 0.15], [0.4, 0.38], [-0.42, 0.42], [0.36, 0.08]]) for (const zz of [R + 0.004, -R - 0.004]) L.push([new THREE.OctahedronGeometry(0.035, 0).scale(1, 1, 0.3).translate(x, y, zz), dec]);
    box(L, W2 + 0.02, H + 0.01, 0.14, 0, H / 2, 0, rib); box(L, 0.14, H + 0.01, D + 0.02, 0, H / 2, 0, rib);   // ribbon round the box
    box(L, W2 + 0.04, 0.03, D + 0.04, 0, 0.015, 0, w2);
    // lid, in pivot space (pivot = back top edge of the base)
    box(LL, W2 + 0.06, 0.16, D + 0.06, 0, 0.06, R, w2);
    box(LL, W2 + 0.08, 0.165, 0.15, 0, 0.06, R, rib); box(LL, 0.15, 0.165, D + 0.08, 0, 0.06, R, rib);
    for (const s of [-1, 1]) { LL.push([new THREE.TorusGeometry(0.13, 0.04, 6, 14).rotateY(s * 0.9).scale(1, 0.8, 1).translate(s * 0.12, 0.25, R), rib]); LL.push([new THREE.BoxGeometry(0.06, 0.2, 0.03).rotateZ(s * 0.5).translate(s * 0.1, 0.04, R + D / 2 + 0.04), rib]); }
    LL.push([new THREE.SphereGeometry(0.07, 10, 8).translate(0, 0.17, R), rib]);
    if (kind === 'exotic') for (const [x, z] of [[-0.4, 0.15], [0.4, 0.15], [-0.4, 0.6], [0.4, 0.6]]) LL.push([new THREE.OctahedronGeometry(0.05, 0).translate(x, 0.15, z), dec]);
    return (this._pg[kind] = { base: colorGeo(L), lid: colorGeo(LL) });
  },
  // the ammo box is a small green present (same lid and lock as before)
  ammoPresent(g) {
    const s = 0.75, put = (sx, sy, sz, x, y, z, hex, parent = g) => { const m = new THREE.Mesh(GEO.unit, lam(hex)); m.scale.set(sx * s, sy * s, sz * s); m.position.set(x * s, y * s, z * s); parent.add(m); return m; };
    const base = g.children[0], lid = g.userData.lid; base.material = lam(0x1f8a4a); if (lid.children[0]) lid.children[0].material = lam(0x18703c);
    put(1.12, 0.56, 0.12, 0, 0.275, 0, 0xc8202e); put(0.12, 0.56, 0.72, 0, 0.275, 0, 0xc8202e);
    put(1.16, 0.25, 0.12, 0, 0.12, 0.35, 0xc8202e, lid); put(0.12, 0.25, 0.76, 0, 0.12, 0.35, 0xc8202e, lid);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 5, 10), lam(0xc8202e)); bow.position.set(0, 0.3 * s, 0.35 * s); lid.add(bow);
  },
  // opening a present: a puff of ribbon colours as well as the usual sparkle
  opened(c) {
    if (!Xmas.live || !c) return;
    const cols = c.kind === 'exotic' ? [0xff5fd0, 0xf6f0ff] : c.kind === 'supply' ? [0xffffff, 0x8fc8ff] : [0xc8202e, 0xffd24a, 0x1f8a4a];
    for (const col of cols) FX.burst(c.x, c.y + 0.9, c.z, col, Perf.on ? 4 : 9, 3.2, 0.9, 0.09, 4);
  },

  // ---- the bosses: same fight, festive look
  bossLook(look, isW) {
    if (!Xmas.live) return look;
    return Object.assign({}, look, isW ? { outfit: 'kringle', shirt: 0x9e1420, sleeve: 0xf2f2f2, pants: 0x1a1c24, hat: 0xd81e1e, pack: 0xf2f2f2 } : { shirt: 0xa8101c, sleeve: 0xf2f2f2, hat: 0xd81e1e, pack: 0xf2f2f2 }, { xmasBoss: 1 });
  },
  _bk: null,
  bossKit(R) {
    if (R.xkitH) { R.xkitH.parent && R.xkitH.parent.remove(R.xkitH); R.xkitH = null; }
    if (R.xkitT) { R.xkitT.parent && R.xkitT.parent.remove(R.xkitT); R.xkitT = null; }
    const a = R.actor; if (!a || !a.look || !a.look.xmasBoss || !R.mHead || !R.mTorso) return;
    if (!this._bk) {
      const H = new THREE.Group(), hg = new THREE.Group(); hg.scale.setScalar(0.6); hg.position.y = 0.005; H.add(hg);
      XmasHats.santa((geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); hg.add(m); return m; }, 0.25, 0xd81e1e);
      const T = new THREE.Group(), fur = lam(0xf6f6f2), red = new THREE.MeshLambertMaterial({ color: 0xb0101c, side: THREE.DoubleSide });
      const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.78, 1, 4), red); cape.position.set(0, 0.24, -0.2); cape.rotation.x = 0.1; T.add(cape);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.03), fur); trim.position.set(0, -0.15, -0.24); T.add(trim);
      for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 6, 0, TAU, 0, Math.PI / 2), fur); p.position.set(sx * 0.2, 0.6, 0); p.scale.set(1, 0.6, 1.1); T.add(p); }
      const LB = [0xff3a3a, 0x3aff6a, 0xffd23a, 0x3ab8ff];
      for (let i = 0; i < 9; i++) { const t = i / 8, ang = (t - 0.5) * 2.3, bulb = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), basic(LB[i % 4])); bulb.position.set(Math.sin(ang) * 0.2, 0.55 - Math.abs(Math.sin(ang)) * 0.05, Math.cos(ang) * 0.17); T.add(bulb); }
      this._bk = { H, T };
    }
    if (cosById('outfit', a.look.outfit || 'ranger').hat !== 'santa') { R.xkitH = this._bk.H.clone(); R.mHead.add(R.xkitH); }   // the Warden's suit has its own hat
    R.xkitT = this._bk.T.clone(); R.mTorso.add(R.xkitT);
  },
};

// ---- festive weapon finishes. Called by gunGeo before it merges the parts: L is its list of [geometry, colour],
// B and C its box and cylinder helpers. Only colours of the body are swapped; parts in the rarity colour stay.
const XMAS_GUN = {
  ar: { main: 0xb3161f, second: 0x1f6b3a }, smg: { main: 0x1f7a3e, second: 0xc0202a }, shotgun: { main: 0xf2eee8, second: 0xc8102e },
  sniper: { main: 0xe4ebf2, second: 0x9cc4e0 }, pistol: { main: 0xd4a72c, second: 0x7a0f18 }, rocket: { main: 0xc8102e, second: 0x1f8a3e },
  shock: { main: 0x1f7a3e, second: 0xc8102e }, katana: { main: 0xf4f0ea, second: 0xc8102e },
};
// a receiver's side, for stripes: [half width, y, z from, z to]
const XMAS_RECV = { ar: [0.034, 0.035, -0.11, 0.15], smg: [0.031, 0.02, -0.07, 0.2], pistol: [0.0175, 0.035, -0.02, 0.15], shotgun: [0.0285, 0.02, -0.08, 0.13], sniper: [0.026, -0.005, 0.13, 0.44], shock: [0.036, 0.02, -0.1, 0.22], rocket: [0.067, 0.06, -0.38, 0.58] };
const XmasGuns = {
  wanted(wrap) { return wrap === XMAS_CANDY_WRAP || (Xmas.live && wrap === 0x3a3a42); },
  deco(type, L, B, C, o) {
    const candy = o.wrap === XMAS_CANDY_WRAP, P = candy ? { main: 0xf4f0ea, second: 0xc8102e } : XMAS_GUN[type]; if (!P) return;
    const gold = 0xe0b443, white = 0xf6f8fc, icy = 0x8fd0ff, map = new Map();
    for (const k of [1, 0.82, 0.92, 0.85, 1.05, 0.9, 0.72, 0.6]) map.set(shadeHex(o.body, k), shadeHex(P.main, k));
    map.set(0x4a5a3a, P.main);                                                                       // the rocket launcher's olive tube
    for (const k of [1, 0.72]) map.set(shadeHex(0x7a4a26, k), shadeHex(P.second, k));                // wood
    map.set(0x25262b, P.second);                                                                     // polymer grips and stocks
    if (type === 'shock') map.set(0x23272e, P.main);
    if (type === 'katana') { map.set(0x17131a, P.main); map.set(0xc9ced6, 0xcfe6f6); }              // candy-cane handle, icy blade
    for (const e of L) if (e[1] !== o.acc && map.has(e[1])) e[1] = map.get(e[1]);
    const det = o.detail, rv = XMAS_RECV[type];
    // stripes down each side of the receiver: candy cane in red and white, gold engraving on the others
    if (rv && (candy || type === 'shotgun' || type === 'pistol')) { const [hx, y, z0, z1] = rv, col = candy || type === 'shotgun' ? 0xc8102e : gold, n = Math.max(3, Math.round((z1 - z0) / 0.05)); for (let i = 0; i < n; i++) for (const sx of [-1, 1]) B(0.003, type === 'pistol' ? 0.03 : 0.07, type === 'pistol' ? 0.006 : 0.016, sx * hx, y, z0 + (i + 0.5) * (z1 - z0) / n, col, 0.7); }
    if (candy) return;
    if (type === 'ar') {
      for (const z of [0.23, 0.41]) C(0.0395, 0.014, 0, 0.03, z, gold, 0.0395, 10);
      if (det) for (const sx of [-1, 1]) { B(0.002, 0.006, 0.22, sx * 0.034, 0.06, 0.02, gold); for (const z of [-0.33, -0.28]) B(0.004, 0.024, 0.024, sx * 0.024, 0.0, z, white, Math.PI / 4); }
      C(0.016, 0.03, 0, -0.035, 0.44, gold, 0.022, 10, 'y');                                         // a little bell under the front sight
    } else if (type === 'smg') {
      for (let i = 0; i < 4; i++) C(0.0235, 0.022, 0, 0.02, 0.23 + i * 0.044, i % 2 ? white : 0xc0202a, 0.0235, 10);
      C(0.014, 0.026, 0, -0.095, 0.21, gold, 0.02, 10, 'y');
      if (det) for (const sx of [-1, 1]) B(0.004, 0.02, 0.02, sx * 0.031, 0.03, 0.12, white, Math.PI / 4);
    } else if (type === 'shotgun') {
      for (let z = 0.18; z < 0.62; z += 0.06) C(0.0172, 0.024, 0, 0.046, z, 0xc8102e, 0.0172, 10);
      if (det) for (const sx of [-1, 1]) B(0.004, 0.026, 0.026, sx * 0.024, -0.04, -0.3, icy, Math.PI / 4);
    } else if (type === 'sniper') {
      const patches = [[-0.005, 0.2, 0.05, icy], [-0.005, 0.33, 0.04, 0xb8c4d0], [-0.01, -0.22, 0.05, icy], [-0.06, -0.33, 0.04, 0xb8c4d0], [0.04, -0.27, 0.035, icy]];
      for (const [y, z, l, col] of patches) B(0.054, 0.026, l, 0, y, z, col);
      for (const z of [-0.06, 0.12]) C(0.0225, 0.012, 0, 0.115, z, icy, 0.0225, 12);
      for (const z of [0.3, 0.5, 0.7]) C(0.0135, 0.016, 0, 0.03, z, white, 0.0135, 8);
    } else if (type === 'pistol') {
      B(0.036, 0.006, 0.05, 0, 0.058, -0.0, 0x1f7a3e); C(0.008, 0.01, 0, 0.064, 0.0, 0xd8202e, 0.008, 6, 'y');   // a sprig of holly on the slide
    } else if (type === 'rocket' || type === 'shock') {
      const r = type === 'rocket' ? 0.067 : 0.052, y = type === 'rocket' ? 0.06 : 0.03, z = type === 'rocket' ? 0.1 : 0.06, len = type === 'rocket' ? 1.0 : 0.36;
      C(r + 0.002, 0.05, 0, y, z, gold, r + 0.002, 14);
      B(0.03, 0.004, len, 0, y + r + 0.002, z, gold); B(0.03, 0.004, len, 0, y - r - 0.002, z, gold);
      for (const s of [-1, 1]) L.push([new THREE.TorusGeometry(0.035, 0.012, 5, 10).rotateY(s * 0.9).translate(s * 0.03, y + r + 0.03, z), gold]);
    } else if (type === 'katana') {
      for (let z = -0.13; z < 0.1; z += 0.05) C(0.0185, 0.018, 0, 0, z, 0xc8102e, 0.0185, 8);
    }
  },
};

// ---- the Christmas Takeover back bling and harvest tool
const XmasCos = {
  pack(id, K, c, Z) {
    if (id === 'giftsack') {   // a full sack tied with gold cord, presents poking out of the top
      K.sph(0.3, 0, -0.02, Z - 0.02, c, 0.95, 1.05, 0.7); K.sph(0.17, 0, 0.27, Z - 0.02, c, 0.8, 0.6, 0.65);
      K.tor(0.1, 0.022, 0, 0.32, Z - 0.02, 0xe0b443, Math.PI / 2, 0, 0);
      K.box(0.14, 0.14, 0.14, -0.06, 0.42, Z, 0x1f8a4a, 0, 0.4, 0); K.box(0.15, 0.03, 0.03, -0.06, 0.42, Z, 0xffd24a, 0, 0.4, 0);
      K.box(0.11, 0.12, 0.11, 0.08, 0.44, Z - 0.04, 0x3a6fd8, 0, -0.3, 0); K.box(0.03, 0.125, 0.115, 0.08, 0.44, Z - 0.04, 0xffffff, 0, -0.3, 0);
      for (const [x, y] of [[-0.15, 0.05], [0.12, -0.1], [-0.05, -0.2], [0.16, 0.12]]) K.oct(0.03, 0.03, 0.01, x, y, Z - 0.23, 0xffffff);
    }
  },
  pick(id, K, pc) {
    if (id === 'candycane') {   // a giant candy cane, the hook is the striking end
      const R = Math.PI / 2;
      for (let i = 0; i < 10; i++) K.cyl(0.04, 0.04, 0.09, 0, 0, -0.05 + i * 0.09, i % 2 ? 0xf6f6f2 : pc.c, R, 0, 0, 12);
      for (let i = 0; i < 9; i++) K.tor(0.16, 0.04, 0, 0.16, 0.85, i % 2 ? 0xf6f6f2 : pc.c, 0, R, i * Math.PI / 6, Math.PI / 6 + 0.01);   // the hook, in stripes
      K.tor(0.12, 0.012, 0, 0, 0.0, 0x1f8a4a); K.sph(0.035, 0.04, 0.03, 0.0, 0xd8202e);   // a ribbon and a bow at the grip
    }
  },
};

// ---- falling snow round the camera, and now and then a light snowstorm (wind and more flakes, never thicker fog)
const XmasSnow = {
  pts: null, N: 0, t: 0, storm: 0, next: 150, wind: 0,
  make() {
    this.N = GFX.fast || Perf.on ? 700 : 1800;
    const pos = new Float32Array(this.N * 3), cam = camera.position;
    for (let i = 0; i < this.N; i++) { pos[i * 3] = cam.x + rnd(-30, 30); pos[i * 3 + 1] = cam.y + rnd(-12, 22); pos[i * 3 + 2] = cam.z + rnd(-30, 30); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(c);
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.12, map: tex, transparent: true, opacity: 0.85, depthWrite: false, color: 0xffffff }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 3; scene.add(this.pts);
  },
  update(dt) {
    const on = Xmas.live && W.theme && W.theme.xmas && Match.state === 'play';
    if (!on) { if (this.pts) this.pts.visible = false; return; }
    if (!this.pts) this.make();
    this.pts.visible = true; this.t += dt;
    // a light snowstorm for about 35 seconds every 4 to 7 minutes
    if (this.storm > 0) { this.storm -= dt; if (this.storm <= 0) this.next = 240 + Math.random() * 180; }
    else if ((this.next -= dt) <= 0) this.storm = 35;
    const k = this.storm > 0 ? Math.min(1, Math.min(35 - this.storm, this.storm) / 6) : 0;
    this.wind = lerp(0.6, 6.5, k);
    this.pts.geometry.setDrawRange(0, Math.round(this.N * lerp(0.45, 1, k)));
    const a = this.pts.geometry.attributes.position.array, cam = camera.position, fall = lerp(1.4, 2.6, k);
    for (let i = 0; i < a.length; i += 3) {
      a[i + 1] -= dt * (fall + (i % 5) * 0.12); a[i] += dt * (this.wind + Math.sin(this.t * 0.7 + i) * 0.5); a[i + 2] += dt * Math.cos(this.t * 0.5 + i * 0.3) * 0.4;
      let dx = a[i] - cam.x, dy = a[i + 1] - cam.y, dz = a[i + 2] - cam.z;
      if (dx > 30) a[i] -= 60; else if (dx < -30) a[i] += 60;
      if (dz > 30) a[i + 2] -= 60; else if (dz < -30) a[i + 2] += 60;
      if (dy < -12) a[i + 1] += 34; else if (dy > 22) a[i + 1] -= 34;
      dx = a[i] - cam.x; dy = a[i + 1] - cam.y; dz = a[i + 2] - cam.z;
      if (dx * dx + dy * dy + dz * dz < 16) a[i + 1] += 30;   // never right in front of your eyes (or your scope)
    }
    this.pts.geometry.attributes.position.needsUpdate = true;
  },
};
