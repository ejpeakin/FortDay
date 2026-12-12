// =====================================================================
//  Log cabins: every house on the island looks like this one cabin, stretched to the house's size and turned
//  so its door faces the house's door, with a little snow on the roof.
//  The model is "Log Cabin" by Ciolan-T. Sebastian (CC BY 4.0, credited in Settings), packed in
//  src/77f_cabin_data.js by tools/cabin_model.py. Its unit frame: the outside of the log walls spans x and z
//  -0.5..0.5, the floor top is y 0, the door is on the +z gable end.
//  The walls you bump into, the roof you can walk on, the house's health and the loot inside are still made by
//  buildHouse (src/30_world.js); this file only draws the cabins. All of them share a few instanced meshes:
//  a detailed look near you and a lighter one further off, swapped a few times a second.
// =====================================================================
const Cabins = {
  KY: 6.6,       // metres per unit of height: the walls are about 4 m tall, the ridge about 5 m
  list: [], sets: null, _geo: null, _mat: null, t: 0,
  reset() { this.list = []; this.sets = null; CabinWin.reset(); },
  // where the door sits along the front wall (unit frame), and how tall it is
  door() { const d = CABIN_MODEL.door; return { c: (d.x0 + d.x1) / 2, w: d.x1 - d.x0 - 0.06, top: d.top }; },
  // a house asks for a cabin: centre, floor height, door side, size along the door wall and across it
  add(cx, fy, cz, door, along, across) {
    const rot = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 }[door];
    const m = new THREE.Matrix4().compose(new THREE.Vector3(cx, fy, cz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(along, this.KY, across));
    this.list.push({ m, x: cx, y: fy, z: cz, r: Math.max(along, across), dead: false });
    return this.list.length - 1;
  },
  hide(i) { const c = this.list[i]; if (c) { c.dead = true; this.t = 0; } },
  geo() {
    if (this._geo) return this._geo;
    const bin = atob(CABIN_B64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const part = e => {
      let o = e.o; const nv = e.nv;
      const q = new Int16Array(u8.buffer, o, nv * 3); o += nv * 6;
      const n = new Int8Array(u8.buffer, o, nv * 3); o += nv * 3; o += o % 2;
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3);
      for (let i = 0; i < P.length; i++) { P[i] = q[i] * e.s; N[i] = n[i] / 127; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      if (e.a.includes('U')) {
        const t = new Uint16Array(u8.buffer, o, nv * 2); o += nv * 4; const U = new Float32Array(nv * 2);
        for (let i = 0; i < nv; i++) { U[i * 2] = e.um[0] + t[i * 2] / 65535 * e.ur[0]; U[i * 2 + 1] = e.um[1] + t[i * 2 + 1] / 65535 * e.ur[1]; }
        g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      }
      if (e.a.includes('C')) {
        const c = new Uint8Array(u8.buffer, o, nv * 3); o += nv * 3; o += o % 2; const C = new Float32Array(nv * 3);
        for (let i = 0; i < C.length; i++) C[i] = c[i] / 255;
        g.setAttribute('color', new THREE.BufferAttribute(C, 3));
      }
      const f = nv < 65536 ? new Uint16Array(u8.buffer, o, e.nf * 3) : new Uint32Array(u8.buffer, o, e.nf * 3);
      g.setIndex(new THREE.BufferAttribute(nv < 65536 ? new Uint16Array(f) : new Uint32Array(f), 1));
      g.computeBoundingSphere(); return g;
    };
    const look = L => { const o = {}; for (const k in CABIN_MODEL[L]) o[k] = part(CABIN_MODEL[L][k]); if (o.glass) { Object.assign(o, CabinWin.splitGlass(o.glass)); delete o.glass; } return o; };   // (one pane per window, so a broken one can go: src/34k_cabinwindows.js)
    return (this._geo = { near: look('near'), far: look('far') });
  },
  mats() {
    if (this._mat) return this._mat;
    const tex = k => {
      const img = new Image(), tx = new THREE.Texture(img); tx.flipY = false; tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
      img.onload = () => { tx.needsUpdate = true; }; img.src = 'data:image/jpeg;base64,' + CABIN_TEX[k]; return tx;
    };
    const lam = (o) => new THREE.MeshLambertMaterial(Object.assign({ side: THREE.DoubleSide }, o));
    return (this._mat = {
      floor: lam({ map: tex('floor') }), logs: lam({ map: tex('logs') }), roof: lam({ map: tex('roof'), color: 0xd8c8b8 }),
      trim: lam({ vertexColors: true }), glass: lam({ color: 0xcfe6ff, transparent: true, opacity: 0.28, depthWrite: false }),
      snow: lam({ color: 0xf6f9ff, emissive: 0x2a3440 }),
    });
  },
  // after the island is built: one instanced mesh per part and look, big enough for every cabin
  build(group) {
    if (!this.list.length) return;
    const G = this.geo(), M = this.mats(), n = this.list.length; this.sets = {};
    for (const L of ['near', 'far']) {
      const s = this.sets[L] = [];
      for (const k in G[L]) {
        const gl = k.startsWith('glass'), im = new THREE.InstancedMesh(G[L][k], M[gl ? 'glass' : k], n); im.count = 0; im.frustumCulled = false;
        im.castShadow = !gl && k !== 'snow'; im.receiveShadow = !gl; im.userData.win = gl ? parseInt(k.slice(5), 10) : -1;
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(im); s.push(im);
      }
    }
    this.t = 0; this.update(0);
  },
  // a few times a second: cabins near the camera get the detailed look, the rest the light one, the far-off none
  update(dt) {
    if (!this.sets || (this.t -= dt) > 0) return; this.t = 0.3;
    const cp = camera.position, nearD = Perf.on ? 55 : 85, farD = Math.min(View.far + 30, Perf.on ? 260 : 420);
    const near = this.sets.near, cn = near.map(() => 0); let nf = 0;
    for (const c of this.list) {
      if (c.dead) continue;
      const d = Math.hypot(c.x - cp.x, c.z - cp.z) - c.r * 0.5;
      if (d > farD) continue;
      if (d < nearD) { for (let j = 0; j < near.length; j++) { const im = near[j], wi = im.userData.win; if (wi >= 0 && c.broken && c.broken[wi]) continue; im.setMatrixAt(cn[j]++, c.m); } }   // (a broken window's pane is left out)
      else { for (const im of this.sets.far) im.setMatrixAt(nf, c.m); nf++; }
    }
    near.forEach((im, j) => { im.count = cn[j]; im.instanceMatrix.needsUpdate = true; });
    for (const im of this.sets.far) { im.count = nf; im.instanceMatrix.needsUpdate = true; }
  },
};
