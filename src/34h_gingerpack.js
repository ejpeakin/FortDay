// =====================================================================
//  The Gingerbread Man back bling: a big iced gingerbread cookie riding on your back.
//  The model is "Gingerbread Man" by minervinoart (CC BY 4.0, credited in Settings), packed in src/77j_gingerbread_data.js
//  by tools/gingerbread_model.py. One shared geometry and material; every character wearing it gets its own mesh.
// =====================================================================
const GingerPack = {
  geo: null, mat: null,
  build() {
    const e = GINGER_MODEL, bin = atob(GINGER_B64), u8 = new Uint8Array(bin.length);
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
    img.onload = () => { tx.needsUpdate = true; }; img.src = 'data:image/jpeg;base64,' + GINGER_TEX;
    this.mat = new THREE.MeshLambertMaterial({ map: tx, side: THREE.DoubleSide });
  },
  // on the back, iced face out: about 0.95 m tall in the back bling's own space (0.67 m on a character), standing off the
  // shirt's shoulders with its head leaning back a little, and tipped a little to one side
  mesh() {
    if (!this.geo) this.build();
    const m = new THREE.Mesh(this.geo, this.mat); m.castShadow = true;
    m.scale.setScalar(0.95); m.position.set(0, 0.24, -0.38); m.rotation.set(-0.14, 0, -0.12);
    return m;
  },
};
