// =====================================================================
//  The island's trees and rocks (made by tools/map_models.py from the uploaded tree pack and rocks, packed in
//  src/77c_mapmodels_data.js). Every island uses them: 7 trees (their own trunks and branches, with soft clumps of leaves
//  where their leaves were and a light cap of snow on each clump), and 8 rocks (a big granite boulder and 7 mossy rocks) with their own colours and light snow.
//  Unpacked once; each island build gets its own copies because a match throws its geometry away when it ends.
// =====================================================================
const MapModels = {
  _m: null,
  unpack() {
    if (this._m) return this._m;
    const bin = atob(MAP_MODELS_B64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const out = { tree: [], rock: [] };
    for (const e of MAP_MODELS) {
      let o = e.off; const nv = e.nv;
      const q = new Int16Array(u8.buffer, o, nv * 3); o += nv * 6;
      const n = new Int8Array(u8.buffer, o, nv * 3); o += nv * 3;
      const c = new Uint8Array(u8.buffer, o, nv * 3); o += nv * 3; o += o % 2;
      const f = new Uint16Array(u8.buffer, o, e.nf * 3);
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3);
      for (let i = 0; i < P.length; i++) { P[i] = q[i] * e.s; N[i] = n[i] / 127; C[i] = c[i] / 255; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(f), 1)); g.computeBoundingSphere();
      out[e.kind].push({ geo: g, h: e.h, name: e.name });
    }
    return (this._m = out);
  },
  // the forest's kinds, in the same shape treeDefs() gave: geometry, height, trunk radius, how often it is picked
  trees() { return this.unpack().tree.map(t => ({ geo: t.geo.clone(), h: t.h, r: 0.5, w: 1 })); },
  rocks() { return this.unpack().rock.map(r => ({ geo: r.geo.clone(), h: r.h })); },
};
