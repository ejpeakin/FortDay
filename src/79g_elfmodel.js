// =====================================================================
//  Santa's Slave, a Christmas skin with its own detailed body: a little Christmas elf in a green and red outfit
//  (assets/elf.glb, made by tools/elf_model.py from the uploaded rigged elf, CC0 from grab3d.com).
//  It works like Juice Earth's body (src/79c_juicemodel.js): its bones copy the hidden normal body's every frame and
//  its hands and feet reach for the normal body's, so it runs, builds, holds guns and dances like everyone else.
//  Its skeleton names its spine bones the other way round (Spine02 sits on the hips), so `alias` says which is which.
//  Santa (SantaModel below) is made the same way, from the uploaded rigged Santa Claus (assets/santa.glb, CC0, grab3d.com).
// =====================================================================
const ElfModel = Object.assign(Object.create(JuiceModel), {
  state: 'idle', geos: [], key: 'elf', url: 'assets/elf.glb', height: 1.62, label: "Santa's Slave", map: null,
  alias: { Spine02: 'Spine', Spine01: 'Spine1', Spine: 'Spine2', neck: 'Neck' },
  wanted(R) { return !R.lite && R.outfitId === 'santaslave'; },
  variant() { return ''; },
});
const SantaModel = Object.assign(Object.create(ElfModel), {
  state: 'idle', geos: [], key: 'santaBody', url: 'assets/santa.glb', height: 1.8, label: 'Santa', map: null,
  wanted(R) { return !R.lite && R.outfitId === 'santa'; },
});
