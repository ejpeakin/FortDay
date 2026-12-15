// =====================================================================
//  Remy, the starting skin, with his own detailed body: a young man in a grey tank top, khaki shorts and white sneakers
//  (assets/remy.glb, made by tools/remy_model.py from the uploaded Mixamo character). It works like the Night Operator's
//  body (src/79m_operator.js): its bones copy the hidden normal body's every frame and its hands and feet reach for the
//  normal body's, so it runs, builds, holds guns and dances like everyone else. His hair is a second piece whose
//  see-through picture edges are cut out (alphaTest) so its strands don't show as solid cards.
// =====================================================================
const RemyModel = Object.assign(Object.create(ElfModel), {
  state: 'idle', geos: [], key: 'remyBody', url: 'assets/remy.glb', height: 1.8, label: 'Remy', map: null,
  alias: null, ownFeet: false, packScale: 0.95, packBack: 0.02, packDown: 0, hairMap: null,
  wanted(R) { return !R.lite && R.outfitId === 'remy'; },
  prepare(g) {
    JuiceModel.prepare.call(this, g);
    const meshes = []; g.scene.traverse(o => { if (o.isSkinnedMesh) meshes.push(o); });
    const h = meshes[1] && meshes[1].material && meshes[1].material.map; if (h) { h.encoding = THREE.LinearEncoding; this.hairMap = h; }
  },
  attach(R) {
    JuiceModel.attach.call(this, R);
    const J = R[this.key], hm = J.meshes[1]; if (!hm || !this.hairMap) return;
    J.hairMat = new THREE.MeshLambertMaterial({ map: this.hairMap, alphaTest: 0.5, side: THREE.DoubleSide, skinning: true });
    hm.material = J.hairMat; hm.castShadow = true;
  },
});
