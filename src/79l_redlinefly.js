// =====================================================================
//  Redline flies: the fly key (B) lifts the player wearing Redline into the air, upright and relaxed on his idle (src/79h_redline.js `choose`), with his gold
//  skydive fire (src/79j_redlinesky.js) streaming from his hands and feet. He flies where the camera looks (hold
//  forward; Sprint for full speed, Jump to rise, Crouch to sink). Press the key again and his glider opens to land;
//  touching the ground or water also lands him. Flight is the 'sky' state with a.rlFly set (src/50_physics.js).
// =====================================================================
const RL_FLY_SPEED = 38, RL_FLY_FAST = 70, RL_FLY_LIFT = 18;
const RedlineFly = {
  toggle(a) {
    if (!a || !a.alive || !rlFast(a) || a.vehicle || a.winP || Match.state !== 'play' || a.state === 'bus') return;
    if (a.rlFly) { a.rlFly = false; if (a.state === 'sky') a.state = 'glide'; return; }
    a.rlFly = true; a.state = 'sky'; a.onGround = false; a.crouch = false; a.emote = null; a.longJ = false;
    a.vel.y = Math.max(a.vel.y, 22); a.noFallT = Match.time + 3;
    FX.burst(a.pos.x, a.pos.y + 0.3, a.pos.z, 0xffd34a, 18, 6, 0.6, 0.16, -1);
    Sfx.tone(320, 0.25, 'triangle', 0.08, 600); Cam.shake = Math.max(Cam.shake || 0, 0.08);
  },
  // the 'sky' state while flying: [speed, accel], and the climb or dive set on a.vel.y
  move(a, inp, dt) {
    const p = a.pitch || 0, go = inp.f > 0.1, sp = inp.sprint ? RL_FLY_FAST : RL_FLY_SPEED;
    a.dive = lerp(a.dive || 0, go ? 0.04 : 0, Math.min(1, dt * 4));   // upright and relaxed (the tilt is 0.08 + 1.05 x this, src/79_charmodel.js)
    const vy = (go ? Math.sin(p) * sp * inp.f : 0) + (inp.jump ? RL_FLY_LIFT : 0) - (inp.crouch ? RL_FLY_LIFT : 0);
    a.vel.y = lerp(a.vel.y, vy, Math.min(1, dt * 3));
    return [go ? sp * Math.max(0.15, Math.cos(p)) : sp * 0.5, 3];
  },
};
