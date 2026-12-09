// =====================================================================
//  Christmas chests: during the Christmas Takeover every chest is a real wrapped gift box.
//  The model is "Gift Box" by MaX3Dd (CC BY 4.0, credited in Settings), cut into a box and a lid that
//  springs open, packed in src/77e_gift_data.js by tools/gift_model.py.
//  Normal chests keep the red paper with gold snowflakes; the Exotic present is teal and the supply drop blue
//  (the same paper with its colours turned round the colour wheel).
// =====================================================================
const GiftChest = {
  _g: null, _mat: {}, _img: null,
  geo() {
    if (this._g) return this._g;
    const M = GIFT_MODEL, bin = atob(GIFT_B64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const part = e => {
      let o = e.o; const nv = e.nv;
      const q = new Int16Array(u8.buffer, o, nv * 3); o += nv * 6;
      const n = new Int8Array(u8.buffer, o, nv * 3); o += nv * 3; o += o % 2;
      const t = new Uint16Array(u8.buffer, o, nv * 2); o += nv * 4;
      const f = new Uint16Array(u8.buffer, o, e.nf * 3);
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2);
      for (let i = 0; i < P.length; i++) { P[i] = q[i] * e.s; N[i] = n[i] / 127; }
      for (let i = 0; i < U.length; i++) U[i] = t[i] / 65535;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(f), 1)); g.computeBoundingSphere(); return g;
    };
    return (this._g = { base: part(M.base), lid: part(M.lid), h: M.h, d: M.d, w: M.w });
  },
  // how far round the colour wheel each kind's paper is turned (degrees)
  HUE: { chest: 0, exotic: 175, supply: 220 },
  mat(kind) {
    if (this._mat[kind]) return this._mat[kind];
    const tx = new THREE.Texture(); tx.flipY = false;   // the model's texture coordinates count from the top
    if (!this._img) { this._img = new Image(); this._img.src = 'data:image/jpeg;base64,' + GIFT_TEX; }
    const img = this._img, deg = this.HUE[kind] || 0;
    const ready = () => {
      if (!deg) { tx.image = img; tx.needsUpdate = true; return; }
      const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
      const x = cv.getContext('2d'); x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, cv.width, cv.height), p = d.data;
      const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);   // the standard hue-rotate matrix
      const m = [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
                 0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283,
                 0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072];
      for (let i = 0; i < p.length; i += 4) {
        const r = p[i], g = p[i + 1], b = p[i + 2];
        p[i] = m[0] * r + m[1] * g + m[2] * b; p[i + 1] = m[3] * r + m[4] * g + m[5] * b; p[i + 2] = m[6] * r + m[7] * g + m[8] * b;
      }
      x.putImageData(d, 0, 0); tx.image = cv; tx.needsUpdate = true;
    };
    if (img.complete && img.naturalWidth) ready(); else img.addEventListener('load', ready);
    return (this._mat[kind] = new THREE.MeshLambertMaterial({ map: tx, side: THREE.DoubleSide }));
  },
  // the chest's parts, in the same shape chestGeo() gives (base, lid hinged at the back top edge), plus its own material and size
  parts(kind) { const G = this.geo(); return { base: G.base, lid: G.lid, mat: this.mat(kind), h: G.h, d: G.d, w: G.w }; },
};
