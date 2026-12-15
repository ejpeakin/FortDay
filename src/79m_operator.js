// =====================================================================
//  Night Operator, a shop skin with its own detailed body: a masked special-forces soldier in green camouflage with a
//  helmet, night-vision goggles, gloves, boots and magazine pouches on his vest (assets/operator.glb, made by
//  tools/operator_model.py from the uploaded rigged soldier; his rifle and the badge patches are left out).
//  It works like the Christmas skins' bodies (src/79g_elfmodel.js): its bones copy the hidden normal body's every frame
//  and its hands and feet reach for the normal body's, so it runs, builds, holds guns and dances like everyone else.
// =====================================================================
const OperatorModel = Object.assign(Object.create(ElfModel), {
  state: 'idle', geos: [], key: 'operatorBody', url: 'assets/operator.glb', height: 1.86, label: 'Night Operator', map: null,
  alias: null, ownFeet: false, packScale: 1, packBack: 0.01, packDown: 0,
  wanted(R) { return !R.lite && R.outfitId === 'operator'; },
});
