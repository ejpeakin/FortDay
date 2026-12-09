// =====================================================================
//  The Christmas Stocking back bling (it replaced the Gift Sack: same item, so everyone who bought it keeps it).
//  The model is "Christmas Stocking" by Duznot (CC BY 4.0, credited in Settings), packed in src/77d_stocking_data.js
//  by tools/stocking_model.py. One shared geometry and material; every character wearing it gets its own mesh.
// =====================================================================
const StockingPack = {
  geo: null, mat: null,
  build() {
    const e = STOCKING_MODEL, bin = atob(STOCKING_B64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    let o = 0; const nv = e.nv;
    const q = new Int16Array(u8.buffer, o, nv * 3); o += nv * 6;
    const n = new Int8Array(u8.buffer, o, nv * 3); o += nv * 3; o += o % 2;
    const t = new Uint16Array(u8.buffer, o, nv * 2); o += nv * 4;
    const f = new Uint16Array(u8.buffer, o, e.nf * 3);
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2);
    for (let i = 0; i < P.length; i++) { P[i] = q[i] * e.s; N[i] = n[i] / 127; }
    for (let i = 0; i < U.length; i++) U[i] = t[i] / 65535;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(f), 1)); g.computeBoundingSphere(); this.geo = g;
    const img = new Image(), tx = new THREE.Texture(img); tx.flipY = false;   // the model's texture coordinates count from the top
    img.onload = () => { tx.needsUpdate = true; }; img.src = 'data:image/jpeg;base64,' + STOCKING_TEX;
    this.mat = new THREE.MeshLambertMaterial({ map: tx, side: THREE.DoubleSide });
  },
  // hung on the back: about 0.62 m tall (in the back bling's own space), opening up, a slight tilt
  mesh() {
    if (!this.geo) this.build();
    const m = new THREE.Mesh(this.geo, this.mat); m.castShadow = true;
    m.scale.setScalar(0.62); m.position.set(0, 0.36, -0.24); m.rotation.set(0, 0, 0.12);
    return m;
  },
};
