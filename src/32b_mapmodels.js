// =====================================================================
//  The island's trees and rocks (made by tools/map_models.py from the uploaded oak and rocks, packed in
//  src/77c_mapmodels_data.js). Every island uses them: the low-poly oak (its trunk and branches wearing the bark
//  picture, its leaf cards wearing a leafy branch picture with see-through edges, light snow on the leaves up top),
//  and 8 rocks (a big granite boulder and 7 mossy rocks) with their own colours and light snow. Among the oaks stand a
//  few tall pines (tools/pine_model.py from the uploaded pine, packed in src/77i_pine_data.js): branch cards wearing a
//  needle picture with see-through edges, a dusting of snow up high, and the oak's bark on the trunk.
//  Unpacked once; each island build gets its own copies because a match throws its geometry away when it ends.
// =====================================================================
const MapModels = {
  _m: null, _mats: null,
  unpack() {
    if (this._m) return this._m;
    const out = { tree: {}, rock: [], pine: {} };
    this._read(MAP_MODELS, MAP_MODELS_B64, out.tree, out.rock);
    this._read(PINE_MODELS, PINE_B64, out.pine, null);
    return (this._m = out);
  },
  _read(list, b64, trees, rocks) {
    const bin = atob(b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    for (const e of list) {
      let o = e.off; const nv = e.nv;
      const q = new Int16Array(u8.buffer, o, nv * 3); o += nv * 6;
      const n = new Int8Array(u8.buffer, o, nv * 3); o += nv * 3;
      const c = new Uint8Array(u8.buffer, o, nv * 3); o += nv * 3; o += o % 2;
      const t = new Uint16Array(u8.buffer, o, nv * 2); o += nv * 4;
      const f = new Uint16Array(u8.buffer, o, e.nf * 3);
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), U = new Float32Array(nv * 2);
      for (let i = 0; i < P.length; i++) { P[i] = q[i] * e.s; N[i] = n[i] / 127; C[i] = c[i] / 255; }
      for (let i = 0; i < U.length; i++) U[i] = t[i] / 65535 * 3;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
      if (e.kind === 'tree') g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(f), 1)); g.computeBoundingSphere();
      if (e.kind === 'tree') trees[e.part] = { geo: g, h: e.h, r: e.r }; else rocks.push({ geo: g, h: e.h, name: e.name });
    }
  },
  _pic(b64, type, repeat) {
    const img = new Image(), tx = new THREE.Texture(img);
    if (repeat) tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
    img.onload = () => { tx.needsUpdate = true; }; img.src = 'data:image/' + type + ';base64,' + b64; return tx;
  },
  // the oak's two materials (kept for the whole session): see-through leaf cards that sway, and bark
  mats() {
    if (this._mats) return this._mats;
    const leafTex = this._pic(MAP_OAK_LEAF, 'png', false), barkTex = this._pic(MAP_OAK_BARK, 'jpeg', true);
    const leaf = coverMat(false, 1e5, 1e6, 0.011); leaf.map = leafTex; leaf.alphaTest = 0.5;
    const bark = coverMat(false, 1e5, 1e6, 0.011); bark.map = barkTex;
    // shadows of the leaves have the leaves' shape, not the cards' squares
    const leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex, alphaTest: 0.5, side: THREE.DoubleSide });
    // the pine's needles: the same kind of see-through cards, swaying a little less (a pine is stiffer)
    const needleTex = this._pic(PINE_NEEDLES, 'png', false), needle = coverMat(false, 1e5, 1e6, 0.007); needle.map = needleTex; needle.alphaTest = 0.5;
    const needleDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: needleTex, alphaTest: 0.5, side: THREE.DoubleSide });
    return (this._mats = { leaf, bark, leafDepth, needle, needleDepth });
  },
  // the forest's kinds, in the same shape treeDefs() gave: geometry, height, trunk radius, how often it is picked,
  // plus the oak's leaves as a second part
  // (w: how many of each, as a share of the forest the island had before: half the oaks it had, a few pines)
  trees() {
    const m = this.unpack(), t = m.tree, p = m.pine;
    return [{ geo: t.bark.geo.clone(), leaves: t.leaf.geo.clone(), h: t.leaf.h, r: t.bark.r, w: 0.5 },
      { geo: p.bark.geo.clone(), leaves: p.leaf.geo.clone(), h: p.leaf.h, r: p.bark.r, w: 0.15, pine: true }];
  },
  rocks() { return this.unpack().rock.map(r => ({ geo: r.geo.clone(), h: r.h })); },
};
