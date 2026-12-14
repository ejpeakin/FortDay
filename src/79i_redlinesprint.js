// =====================================================================
//  Redline's sprint aura: while he sprints he blazes along like a comet.
//  - A gold flame wraps his whole body: a glowing copy of each piece of him, bound to his bones, pushed out along its
//    surface and licking backwards, flickering with rising flame noise, brightest at its rim (an inner glow and a wider,
//    softer outer one).
//  - A long ragged gold tail streams out behind him from his chest: a ribbon through where he has just been, facing
//    the camera, with flames racing along it, a white-hot core and darker inked edges (to match the cel-shaded look).
//    Close to the camera it fades away, so your own tail never blocks your view when you sprint.
//  - Gold and white sparks fly off him.
//  - Breaking into a sprint ignites it: a gold shockwave ring bursts out at his feet with a burst of sparks.
//  It all fades out over a moment when he stops sprinting. Only Redline has it (RedlineModel.pose calls update).
// =====================================================================
const RLS_N = 40, RLS_LIFE = 0.55, RLS_SPARKS = 220;
const RLS_NOISE = `
float fdH( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float fdNz( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( fdH( i ), fdH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( fdH( i + vec2( 0.0, 1.0 ) ), fdH( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
float fdFbm( vec2 p ) { return 0.55 * fdNz( p ) + 0.3 * fdNz( p * 2.1 + 7.3 ) + 0.15 * fdNz( p * 4.3 + 3.1 ); }
`;
const _rlsV = new THREE.Vector3(), _rlsV2 = new THREE.Vector3(), _rlsV3 = new THREE.Vector3(), _rlsV4 = new THREE.Vector3(), _rlsV5 = new THREE.Vector3(), _rlsQ = new THREE.Quaternion();
const RedlineSprint = {
  T: { value: 0 },   // (the flames' clock, shared by everyone's aura)
  update(R, a, J, dt) {
    let S = J.spr;
    const sp = Math.hypot(a.vel.x, a.vel.z);
    const want = !!(a.alive && !R.lite && R.root.parent && (a.state === 'ground' || a.longJ) && !a.crawl && !a.inWater && !a.emote && sp > 7.2 && (a.sprinting || sp > 8.2 || J.sprK > 0.5));
    if (!S) { if (!want) return; S = J.spr = this.build(R, J); }
    if (!S) return;
    if (dt > 0) this.T.value = (this.T.value + dt) % 1000;
    S.last = performance.now();
    if (want && !S.was) this.ignite(R, J, S);
    S.was = want;
    S.k = clamp(S.k + (want ? dt * 4.5 : -dt * 2.2), 0, 1);
    // the flame around him: it flares up as it lights (a quick overshoot), then breathes
    S.pop = Math.max(0, S.pop - dt * 3);
    S.kU.value = S.k * (1 + 0.45 * Math.sin(Math.min(1, 1 - S.pop) * Math.PI) * (S.pop > 0 ? 1 : 0));
    for (const m of S.aura) m.visible = S.k > 0.002;
    this.tail(R, J, S, dt, want);
    this.sparks(R, J, S, dt, want);
    this.rings(S, dt);
    if (!want && S.k <= 0 && !S.live && !S.rg.some(r => r.t < 1)) { S.tl.visible = false; S.pt.visible = false; }
  },
  // ---- the flame around his body
  auraMat(S, outer, sway) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, skinning: true, transparent: true, depthWrite: false, blending: outer ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.FrontSide });
    m.onBeforeCompile = sh => {
      if (sway) sway(sh);
      sh.uniforms.fdT = this.T; sh.uniforms.fdK = S.kU;
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'uniform float fdT;\nuniform float fdK;\nvarying vec3 fdN;\nvarying vec3 fdV;\nvarying float fdF;\n' + RLS_NOISE + 'void main() {')
        .replace('#include <begin_vertex>', '#include <beginnormal_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>')
        .replace('#include <skinning_vertex>', `#include <skinning_vertex>
  vec3 fdNo = normalize( objectNormal );
  float fdW = fdFbm( vec2( transformed.x * 7.0 + transformed.z * 3.0, transformed.y * 5.0 - fdT * 6.0 ) );
  float fdBk = max( 0.0, -fdNo.z );   // (the side facing backwards streams out behind him)
  float fdS = ${outer ? '1.45' : '0.45'};
  transformed += fdNo * fdK * fdS * ( 0.03 + 0.07 * fdW );
  transformed.z -= fdK * fdS * fdBk * fdBk * ( 0.1 + 0.45 * fdW );
  transformed.y += fdK * fdS * ( 0.04 + 0.2 * fdW * fdW ) * max( 0.0, fdNo.y + 0.35 );
  fdF = fdW;`)
        .replace('#include <project_vertex>', '#include <project_vertex>\n  fdN = normalize( normalMatrix * fdNo );\n  fdV = normalize( -mvPosition.xyz );');
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float fdK;\nvarying vec3 fdN;\nvarying vec3 fdV;\nvarying float fdF;\nvoid main() {')
        .replace('vec4 diffuseColor = vec4( diffuse, opacity );', outer ? `
  float fdR = 1.0 - abs( dot( normalize( fdN ), normalize( fdV ) ) );
  float fdA = clamp( fdK, 0.0, 1.0 ) * smoothstep( 0.25, 0.8, fdR + ( fdF - 0.5 ) * 0.6 ) * 0.6;
  vec3 fdC = mix( vec3( 0.85, 0.48, 0.0 ), vec3( 1.0, 0.82, 0.2 ), smoothstep( 0.35, 0.75, fdF ) );
  vec4 diffuseColor = vec4( fdC, fdA );` : `
  float fdR = 1.0 - abs( dot( normalize( fdN ), normalize( fdV ) ) );
  float fdA = clamp( fdK, 0.0, 1.5 ) * ( 0.03 + 1.1 * pow( fdR, 2.4 ) ) * ( 0.55 + 0.7 * fdF );
  vec3 fdC = mix( vec3( 1.0, 0.74, 0.12 ), vec3( 1.0, 0.97, 0.8 ), smoothstep( 0.55, 0.9, fdF ) );
  vec4 diffuseColor = vec4( fdC, fdA );`);
    };
    m.customProgramCacheKey = () => 'fdRlAura' + (outer ? 'O' : 'I') + (sway ? 'S' : '');
    return m;
  },
  build(R, J) {
    const sc = R.root.parent; if (!sc) return null;
    const S = { k: 0, was: false, pop: 0, kU: { value: 0 }, visU: { value: 1 }, last: 0, aura: [], mats: [], pts: [], ts: [], live: 0, rg: [] };
    // (the tail, sparks and ring live in the world, not on him: if he stops being moved, because he is out of sight, gone
    //  or his body was handed to someone else, they hide instead of hanging frozen in the air)
    S.check = () => { S.visU.value = R.root.visible && R.root.parent && J.spr === S && performance.now() - S.last < 250 ? 1 : 0; };
    // the flame: two glowing copies of every piece of him (a tight bright one, and a wider, softer one around it)
    J.meshes.forEach((m, i) => {
      if (!m.isSkinnedMesh || !m.geometry.attributes.normal) return;
      const sway = i === RedlineModel.coat && J.swPatch ? J.swPatch : null;
      for (const outer of [true, false]) {
        const mat = this.auraMat(S, outer, sway); S.mats.push(mat);
        const h = new THREE.SkinnedMesh(m.geometry, mat); h.bind(m.skeleton, m.bindMatrix);
        h.frustumCulled = false; h.castShadow = false; h.receiveShadow = false; h.userData.fdNoHull = true; h.userData.fdHullOf = m;
        h.renderOrder = outer ? 4 : 5; h.visible = false; m.add(h); S.aura.push(h);
      }
    });
    // the tail: a ribbon through where his chest has just been
    {
      const g = new THREE.BufferGeometry(), N = RLS_N, uv = new Float32Array(N * 2 * 2), ix = [];
      for (let q = 0; q < N; q++) { uv[q * 4] = q / (N - 1); uv[q * 4 + 1] = 0; uv[q * 4 + 2] = q / (N - 1); uv[q * 4 + 3] = 1; }
      for (let q = 0; q < N - 1; q++) { const a0 = q * 2; ix.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
      g.setAttribute('fdUv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('fdE', new THREE.BufferAttribute(new Float32Array(N * 2).fill(1), 1)); g.setIndex(ix);
      const mat = new THREE.ShaderMaterial({
        uniforms: { fdT: this.T, fdK: S.kU, fdLen: { value: 1 }, fdVis: S.visU },
        vertexShader: `attribute vec2 fdUv; attribute float fdE; varying vec2 vUv; varying float vCam;
void main() { vUv = fdUv; vCam = smoothstep( 1.6, 4.2, distance( position, cameraPosition ) ) * fdE; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
        fragmentShader: `uniform float fdT; uniform float fdK; uniform float fdLen; uniform float fdVis; varying vec2 vUv; varying float vCam;
${RLS_NOISE}
void main() {
  float u = vUv.x / max( fdLen, 0.05 ), e = abs( vUv.y * 2.0 - 1.0 );
  if ( u > 1.0 ) discard;
  float n = fdFbm( vec2( u * 6.0 - fdT * 6.5, vUv.y * 2.6 ) ), n2 = fdFbm( vec2( u * 26.0 - fdT * 14.0, vUv.y * 9.0 + 3.0 ) );
  float spike = pow( fdNz( vec2( u * 34.0 - fdT * 9.0, vUv.y > 0.5 ? 1.0 : 5.0 ) ), 3.0 ) * 0.55;   // (flames flicking off its edges)
  float rag = 0.45 + 0.55 * smoothstep( 0.0, 0.3, u );   // (a fuller, rounder flame around him; more ragged further back)
  float edge = e + ( ( n - 0.5 ) * 0.8 + ( n2 - 0.5 ) * 0.5 ) * rag - spike * smoothstep( 0.5, 0.9, e ) + u * 0.22;
  float body = 1.0 - smoothstep( 0.66, 0.78, edge );
  float ink = smoothstep( 0.52, 0.66, edge );
  float core = 1.0 - smoothstep( 0.0, 0.42, e + ( n - 0.5 ) * 0.45 + u * 0.7 );
  vec3 col = mix( vec3( 0.86, 0.5, 0.0 ), vec3( 1.0, 0.82, 0.22 ), smoothstep( 0.35, 0.75, n ) );
  col = mix( col, vec3( 1.0, 0.97, 0.85 ), core );
  col = mix( col, vec3( 0.42, 0.2, 0.0 ), ink * 0.75 );
  float a = body * ( 1.0 - smoothstep( 0.6, 1.0, u ) ) * smoothstep( 0.0, 0.04, u + 0.02 ) * clamp( fdK, 0.0, 1.0 ) * vCam * fdVis;
  if ( a < 0.01 ) discard;
  gl_FragColor = vec4( col, a * 0.94 );
}`,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      });
      S.mats.push(mat); S.lenU = mat.uniforms.fdLen;
      S.tl = new THREE.Mesh(g, mat); S.tl.onBeforeRender = S.check; S.tl.frustumCulled = false; S.tl.renderOrder = 3; S.tl.visible = false; sc.add(S.tl);
    }
    // the sparks
    {
      const g = new THREE.BufferGeometry(), M = RLS_SPARKS;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M * 3), 3));
      g.setAttribute('fdA', new THREE.BufferAttribute(new Float32Array(M * 2), 2));   // (brightness, size)
      const mat = new THREE.ShaderMaterial({
        uniforms: { fdVis: S.visU },
        vertexShader: `attribute vec2 fdA; uniform float fdVis; varying float vA;
void main() { vA = fdA.x * fdVis; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); gl_PointSize = fdA.y * 300.0 / max( -mv.z, 0.5 ); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying float vA;
void main() { float d = length( gl_PointCoord - 0.5 ) * 2.0; if ( d > 1.0 || vA < 0.01 ) discard;
  vec3 c = mix( vec3( 1.0, 0.98, 0.9 ), vec3( 1.0, 0.72, 0.12 ), smoothstep( 0.0, 0.7, d ) );
  gl_FragColor = vec4( c * vA, vA * ( 1.0 - d * d ) ); }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      S.mats.push(mat);
      S.pt = new THREE.Points(g, mat); S.pt.onBeforeRender = S.check; S.pt.frustumCulled = false; S.pt.renderOrder = 6; S.pt.visible = false; sc.add(S.pt);
      S.sp = Array.from({ length: M }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 0, life: 0, s: 0 }));
      S.acc = 0;
    }
    return S;
  },
  // ---- breaking into a sprint: a shockwave ring and a burst of sparks at his feet
  ignite(R, J, S) {
    S.pop = 1;
    const sc = R.root.parent, at = R.root.getWorldPosition(_rlsV).clone();
    let r = S.rg.find(x => x.t >= 1);
    if (!r && S.rg.length < 3) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { fdA: { value: 0 }, fdT: this.T, fdVis: S.visU },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
        fragmentShader: `uniform float fdA; uniform float fdT; uniform float fdVis; varying vec2 vUv;
${RLS_NOISE}
void main() { vec2 c = vUv - 0.5; float d = length( c ) * 2.0, ang = atan( c.y, c.x );
  float w = fdFbm( vec2( ang * 3.0, fdT * 4.0 ) ) * 0.12;
  float ring = smoothstep( 0.62 + w, 0.86, d ) * ( 1.0 - smoothstep( 0.9, 1.0, d ) );
  vec3 col = mix( vec3( 1.0, 0.7, 0.08 ), vec3( 1.0, 0.97, 0.85 ), smoothstep( 0.86, 0.93, d ) );
  float a = ring * fdA * fdVis; if ( a < 0.01 ) discard; gl_FragColor = vec4( col, a ); }`,
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.rotation.x = -Math.PI / 2; m.onBeforeRender = S.check; m.frustumCulled = false; m.renderOrder = 6;
      r = { m, t: 1 }; S.rg.push(r); S.mats.push(mat); sc.add(m);
    }
    if (r) { r.t = 0; r.m.position.copy(at).y += 0.06; r.m.visible = true; }
    for (let i = 0; i < 46; i++) {
      const a2 = Math.random() * Math.PI * 2, s2 = 3 + Math.random() * 5;
      this.spark(S, _rlsV2.set(at.x + Math.cos(a2) * 0.3, at.y + 0.1 + Math.random() * 0.5, at.z + Math.sin(a2) * 0.3), _rlsV3.set(Math.cos(a2) * s2, 1 + Math.random() * 3.5, Math.sin(a2) * s2), 0.35 + Math.random() * 0.35, 0.09 + Math.random() * 0.08);
    }
  },
  rings(S, dt) {
    for (const r of S.rg) {
      if (r.t >= 1) { r.m.visible = false; continue; }
      r.t = Math.min(1, r.t + dt / 0.42); const e = 1 - Math.pow(1 - r.t, 3);
      r.m.scale.setScalar(0.35 + e * 3.2); r.m.material.uniforms.fdA.value = (1 - r.t) * 1.3;
    }
  },
  // ---- the tail
  tail(R, J, S, dt, want) {
    const i = RedlineModel.idx.Spine1; if (i == null) return;
    const now = performance.now() / 1000, P = S.pts, Ts = S.ts;
    R.root.updateMatrixWorld(true);
    const chest = J.bones[i].getWorldPosition(_rlsV);
    // a new point every frame (the newest always where his chest is now); the oldest drop off
    if (!P.length || now - Ts[0] > 1 / 90) { const p = P.length >= RLS_N ? P.pop() : new THREE.Vector3(); if (Ts.length >= RLS_N) Ts.pop(); P.unshift(p.copy(chest)); Ts.unshift(now); }
    else P[0].copy(chest);
    while (P.length > 2 && now - Ts[Ts.length - 1] > RLS_LIFE) { P.pop(); Ts.pop(); }
    S.tl.visible = S.k > 0.002 && P.length > 1;
    if (!S.tl.visible) return;
    // how far along its whole life the tail reaches now (a new tail grows out from him instead of popping in)
    S.lenU.value = clamp((now - Ts[Ts.length - 1]) / RLS_LIFE, 0.05, 1);
    const cam = typeof camera !== 'undefined' && camera ? camera.position : null;
    R.root.getWorldQuaternion(_rlsQ); const right = _rlsV3.set(1, 0, 0).applyQuaternion(_rlsQ);
    const pos = S.tl.geometry.attributes.position, A = pos.array, E = S.tl.geometry.attributes.fdE.array, n = P.length, t = this.T.value;
    const prev = _rlsV4.set(0, 0, 0);
    for (let q = 0; q < RLS_N; q++) {
      const c = Math.min(q, n - 1), P0 = P[c], P1 = P[Math.min(c + 1, n - 1)], P2 = P[Math.max(c - 1, 0)];
      const u = q / (RLS_N - 1);
      // across it, facing the camera; kept turning the same way all along (a flip would twist it into a pinch)
      const d = _rlsV.subVectors(P2, P1); if (d.lengthSq() < 1e-8) d.set(0, 0, -1).applyQuaternion(_rlsQ);
      d.normalize();
      const toC = _rlsV2; if (cam) toC.subVectors(cam, P0).normalize(); else toC.set(0, 0, 1);
      const x = _rlsV5.crossVectors(d, toC); const L = x.length();
      if (L < 1e-3) x.copy(q ? prev : right); else x.divideScalar(L);
      if (q ? x.dot(prev) < 0 : Math.abs(x.y) > 0.5 ? x.y < 0 : x.dot(right) < 0) x.negate();
      prev.copy(x);
      // seen end-on (from right behind him) it fades to a glow, so it never looks like a flat board
      const eo = 1 - 0.75 * clamp((Math.abs(d.dot(toC)) - 0.55) / 0.4, 0, 1);
      E[q * 2] = E[q * 2 + 1] = eo;
      // its shape: snug around him, swelling just behind him, then a long narrowing tail that rises and ripples
      const sw = Math.sin(Math.min(1, u / 0.16) * Math.PI / 2), w = 1.05 * (0.45 + 0.55 * sw) * (1 - 0.72 * Math.pow(u, 0.8)) * (1 + 0.14 * Math.sin(u * 17 - t * 15));
      const lift = u * u * 1.1 + Math.sin(u * 9 - t * 7) * 0.1 * u;
      const o = q * 6;
      A[o] = P0.x - x.x * w; A[o + 1] = P0.y - x.y * w + lift; A[o + 2] = P0.z - x.z * w;
      A[o + 3] = P0.x + x.x * w; A[o + 4] = P0.y + x.y * w + lift; A[o + 5] = P0.z + x.z * w;
    }
    S.tl.geometry.attributes.fdE.needsUpdate = true;
    pos.needsUpdate = true;
  },
  // ---- the sparks
  spark(S, p, v, life, size) {
    let best = null; for (const s of S.sp) if (s.t >= s.life) { best = s; break; }
    if (!best) return;
    best.p.copy(p); best.v.copy(v); best.t = 0; best.life = life; best.s = size;
  },
  sparks(R, J, S, dt, want) {
    if (want && S.k > 0.2 && dt > 0) {
      S.acc += dt * 110 * S.k;
      const rq = R.root.getWorldQuaternion(_rlsQ), base = R.root.getWorldPosition(new THREE.Vector3());
      while (S.acc >= 1) {
        S.acc -= 1;
        const b = J.bones[(Math.random() * J.bones.length) | 0].getWorldPosition(_rlsV2);
        b.x += (Math.random() - 0.5) * 0.35; b.y += (Math.random() - 0.5) * 0.35; b.z += (Math.random() - 0.5) * 0.35;
        if (b.y < base.y + 0.05) b.y = base.y + 0.05;
        const v = _rlsV3.set((Math.random() - 0.5) * 2.2, 0.6 + Math.random() * 2.2, -1 - Math.random() * 3).applyQuaternion(rq);
        this.spark(S, b, v, 0.3 + Math.random() * 0.45, 0.05 + Math.random() * 0.08);
      }
    }
    const pa = S.pt.geometry.attributes.position, aa = S.pt.geometry.attributes.fdA; let live = 0;
    S.sp.forEach((s, j) => {
      if (s.t < s.life) {
        s.t += dt; s.v.y -= 2.5 * dt; s.v.multiplyScalar(Math.max(0, 1 - dt * 2.2)); s.p.addScaledVector(s.v, dt);
        const f = 1 - s.t / s.life; live++;
        pa.array[j * 3] = s.p.x; pa.array[j * 3 + 1] = s.p.y; pa.array[j * 3 + 2] = s.p.z;
        aa.array[j * 2] = Math.max(0, f) * (0.7 + 0.3 * Math.sin(s.t * 40 + j)); aa.array[j * 2 + 1] = s.s * (0.4 + 0.6 * f);
      } else aa.array[j * 2] = 0;
    });
    S.live = live; S.pt.visible = live > 0; pa.needsUpdate = true; aa.needsUpdate = true;
  },
  off(J) {
    const S = J && J.spr; if (!S) return; J.spr = null;
    for (const m of S.aura) if (m.parent) m.parent.remove(m);
    for (const o of [S.tl, S.pt].concat(S.rg.map(r => r.m))) if (o) { if (o.parent) o.parent.remove(o); o.geometry.dispose(); }
    for (const m of S.mats) m.dispose();
  },
};
