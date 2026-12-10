// =====================================================================
//  Santa's Tree Axe harvest tool (Item Shop): the uploaded hatchet, packed in src/34i_treeaxe_data.js by
//  tools/tree_axe_model.py. A red axe head with a silver edge, a wooden handle, a red-and-white wrapped grip and a gold
//  pommel. Laid out like the other tools: the handle along +z from the grip, the blade toward +y. Shared geometry.
// =====================================================================
const TreeAxe = {
  parts: null,
  build() {
    const D = TREEAXE_DATA, bin = s => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u.buffer; };
    // painted with two small textures mapped straight along the tool, so the bands stay clean whatever the triangles are
    const tex = draw => { const c = document.createElement('canvas'); c.width = 4; c.height = 256; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.magFilter = THREE.LinearFilter; return t; };
    const headTex = tex(x => {   // along the head, poll (0) to blade (255): silver back, red body, a bright silver cutting edge
      x.fillStyle = '#c9d0d8'; x.fillRect(0, 0, 4, 30); x.fillStyle = '#c8202e'; x.fillRect(0, 30, 4, 180); x.fillStyle = '#8f1420'; x.fillRect(0, 206, 4, 6);
      x.fillStyle = '#e6ebf0'; x.fillRect(0, 212, 4, 44); });
    const handleTex = tex(x => {   // along the handle, bottom (0) to top (255): gold pommel, a red-and-white wrapped grip, wood
      x.fillStyle = '#9a6235'; x.fillRect(0, 0, 4, 256); for (let y = 90; y < 256; y += 22) { x.fillStyle = '#7d4c26'; x.fillRect(0, y, 4, 3); }
      for (let y = 10; y < 76; y += 11) { x.fillStyle = ((y - 10) / 11) % 2 ? '#f4f1ea' : '#d8202e'; x.fillRect(0, y, 4, 11); }
      x.fillStyle = '#e0a72e'; x.fillRect(0, 0, 4, 10); x.fillStyle = '#2a6b3a'; x.fillRect(0, 76, 4, 5); });
    const LOOK = {
      head: new THREE.MeshPhongMaterial({ map: headTex, specular: 0x8a8a8a, shininess: 70 }),
      handle: new THREE.MeshPhongMaterial({ map: handleTex, specular: 0x333333, shininess: 25 }),
    };
    this.parts = D.parts.map(p => {
      const P = new Int16Array(bin(p.p)), n = P.length / 3, pos = new Float32Array(P.length), uv = new Float32Array(n * 2); for (let k = 0; k < P.length; k++) pos[k] = P[k] * D.s;
      const ax = p.k === 'head' ? 1 : 2; let lo = 1e9, hi = -1e9; for (let k = 0; k < n; k++) { const v = pos[k * 3 + ax]; if (v < lo) lo = v; if (v > hi) hi = v; }
      for (let k = 0; k < n; k++) { uv[k * 2] = 0.5; uv[k * 2 + 1] = 1 - (pos[k * 3 + ax] - lo) / (hi - lo); }   // (canvas row 0 is the low end) head: along the blade (y); handle: along its length (z)
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin(p.i)), 1)); g.computeVertexNormals(); g.computeBoundingSphere();
      return { geo: g, mat: LOOK[p.k] };
    });
  },
  mesh() {
    if (!this.parts) this.build();
    const g = new THREE.Group(); for (const p of this.parts) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = true; g.add(m); } return g;
  },
};
