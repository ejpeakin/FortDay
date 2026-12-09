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
  wanted(R) { return !R.lite && R.outfitId === 'santaslave'; },
  variant() { return ''; },
  // the backpack hangs on the hidden normal body's back, which is taller than the elf (his head sits 20 cm lower): move it
  // by how far their own neck sits from the normal one, and make it smaller on the elf, so it rests on their back
  packScale: 0.8, packBack: 0, packDown: 0,
  pose(R, a) {
    JuiceModel.pose.call(this, R, a);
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
});
// El Grinch: the uploaded Grinch figure (shizuniik, Sketchfab). It came grey and with no skeleton: tools/grinch_model.py
// gives it one with the same bone names (left is +x), paints his green fur and gives him a face (assets/grinch.glb).
// He is narrow at the shoulders and round below, so the backpack sits lower and closer in.
const GrinchModel = Object.assign(Object.create(ElfModel), {
  state: 'idle', geos: [], key: 'grinchBody', url: 'assets/grinch.glb', height: 1.92, label: 'El Grinch', map: null, alias: null, packScale: 0.85, packBack: -0.05, packDown: 0.1,
  wanted(R) { return !R.lite && R.outfitId === 'grinch'; },
});
