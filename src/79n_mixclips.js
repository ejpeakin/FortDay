// =====================================================================
//  Uploaded Mixamo animations on the normal body (and every detailed body posed from it), made by
//  tools/mixamo_clips.py into assets/anims.glb:
//    Idle_Mx              standing still (BIG CHUNGUS keeps his own)
//    Walk_Mx, Run_Mx      walking, and running at the normal pace (sprinting keeps the old Sprint clip)
//    JumpDown_Air / _Land dropping from a height: the fall pose, then a crouching landing
//    Jump_Mx              a jump: knees tucked up in the air, legs down again to land
//    Grab_Mx              crouching down to pick something up off the floor (E, and bots taking loot)
//    HitReact             a flinch when hit
//    Crawl_Low            crawling while knocked down
//    DrawSword            pulling out a blade (the katana and other melee weapons)
//    SwordAttack          a blade's swing: the whole body when standing, the upper body while moving
//    HipHop               the Hip Hop emote (J; the only emote in the game)
//  Until the file has loaded (or where it can't), the old clips play instead.
// =====================================================================
const MX_WALK_PACE = 1.44, MX_RUN_PACE = 4.5, MX_CRAWL_PACE = 0.65;   // m/s each clip covers at its own speed
const MX_JUMP_TS = 1.1, MX_GRAB_TS = 2.6, MX_GRAB_T = 2.43 / 2.6;   // (the pick-up clip's 2.43 s, played in about 0.93 s)   // (the jump clip's 0.67 s in the air, a little quicker)
const MX_DROP_H = 2.2, MX_DROP_LAND = 0.47, MX_HIT_T = 0.73, MX_DRAW_T = 0.5, MX_SLASH_TS = 1.75;   // (the swing clip's 1.2 s, sped up to about 0.69 s)
const ExtraClips = {
  state: 'idle', anims: null, added: false, url: 'assets/anims.glb',
  load() {
    if (this.state !== 'idle' || typeof THREE === 'undefined' || !THREE.GLTFLoader) return; this.state = 'loading';
    new THREE.GLTFLoader().load(this.url, g => { this.anims = g.animations; this.state = 'ready'; this.add(); },
      undefined, e => { this.state = 'failed'; console.warn('Extra animations failed to load', e); });
  },
  // split each clip into the lower- and upper-body halves the normal body plays (like its own clips)
  add() {
    if (this.added || this.state !== 'ready' || !CharModel.UPPER) return;
    for (const c of this.anims) {
      const L = [], U = [];
      for (const t of c.tracks) (CharModel.UPPER.test(t.name.split('.')[0]) ? U : L).push(t);
      CharModel.clips[c.name] = { L: new THREE.AnimationClip(c.name + '|L', c.duration, L), U: new THREE.AnimationClip(c.name + '|U', c.duration, U), dur: c.duration };
    }
    this.added = true;
  },
  ok(n) { return this.added && !!CharModel.clips[n]; },
  // every frame for every animated body: drops, hits and blades coming out
  track(R, a, dt) {
    if (!this.added) { if (this.state === 'idle') this.load(); return; }
    const st = R.st, air = !a.onGround && a.state === 'ground' && !a.inWater && !a.vehicle;
    if (air) { if (!st.mxAir) { st.mxAir = true; st.mxTop = a.pos.y; st.mxJump = a.vel.y > 1; st.mxJumpNew = st.mxJump; } else st.mxTop = Math.max(st.mxTop, a.pos.y); }
    else if (st.mxAir) { st.mxAir = false; if (a.alive && a.state === 'ground' && !a.inWater && st.mxTop - a.pos.y > MX_DROP_H && !a.longJ) { st.mxLand = MX_DROP_LAND; st.mxLandNew = true; } }
    st.mxLand = Math.max(0, (st.mxLand || 0) - dt);
    // hit: health or shield went down (works for players online too, whose numbers arrive from their games)
    const life = a.hp + (a.shield || 0);
    if (st.mxLife != null && life < st.mxLife - 0.5 && a.alive && !st.fresh) { st.mxHit = MX_HIT_T; st.mxHitNew = true; }
    st.mxLife = life; st.mxHit = Math.max(0, (st.mxHit || 0) - dt);
    // picked something up off the floor (a.grabN counts pick-ups: playerTakePickup, bots)
    if ((a.grabN || 0) !== (st.mxGrabN || 0)) { if (a.alive && a.onGround && !a.inWater) { st.mxGrab = MX_GRAB_T; st.mxGrabNew = true; } st.mxGrabN = a.grabN || 0; }
    st.mxGrab = Math.max(0, (st.mxGrab || 0) - dt);
    // a blade comes out
    const it = a.inv && a.inv[a.slot], w = it && it.kind === 'weapon' ? it.wid : null;
    if (w !== st.mxWid) { if (w && WEAPONS[w].melee && st.mxWid !== undefined && a.alive) { st.mxDraw = MX_DRAW_T; st.mxDrawNew = true; } st.mxWid = w; }
    st.mxDraw = Math.max(0, (st.mxDraw || 0) - dt);
    // a blade swings (each swing restarts the clip)
    if ((a.slashT || 0) > (st.mxSlashLast || 0) + 0.01 && w && WEAPONS[w].melee) { st.mxSlash = 1.2 / MX_SLASH_TS; st.mxSlashNew = true; st.mxDraw = 0; }
    st.mxSlashLast = a.slashT || 0; st.mxSlash = Math.max(0, (st.mxSlash || 0) - dt);
  },
  // falling from a height (not a hop): the fall pose
  dropping(R, a) { const st = R.st; return this.ok('JumpDown_Air') && st.mxAir && a.vel.y < -4 && st.mxTop - a.pos.y > 1.2 && !a.longJ && !(a.winQ > 0); },
};
