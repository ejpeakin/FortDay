// =====================================================================
//  Redline's M4: his own Mythic rifle, only for the player wearing Redline. He gets it at the start of every match
//  and every time he comes back (respawn, Comeback Tower), with RL_M4_AMMO medium ammo, and it never leaves him:
//  it can't be dropped, swapped for something on the floor or on a Playground stand, traded to the Barter Bot or left
//  behind when he's eliminated (the item is `locked`; lootOf skips it, and Pickups.spawn won't put it on the ground).
//  Its model is the uploaded M4 carbine with its launcher and scope, made by tools/m4_model.py into
//  assets/redline_m4.glb. Until that has loaded, and on hosts that can't serve it, it looks like the game's rifle.
// =====================================================================
const RL_M4_AMMO = 90;
const RedlineM4 = {
  state: 'idle', geo: null, url: 'assets/redline_m4.glb',
  mat: new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x4a4a52, side: THREE.DoubleSide }),
  load() {
    if (this.state !== 'idle' || !THREE.GLTFLoader) return; this.state = 'loading';
    const done = g => {
      try {
        let geo = null; g.scene.updateMatrixWorld(true);
        g.scene.traverse(o => { if (o.isMesh && !geo) { geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); } });
        if (!geo || !geo.attributes.color) throw new Error('no coloured mesh');
        geo.computeBoundingSphere(); this.geo = geo; this.state = 'ready';
        // everything showing the stand-in rifle picks the real one up (their keys include gunLook)
        if (typeof HUD !== 'undefined' && HUD.slots) { for (const s of HUD.slots) s._k = null; HUD.dirty = true; }
        if (typeof InvPanel !== 'undefined') InvPanel.dirty = true;
      } catch (e) { this.state = 'failed'; console.warn("Redline's M4 model unavailable", e); }
    };
    const fail = e => { this.state = 'failed'; console.warn("Redline's M4 model failed to load", e); };
    const asText = () => fetch(this.url + '.txt').then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).then(t => {
      const bin = atob(t.trim()), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      new THREE.GLTFLoader().parse(u8.buffer, '', done, fail);
    }).catch(fail);
    new THREE.GLTFLoader().load(this.url, done, undefined, asText);
  },
  // the model for gunModel(), or null while it isn't there (the rifle stands in)
  model() {
    if (this.state === 'idle') this.load();
    if (!this.geo) return null;
    const g = new THREE.Group(), m = new THREE.Mesh(this.geo, this.mat); m.castShadow = true; g.add(m); return g;
  },
  wearer(a) { return !!a && a === player && !!PlayerRig && PlayerRig.outfitId === 'redline'; },
  has(a) { for (let i = 1; i < 6; i++) { const it = a.inv[i]; if (it && it.kind === 'weapon' && it.wid === 'rlm4') return i; } return 0; },
  // every frame in a match: Redline always carries it; anyone else never does
  update() {
    const a = player; if (Match.state !== 'play' || Match.mode === 'tutorial' || !a || !a.alive || !a.inv) return;
    const at = this.has(a);
    if (!this.wearer(a)) { if (at) { a.inv[at] = null; if (a.slot === at) { a.slot = -1; switchSlot(a, 0); } HUD.dirty = true; InvPanel.dirty = true; } return; }
    if (at) return;
    if (this.state === 'idle') this.load();
    let s = a.inv.findIndex((x, k) => k > 0 && !x);
    if (s < 0) {   // a full bag (only after a respawn kit): the last item makes room, at his feet
      s = 5; const old = a.inv[s];
      if (old) Pickups.spawn(old, a.pos.x + Math.sin(a.yaw) * 1.4, a.pos.y, a.pos.z + Math.cos(a.yaw) * 1.4, { drop: true });
    }
    a.inv[s] = Object.assign(makeWeapon('rlm4', 5), { locked: true });
    if (a.ammo) a.ammo.medium = Math.min(999, (a.ammo.medium || 0) + RL_M4_AMMO);
    HUD.dirty = true; InvPanel.dirty = true; if (HUD.slots) for (const sl of HUD.slots) sl._k = null;
  },
};
// what changes how a gun looks beyond its id, rarity and wrap: Redline's M4 once its model has loaded
function gunLook(it) { return it && WEAPONS[it.wid] && WEAPONS[it.wid].m4 && RedlineM4.geo ? 'm4' : ''; }
// the slot a picked-up item takes when the bag is full: the one in your hand, unless that one can never leave you
function unlockedSlot(a) {
  if (a.slot > 0 && !(a.inv[a.slot] && a.inv[a.slot].locked)) return a.slot;
  for (let i = 1; i < 6; i++) if (!(a.inv[i] && a.inv[i].locked)) return i;
  return -1;
}
