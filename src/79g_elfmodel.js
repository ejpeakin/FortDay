// =====================================================================
//  Santa's Slave, a Christmas skin with its own detailed body: a little Christmas elf in a green and red outfit
//  (assets/elf.glb, made by tools/elf_model.py from the uploaded rigged elf, CC0 from grab3d.com).
//  It works like Juice Earth's body (src/79c_juicemodel.js): its bones copy the hidden normal body's every frame and
//  its hands and feet reach for the normal body's, so it runs, builds, holds guns and dances like everyone else.
//  Its skeleton names its spine bones the other way round (Spine02 sits on the hips), so `alias` says which is which.
//  Santa (SantaModel below) is made the same way, from the uploaded rigged Santa Claus (assets/santa.glb, CC0, grab3d.com).
// =====================================================================
const _elV = new THREE.Vector3(), _elV2 = new THREE.Vector3(), _elV3 = new THREE.Vector3();
const ElfModel = Object.assign(Object.create(JuiceModel), {
  state: 'idle', geos: [], key: 'elf', url: 'assets/elf.glb', height: 1.62, label: "Santa's Slave", map: null,
  alias: { Spine02: 'Spine', Spine01: 'Spine1', Spine: 'Spine2', neck: 'Neck' },
  // their spine bones run dead straight up the middle of the body, so bending them to the normal body's curved spine at
  // rest hunched them forward and tipped the head: the back and neck keep their own shape, only the arms and legs are lined up
  ownSpine: ['Spine', 'Spine1', 'Spine2', 'Neck'],
  ownFeet: true,   // their boots keep the angle they were made with (lined up to the normal feet, the toes pointed up)
  wanted(R) { return !R.lite && R.outfitId === 'santaslave'; },
  variant() { return ''; },
  // the backpack hangs on the hidden normal body's back, which is taller than the elf (his head sits 20 cm lower): move it
  // by how far their own neck sits from the normal one, and make it smaller on the elf, so it rests on their back
  packScale: 0.8, packBack: 0, packDown: 0,
  pose(R, a) { JuiceModel.pose.call(this, R, a); this.packFit(R); },
  packFit(R) {
    const pk = R.torsoKit && R.torsoKit.userData.pack, J = R[this.key], ci = this.idx.Neck; if (!pk || ci == null || !pk.parent) return;
    const u = pk.userData; if (!u.p0) { u.p0 = pk.position.clone(); u.s0 = pk.scale.clone(); }
    pk.position.copy(u.p0); pk.scale.copy(u.s0).multiplyScalar(this.packScale); J.root.updateMatrixWorld(true); pk.parent.updateMatrixWorld(true);
    J.bones[ci].getWorldPosition(_elV); R.B.neck_01.getWorldPosition(_elV2);
    pk.getWorldPosition(_elV3).add(_elV).sub(_elV2); pk.position.copy(pk.parent.worldToLocal(_elV3)); pk.position.z -= this.packBack; pk.position.y -= this.packDown;   // (a thicker back pushes it out)
  },
  detach(R) { const pk = R.torsoKit && R.torsoKit.userData.pack; if (pk && pk.userData.p0) { pk.position.copy(pk.userData.p0); pk.scale.copy(pk.userData.s0); } JuiceModel.detach.call(this, R); },
});
const SantaModel = Object.assign(Object.create(ElfModel), {
  state: 'idle', geos: [], key: 'santaBody', url: 'assets/santa.glb', height: 1.8, label: 'Santa', map: null, packScale: 1, packBack: 0.1,
  wanted(R) { return !R.lite && R.outfitId === 'santa'; },
  // his model ties the top of his trousers, his belt and the bottom of his belly mostly to the thigh bones (60% at belt
  // height), so every stride or crouch swung his waist about with his legs: the trousers ballooned out at the hips and
  // folded under the belt. Above the hip joints that pull is handed to the hips instead, fading in from just above the
  // thighs (0.86) to the belt (0.98), so the waist stays put and only the legs below it move.
  geosFor() {
    if (this._gw) return this._gw;
    const hp = this.idx.Hips, lu = this.idx.LeftUpLeg, ru = this.idx.RightUpLeg; if (hp == null || lu == null || ru == null) return this.geos;
    return (this._gw = this.geos.map(g => {
      const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ps = g.attributes.position; if (!si || !sw) return g;
      const out = g.clone(), ss = x => x * x * (3 - 2 * x), n = ps.count;
      // (weights may be stored as normalized whole numbers: work in plain numbers)
      const W = new Float32Array(n * 4), sa = sw.array, sc = sw.normalized ? (sa instanceof Uint8Array ? 255 : sa instanceof Uint16Array ? 65535 : 1) : 1;
      for (let i = 0; i < n * 4; i++) W[i] = sa[i] / sc;
      const I = Uint16Array.from(si.array);
      for (let v = 0; v < n; v++) {
        const t = ss(clamp((ps.getY(v) - 0.86) / 0.12, 0, 1)); if (t <= 0) continue;
        let moved = 0, hipK = -1; const o = v * 4;
        for (let k = 0; k < 4; k++) { const bn = I[o + k], x = W[o + k]; if (bn === lu || bn === ru) { moved += x * t; W[o + k] = x * (1 - t); } else if (bn === hp && x > 0) hipK = k; }
        if (moved <= 0) continue;
        if (hipK < 0) { let lo = 0; for (let k = 1; k < 4; k++) if (W[o + k] < W[o + lo]) lo = k; moved += W[o + lo]; I[o + lo] = hp; W[o + lo] = 0; hipK = lo; }   // (the hips take the smallest slot; its weight joins theirs)
        W[o + hipK] += moved;
      }
      out.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); out.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4));
      return out;
    }));
  },
});
// El Grinch: the uploaded Grinch figure (shizuniik, Sketchfab). It came grey and with no skeleton: tools/grinch_model.py
// gives it one with the same bone names (left is +x), paints his green fur and gives him a face (assets/grinch.glb).
// He is narrow at the shoulders and round below, so the backpack sits lower and closer in.
const GrinchModel = Object.assign(Object.create(ElfModel), {
  state: 'idle', geos: [], key: 'grinchBody', url: 'assets/grinch.glb', height: 1.92, label: 'El Grinch', map: null, alias: null, ownFeet: false, packScale: 0.85, packBack: -0.05, packDown: 0.1,
  wanted(R) { return !R.lite && R.outfitId === 'grinch'; },
  geosFor(v) { return this._withTuft || (this._withTuft = this.geos.concat([this.tuft()])); },
  // the wispy green curl of hair on top of his head: a thick stem out of the scalp that thins to a point and hooks over to
  // one side, with two finer wisps beside it, the same green as his fur at the root and lighter at the tips. It is skinned
  // to his head bone, so it nods, turns and dances with his head.
  tuft() {
    const pos = [], nor = [], col = [], ind = [], hb = this.idx.Head || 0;
    const B = new THREE.Vector3(0, 1.606, -0.152), root = new THREE.Color(0x5e9a26), tip = new THREE.Color(0xb4e070), c = new THREE.Color();
    const strand = (pts, r0, r1, flare) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2]).add(B))), seg = 36, rad = 8;
      const g = new THREE.TubeGeometry(curve, seg, 1, rad, false), gp = g.attributes.position, gn = g.attributes.normal, base = pos.length / 3, P = new THREE.Vector3();
      for (let i = 0; i < gp.count; i++) {
        const u = Math.floor(i / (rad + 1)) / seg; curve.getPointAt(u, P);
        const r = r1 + (r0 - r1) * Math.pow(1 - u, 1.4) + flare * Math.pow(Math.max(0, 1 - u * 5), 2);   // thick at the root, a point at the tip
        pos.push(P.x + (gp.getX(i) - P.x) * r, P.y + (gp.getY(i) - P.y) * r, P.z + (gp.getZ(i) - P.z) * r);
        nor.push(gn.getX(i), gn.getY(i), gn.getZ(i));
        c.copy(root).lerp(tip, Math.min(1, u * 1.25)); col.push(c.r, c.g, c.b);
      }
      const gi = g.index; for (let i = 0; i < gi.count; i++) ind.push(base + gi.getX(i));
      g.dispose();
    };
    strand([[0, -0.012, 0], [0.004, 0.05, 0.002], [-0.004, 0.1, 0], [0.012, 0.145, -0.004], [0.045, 0.168, -0.006], [0.072, 0.158, -0.004], [0.078, 0.132, 0]], 0.02, 0.003, 0.016);   // the main curl
    strand([[-0.004, -0.008, 0.004], [-0.012, 0.05, 0.006], [-0.026, 0.098, 0.004], [-0.022, 0.135, 0], [-0.004, 0.152, -0.002]], 0.008, 0.0015, 0.006);   // a wisp to the left
    strand([[0.006, -0.008, -0.006], [0.018, 0.04, -0.008], [0.03, 0.078, -0.01], [0.05, 0.1, -0.008]], 0.007, 0.0015, 0.005);   // a short one to the right
    const g = new THREE.BufferGeometry(), n = pos.length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(ind);
    const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = hb; sw[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    return g;
  },
});
