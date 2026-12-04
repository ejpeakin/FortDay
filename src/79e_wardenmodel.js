// =====================================================================
//  The Warden, the boss of The Warden's Vault, wears his own detailed armoured body (assets/warden.glb, made by
//  tools/warden_model.py from the uploaded knight: red repainted black, silver and grey white, brown leather black,
//  yellow neon yellow). It works exactly like Maria's body (src/79d_mariamodel.js): his bones copy the hidden normal
//  body's every frame, on the lighter pooled body he borrows when you're near (CharPool). Far away he is drawn in
//  his black, white and neon colours like any other bot. His look carries warden: 1 so guests know him too.
// =====================================================================
const WardenModel = Object.assign(Object.create(JuiceModel), {
  state: 'idle', geos: [], key: 'wardenBody', url: 'assets/warden.glb', height: 1.85, label: 'The Warden', map: null,
  wanted(R) { const a = R.actor; return !!(a && a.look && a.look.warden); },
});
