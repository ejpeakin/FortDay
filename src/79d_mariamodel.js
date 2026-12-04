// =====================================================================
//  Maria, the boss of Maria's Forge, wears her own detailed body (assets/maria.glb, made by tools/maria_model.py
//  from the uploaded character, with everything that was yellow repainted blood red and red).
//  It works exactly like Juice Earth's body (src/79c_juicemodel.js): her bones copy the hidden normal body's every
//  frame. She is a bot, so she gets it on the lighter pooled body she borrows when you're near (CharPool); far away
//  she is drawn in her red and black colours like any other bot. Her look carries maria: 1 so guests know her too.
// =====================================================================
const MariaModel = Object.assign(Object.create(JuiceModel), {
  state: 'idle', geos: [], key: 'maria', url: 'assets/maria.glb', height: 1.8, label: 'Maria', map: null,
  wanted(R) { const a = R.actor; return !!(a && a.look && a.look.maria); },
});
