// =====================================================================
//  Christmas Takeover in the lobby (see src/11_xmas.js for the dates): the title FORTDAY: CHRISTMAS EDITION,
//  the CHRISTMAS EVENT badge, red, green and gold stage lights on a winter-night sky, a big decorated tree with
//  presents, a snowman, snow on the stage, falling snow, a warm glow, a little bell when you change tab,
//  and the limited Christmas Takeover section of the Item Shop. Every button and menu works as before.
// =====================================================================
Object.assign(SKIN_SHOW, { novax: 'airguitar', kringle: 'wave', frosty: 'groove', jingle: 'jacks', rudy: 'groove' });
const XmasLobby = {
  snow: null, bulbs: [],
  pal() {
    if (!Xmas.live) return;
    Object.assign(LOBBY_PAL, { sky: ['#120a30', '#1f1650', '#2a1f62', '#3a2c78', '#4b3a8a'], arcA: 0xd8202e, arcB: 0x1f9a4a, beams: [0xffd27a, 0xffffff], spark: [0xffffff, 0xffe6a8, 0xffd27a], accent: '#ffd27a', glow: '#ff3a4a', ring: 0xffd27a, side: 0x1f9a4a });
  },
  decorate(s) {
    if (!Xmas.live) return;
    const Z = -9, snowC = 0xeef3fb, L = [], G = [];
    // snow on the stage floor and on your platform
    { const g = new THREE.CylinderGeometry(10.95, 10.95, 0.05, 48, 1, false, Math.PI * 0.08, Math.PI * 0.84); g.rotateY(Math.PI); L.push([g.translate(0, -0.3, Z + 1), snowC]); }
    L.push([new THREE.CylinderGeometry(2.09, 2.09, 0.02, 40).translate(0, 0.0, 0), 0xf4f8fd]);
    for (let i = 0; i < 16; i++) { const a = Math.PI * (0.12 + i / 15 * 0.76), r = 10.5 + (i % 3) * 0.2; L.push([new THREE.SphereGeometry(0.6 + (i % 4) * 0.15, 10, 6).scale(1.6, 0.45, 1.2).translate(-r * Math.sin(a), -0.3, Z + 1 - r * Math.cos(a)), snowC]); }   // drifts along the stage's edge
    // the big tree, back left
    const tx = -6.1, tz = -5.6, th = [0x1f6b3a, 0x237a44];
    L.push([new THREE.CylinderGeometry(0.22, 0.3, 0.9, 8).translate(tx, 0.15, tz), 0x5a3a22]);
    let top = 0;
    for (let i = 0; i < 5; i++) { const r = 1.9 - i * 0.34, h = 1.5, y = 0.45 + i * 0.95; L.push([new THREE.ConeGeometry(r, h, 16).translate(tx, y + h / 2, tz), th[i % 2]]); L.push([new THREE.ConeGeometry(r * 0.5, h * 0.28, 16).translate(tx, y + h * 0.86, tz), 0xf4f8fc]); top = y + h; }
    // ornaments and lights in three sets that twinkle in turn
    const cols = [[0xff3a3a, 0xffd23a], [0x3ab8ff, 0xffffff], [0x3aff6a, 0xff7ad8]];
    this.bulbs = cols.map(() => []);
    for (let i = 0; i < 5; i++) for (let k = 0; k < 9; k++) {
      const r = 1.9 - i * 0.34, f = 0.2 + ((k * 7) % 5) / 10, a = k / 9 * TAU + i, rr = r * (1 - f) + 0.06, y = 0.45 + i * 0.95 + 1.5 * f, set = (k + i) % 3;
      this.bulbs[set].push([new THREE.SphereGeometry(k % 2 ? 0.09 : 0.06, 8, 6).translate(tx + Math.cos(a) * rr, y, tz + Math.sin(a) * rr), cols[set][k % 2]]);
    }
    this.bulbs = this.bulbs.map(list => { const m = mergedColored(list); m.material = new THREE.MeshBasicMaterial({ vertexColors: true }); s.add(m); return m; });
    G.push([new THREE.OctahedronGeometry(0.34, 0).scale(1, 1.3, 0.45).translate(tx, top + 0.22, tz), 0xffe066], [new THREE.OctahedronGeometry(0.28, 0).scale(1.3, 0.45, 0.45).translate(tx, top + 0.22, tz), 0xffe066]);
    // presents round the tree and in front of the speakers
    const P = [[0xc8202e, 0xffd24a], [0x1f8a4a, 0xffffff], [0x3a6fd8, 0xffd24a], [0xffd24a, 0xc8202e], [0xf4f4f4, 0xc8202e], [0x8a3fd0, 0xffffff]];
    const gift = (x, z, w, h, k, ry = 0) => {
      const [wc, rc] = P[k % P.length], m = new THREE.Matrix4().makeRotationY(ry), put = (g, c) => L.push([g.applyMatrix4(m).translate(x, -0.28, z), c]);
      put(new THREE.BoxGeometry(w, h, w).translate(0, h / 2, 0), wc); put(new THREE.BoxGeometry(w + 0.02, h + 0.01, w * 0.16).translate(0, h / 2, 0), rc); put(new THREE.BoxGeometry(w * 0.16, h + 0.01, w + 0.02).translate(0, h / 2, 0), rc);
      for (const sx of [-1, 1]) put(new THREE.TorusGeometry(w * 0.15, w * 0.045, 6, 12).rotateY(sx * 0.8).translate(sx * w * 0.1, h + w * 0.1, 0), rc);
    };
    [[-4.6, -4.4, 0.7, 0.55], [-5.4, -3.9, 0.5, 0.42], [-7.3, -4.3, 0.6, 0.7], [-6.6, -3.7, 0.45, 0.35], [-4.9, -6.4, 0.55, 0.5], [-7.6, -6.2, 0.5, 0.45], [6.3, -7.6, 0.6, 0.5], [7.4, -7.0, 0.45, 0.38], [-7.4, -7.8, 0.5, 0.6]].forEach(([x, z, w, h], i) => gift(x, z, w, h + 0.28, i, i * 0.6));
    // a snowman, back right
    { const x = 7.0, z = -5.2, W2 = 0xf6f8fc; L.push([new THREE.SphereGeometry(0.7, 16, 12).translate(x, 0.25, z), W2], [new THREE.SphereGeometry(0.5, 16, 12).translate(x, 1.1, z), W2], [new THREE.SphereGeometry(0.36, 16, 12).translate(x, 1.75, z), W2]);
      for (const sx of [-1, 1]) L.push([new THREE.SphereGeometry(0.045, 8, 6).translate(x + sx * 0.12 - 0.1, 1.83, z + 0.32), 0x16161a]);
      L.push([new THREE.ConeGeometry(0.06, 0.3, 10).rotateX(Math.PI / 2).rotateY(-0.35).translate(x - 0.1, 1.73, z + 0.45), 0xff7a1a]);
      L.push([new THREE.TorusGeometry(0.34, 0.075, 8, 18).rotateX(Math.PI / 2).translate(x, 1.45, z), 0xc8202e], [new THREE.CylinderGeometry(0.34, 0.34, 0.04, 16).translate(x, 2.06, z), 0x16161a], [new THREE.CylinderGeometry(0.22, 0.24, 0.38, 16).translate(x, 2.26, z), 0x16161a], [new THREE.CylinderGeometry(0.245, 0.245, 0.07, 16).translate(x, 2.12, z), 0xc8202e]);
      for (const sx of [-1, 1]) L.push([new THREE.CylinderGeometry(0.025, 0.035, 0.85, 6).rotateZ(sx * 1.05).translate(x + sx * 0.78, 1.3, z), 0x5a3a22]);
    }
    // candy canes either side of the stage
    for (const sx of [-1, 1]) { const x = sx * 3.6, z = -2.2; for (let i = 0; i < 8; i++) L.push([new THREE.CylinderGeometry(0.07, 0.07, 0.18, 10).translate(x, i * 0.18 - 0.15, z), i % 2 ? 0xf6f6f2 : 0xd8202e]); L.push([new THREE.TorusGeometry(0.2, 0.07, 8, 14, Math.PI).translate(x - sx * 0.2, 1.3, z), 0xd8202e]); }
    const m = mergedColored(L); s.add(m);
    if (G.length) { const g = mergedColored(G); g.material = new THREE.MeshBasicMaterial({ vertexColors: true }); s.add(g); }
    // warm golden light by the tree
    const warm = new THREE.PointLight(0xffb86a, 1.3, 13, 1.6); warm.position.set(tx + 1.2, 2.2, tz + 1.6); s.add(warm);
    // falling snow over the whole stage
    const N = 520, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = rnd(-16, 16); pos[i * 3 + 1] = rnd(-1, 13); pos[i * 3 + 2] = rnd(-16, 6); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.08, transparent: true, opacity: 0.9, depthWrite: false })); s.add(this.snow);
  },
  tick(dt, t) {
    if (!this.snow) return;
    const still = Perf.on; this.snow.visible = !still;
    this.bulbs.forEach((m, i) => { const k = still ? 1 : 0.55 + 0.45 * Math.max(0, Math.sin(t * 2.2 - i * 2.1)); m.material.color.setScalar(k); });
    if (still) return;
    const a = this.snow.geometry.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) { a[i + 1] -= dt * (0.7 + (i % 5) * 0.08); a[i] += Math.sin(t * 0.6 + i) * dt * 0.2; if (a[i + 1] < -1) { a[i + 1] = 13; a[i] = rnd(-16, 16); } }
    this.snow.geometry.attributes.position.needsUpdate = true;
  },
  // the title, the event badge, the page title, a bell on tab changes, and the shop opens on the Christmas section
  dom() {
    document.body.classList.toggle('xmas', Xmas.live);
    if (!Xmas.live) return;
    document.title = 'FortDay: Christmas Edition';
    const lg = document.querySelector('#lobby .logo');
    if (lg) { lg.classList.add('xmas'); lg.setAttribute('aria-label', 'FortDay: Christmas Edition'); lg.innerHTML = '<i class="xm-cap" aria-hidden="true"></i><span class="xm-l1">FORT<span>DAY:</span></span><small aria-hidden="true">CHRISTMAS EDITION</small>'; }
    const b = $('xmasBadge'); if (b) b.hidden = false;
    $('tabs').addEventListener('click', e => { if (!e.target.closest('button')) return; Sfx.init(); [1568, 2093, 2637].forEach((f, i) => Sfx.tone(f, 0.22, 'sine', 0.035, 0, i * 0.045)); });   // a little sleigh bell
    Lobby.shopFilter = 'xmas'; { const xi = COS_CATS.map(([k]) => COS[k].find(c => c.xmas && !c.retired && shopSells(c))).find(Boolean); if (xi) Lobby.shopSel = { cat: xi.cat, id: xi.id }; }
  },
  shopHead() {
    return '<div class="xm-shop-head"><b>Christmas Takeover</b><span>Limited Christmas items. In the shop until January 6, then they leave for good. Cosmetic only.</span></div>';
  },
};
