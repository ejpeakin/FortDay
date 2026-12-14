// =====================================================================
//  Redline's skydive: he dives like a hero (RedlineModel.skyPose: arms reaching out straight ahead, legs streaming
//  behind) and gold fire streams from his hands and feet.
//  - A long wavy ribbon of gold flame streams back from each hand and foot through the air he falls through: white-hot
//    at its heart, darker inked edges (to match the cel-shaded look), ragged flickering tongues toward its end and a
//    soft gold glow around it. They sweep out to his sides, so they never hide him, and ripple as they go.
//  - A glowing white-gold orb engulfs each hand and foot, and two glowing rings spin around each wrist and ankle.
//  - Four-point star sparkles twinkle around him as he falls (they stay with him, drifting slowly up and away).
//  It grows in as he leaves the coach and fades when his glider opens. Only Redline has it (RedlineModel.pose calls
//  update). Its pieces live in the world, not on him: if he stops being moved (out of sight, gone, or his body handed
//  to someone else) they hide instead of hanging frozen in the air (check).
// =====================================================================
const RLK_N = 30, RLK_STARS = 70;
const RLK_LIMBS = [   // [bone, the bone before it (to aim the rings along), flame length (m), flame width (m), wave phase, ring size (m)]
  ['LeftHand', 'LeftForeArm', 3.6, 0.19, 0, 0.12], ['RightHand', 'RightForeArm', 3.6, 0.19, 2.1, 0.12],
  ['LeftFoot', 'LeftLeg', 3.0, 0.16, 3.7, 0.14], ['RightFoot', 'RightLeg', 3.0, 0.16, 5.2, 0.14]];
const _rlkV = new THREE.Vector3(), _rlkV2 = new THREE.Vector3(), _rlkV3 = new THREE.Vector3(), _rlkV4 = new THREE.Vector3(), _rlkV5 = new THREE.Vector3(), _rlkV6 = new THREE.Vector3(), _rlkV7 = new THREE.Vector3();
const _rlkQ = new THREE.Quaternion(), _rlkZ = new THREE.Vector3(0, 0, 1);
const RedlineSky = {
  update(R, a, J, dt) {
    let S = J.hsky;
    const want = !!(a && a.alive && !R.lite && R.root.parent && a.state === 'sky');
    if (!S) { if (!want) return; S = J.hsky = this.build(R, J); if (!S) return; }
    S.last = performance.now();
    if (dt > 0) { S.t += dt; S.tU.value = S.t % 1000; }
    S.k = clamp(S.k + (want ? dt * 2.2 : -dt * 3), 0, 1);
    S.kU.value = S.k;
    // (how big a point of light looks: the screen's height over the view's width at one metre away)
    const cam = typeof camera !== 'undefined' && camera ? camera : null, cv = typeof renderer !== 'undefined' && renderer ? renderer.domElement : null;
    S.pxU.value = (cv ? cv.height : 700) * 0.5 / Math.tan(((cam && cam.fov) || 70) * Math.PI / 360);
    // the way the air rushes past him (against his fall, eased): the flames stream that way
    const v = a.vel, sp = v ? v.length() : 0;
    if (sp > 1) S.dir.lerp(_rlkV.copy(v).multiplyScalar(-1 / sp), Math.min(1, dt * 6)).normalize();
    R.root.updateMatrixWorld(true);
    const on = S.k > 0.002;
    for (const o of S.objs) o.visible = on;
    if (on) { this.flames(R, J, S, cam); this.rings(J, S); this.orbs(J, S); }
    this.stars(R, a, J, S, dt, want);
    if (!want && S.k <= 0 && !S.live) this.off(J);   // all gone: freed (it is built again for the next dive)
  },
  build(R, J) {
    const sc = R.root.parent; if (!sc) return null;
    const S = { k: 0, t: Math.random() * 50, kU: { value: 0 }, visU: { value: 1 }, tU: { value: 0 }, pxU: { value: 500 }, last: 0, dir: new THREE.Vector3(0, 1, 0),
      fl: [], rg: [], mats: [], geos: [], objs: [], live: 0, acc: 0 };
    S.check = () => { S.visU.value = R.root.visible && R.root.parent && J.hsky === S && performance.now() - S.last < 250 ? 1 : 0; };
    const add = (o, mat, order) => { o.onBeforeRender = S.check; o.frustumCulled = false; o.visible = false; o.renderOrder = order; sc.add(o); S.objs.push(o); S.mats.push(mat); S.geos.push(o.geometry); return o; };
    const idx = RedlineModel.idx;
    // ---- the flame ribbons
    RLK_LIMBS.forEach(([n, pn, len, wid, ph], li) => {
      const i = idx[n], pi = idx[pn]; if (i == null || pi == null) return;
      const N = RLK_N, g = new THREE.BufferGeometry(), uv = new Float32Array(N * 4), ix = [];
      for (let q = 0; q < N; q++) { const u = q / (N - 1); uv[q * 4] = u; uv[q * 4 + 1] = 0; uv[q * 4 + 2] = u; uv[q * 4 + 3] = 1; }
      for (let q = 0; q < N - 1; q++) { const a0 = q * 2; ix.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
      g.setAttribute('fdUv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('fdE', new THREE.BufferAttribute(new Float32Array(N * 2).fill(1), 1));
      g.setIndex(ix);
      const mat = new THREE.ShaderMaterial({
        uniforms: { fdT: S.tU, fdK: S.kU, fdVis: S.visU, fdSeed: { value: li * 7.31 + 1.7 } },
        vertexShader: `attribute vec2 fdUv; attribute float fdE; varying vec2 vUv; varying float vCam;
void main() { vUv = fdUv; vCam = smoothstep( 1.0, 2.6, distance( position, cameraPosition ) ) * fdE; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
        fragmentShader: `uniform float fdT; uniform float fdK; uniform float fdVis; uniform float fdSeed; varying vec2 vUv; varying float vCam;
${RLS_NOISE}
void main() {
  float u = vUv.x, e = abs( vUv.y * 2.0 - 1.0 ) / 0.6;   // (the flame fills the middle of the ribbon; its glow the rest)
  float n = fdFbm( vec2( u * 7.0 - fdT * 8.5 + fdSeed, vUv.y * 2.4 ) ), n2 = fdFbm( vec2( u * 22.0 - fdT * 17.0 + fdSeed * 3.0, vUv.y * 8.0 + 3.0 ) );
  float tongue = pow( fdNz( vec2( u * 15.0 - fdT * 11.0 + fdSeed, vUv.y > 0.5 ? 1.0 : 5.0 ) ), 2.2 ) * 0.75 * smoothstep( 0.05, 0.4, u );   // (flames licking off its edges)
  float edge = e + ( ( n - 0.5 ) * 1.0 + ( n2 - 0.5 ) * 0.65 ) * ( 0.4 + 0.6 * u ) - tongue * smoothstep( 0.35, 0.95, e ) + u * u * 0.45;
  float body = 1.0 - smoothstep( 0.8, 0.92, edge );
  float ink = smoothstep( 0.64, 0.8, edge );
  float core = 1.0 - smoothstep( 0.0, 0.5, e + ( n - 0.5 ) * 0.4 + u * 0.62 );
  float hot = 1.0 - smoothstep( 0.2, 0.75, e + ( n2 - 0.5 ) * 0.3 + u * 0.3 );
  vec3 col = mix( vec3( 0.84, 0.46, 0.0 ), vec3( 1.0, 0.8, 0.2 ), clamp( hot + smoothstep( 0.45, 0.8, n ) * 0.5, 0.0, 1.0 ) );
  col = mix( col, vec3( 1.0, 0.98, 0.86 ), core );
  col = mix( col, vec3( 0.42, 0.2, 0.0 ), ink * 0.7 );
  float end = 1.0 - smoothstep( 0.45, 0.95, u + ( n - 0.5 ) * 0.55 + ( n2 - 0.5 ) * 0.25 );
  float fa = body * end * smoothstep( 0.0, 0.04, u );
  float gl = ( 1.0 - smoothstep( 0.25, 1.0, abs( vUv.y * 2.0 - 1.0 ) ) ) * 0.4 * ( 1.0 - smoothstep( 0.25, 0.95, u ) );   // (the soft gold glow around it)
  float k = clamp( fdK, 0.0, 1.0 ) * vCam * fdVis;
  float a = ( fa + gl * ( 1.0 - fa ) ) * k;
  if ( a < 0.01 ) discard;
  gl_FragColor = vec4( mix( vec3( 1.0, 0.76, 0.22 ), col, fa ), a );
}`,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      });
      const m = add(new THREE.Mesh(g, mat), mat, 3);
      S.fl.push({ i, pi, len, wid, ph, side: li % 2 ? -1 : 1, m, pts: Array.from({ length: N }, () => new THREE.Vector3()) });
    });
    // ---- the rings around his wrists and ankles (two each: one at the joint, a smaller one a hand's width up the limb)
    const ringGeo = [new THREE.TorusGeometry(1, 0.2, 10, 44), new THREE.TorusGeometry(1, 0.16, 10, 40)];
    RLK_LIMBS.forEach(([n, pn, len, wid, ph, rad], li) => {
      const i = idx[n], pi = idx[pn]; if (i == null || pi == null) return;
      const mat = new THREE.ShaderMaterial({
        uniforms: { fdT: S.tU, fdK: S.kU, fdVis: S.visU, fdSeed: { value: li * 2.3 } },
        vertexShader: `varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( -mv.xyz ); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float fdT; uniform float fdK; uniform float fdVis; uniform float fdSeed; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main() {
  float f = abs( dot( normalize( vN ), normalize( vV ) ) );   // (1 across the middle of the tube as we see it, 0 at its edges)
  float sweep = 0.6 + 0.4 * sin( vUv.x * 6.2832 * 3.0 - fdT * 9.0 + fdSeed );   // (bright patches racing around it)
  vec3 col = mix( vec3( 0.96, 0.6, 0.04 ), vec3( 1.0, 0.98, 0.86 ), smoothstep( 0.5, 0.95, f ) * sweep );
  float a = ( 0.2 + 0.8 * smoothstep( 0.08, 0.6, f ) ) * clamp( fdK, 0.0, 1.0 ) * fdVis;
  if ( a < 0.01 ) discard;
  gl_FragColor = vec4( col, a );
}`,
        transparent: true, depthWrite: false,
      });
      S.mats.push(mat);
      for (let r = 0; r < 2; r++) {
        const m = new THREE.Mesh(ringGeo[r], mat); m.onBeforeRender = S.check; m.frustumCulled = false; m.visible = false; m.renderOrder = 5; sc.add(m); S.objs.push(m);
        S.rg.push({ m, i, pi, rad: rad * (r ? 0.8 : 1), at: r ? 0.12 : 0.015, ph: ph + r * 1.3, tilt: r ? -1 : 1 });
      }
    });
    S.geos.push(...ringGeo);
    // ---- the glowing orbs around his hands and feet
    {
      const M = S.fl.length, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Math.max(1, M) * 3), 3));
      g.setAttribute('fdA', new THREE.BufferAttribute(new Float32Array(Math.max(1, M) * 2), 2));   // (how strong, how big)
      const mat = new THREE.ShaderMaterial({
        uniforms: { fdVis: S.visU, fdPx: S.pxU },
        vertexShader: `attribute vec2 fdA; uniform float fdVis; uniform float fdPx; varying float vA;
void main() { vA = fdA.x * fdVis; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); gl_PointSize = fdA.y * fdPx / max( -mv.z, 0.5 ); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying float vA;
void main() { float d = length( gl_PointCoord - 0.5 ) * 2.0; if ( d > 1.0 || vA < 0.01 ) discard;
  vec3 c = mix( vec3( 1.0, 0.99, 0.9 ), vec3( 1.0, 0.72, 0.14 ), smoothstep( 0.0, 0.55, d ) );
  gl_FragColor = vec4( c, vA * pow( 1.0 - d, 1.7 ) ); }`,
        transparent: true, depthWrite: false,
      });
      S.orb = add(new THREE.Points(g, mat), mat, 6);
    }
    // ---- the star sparkles
    {
      const M = RLK_STARS, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M * 3), 3));
      g.setAttribute('fdA', new THREE.BufferAttribute(new Float32Array(M * 3), 3));   // (how bright, how big, turned how far)
      const mat = new THREE.ShaderMaterial({
        uniforms: { fdVis: S.visU, fdPx: S.pxU },
        vertexShader: `attribute vec3 fdA; uniform float fdVis; uniform float fdPx; varying float vA; varying float vR;
void main() { vA = fdA.x * fdVis; vR = fdA.z; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); gl_PointSize = fdA.y * fdPx / max( -mv.z, 0.5 ); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying float vA; varying float vR;
void main() {
  if ( vA < 0.01 ) discard;
  vec2 c = gl_PointCoord - 0.5; float cs = cos( vR ), sn = sin( vR ); c = vec2( cs * c.x - sn * c.y, sn * c.x + cs * c.y ) * 2.0;
  float s = sqrt( abs( c.x ) ) + sqrt( abs( c.y ) );   // (a four-pointed star: thin points, round middle)
  float star = 1.0 - smoothstep( 0.62, 0.86, s ), core = 1.0 - smoothstep( 0.0, 0.3, length( c ) ), glow = exp( -dot( c, c ) * 7.0 ) * 0.45;
  float a = vA * clamp( star + glow, 0.0, 1.0 ); if ( a < 0.01 ) discard;
  gl_FragColor = vec4( mix( vec3( 1.0, 0.74, 0.18 ), vec3( 1.0, 0.99, 0.92 ), clamp( core + star * 0.75, 0.0, 1.0 ) ), a ); }`,
        transparent: true, depthWrite: false,
      });
      S.st = add(new THREE.Points(g, mat), mat, 7);
      S.sp = Array.from({ length: M }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 1, life: 0, s: 0, r: 0, w: 0 }));
    }
    return S;
  },
  // ---- the flames: each a ribbon from his hand or foot along the rushing air, sweeping out to his side as it goes and
  // rippling in two directions, turned to face the camera
  flames(R, J, S, cam) {
    const D = S.dir, t = S.t, idx = RedlineModel.idx, cp = cam ? cam.position : null;
    // (across him: his left)
    const ac = idx.LeftArm != null && idx.RightArm != null ? J.bones[idx.LeftArm].getWorldPosition(_rlkV5).sub(J.bones[idx.RightArm].getWorldPosition(_rlkV6)) : _rlkV5.set(1, 0, 0).applyQuaternion(R.root.getWorldQuaternion(_rlkQ));
    ac.addScaledVector(D, -ac.dot(D)); if (ac.lengthSq() < 1e-6) ac.set(1, 0, 0).addScaledVector(D, -D.x); ac.normalize();
    const grow = 0.3 + 0.7 * S.k;
    for (const f of S.fl) {
      const O = J.bones[f.i].getWorldPosition(_rlkV), out = _rlkV2.copy(ac).multiplyScalar(f.side), X2 = _rlkV3.crossVectors(D, out);
      const L = f.len * grow, N = RLK_N, P = f.pts;
      for (let q = 0; q < N; q++) {
        const u = q / (N - 1), s = u * L, amp = 0.36 * Math.pow(u, 1.15) * (L / 4.6);
        const w1 = Math.sin(s * 2.4 - t * 11 + f.ph) * amp, w2 = Math.sin(s * 1.8 - t * 8.3 + f.ph * 1.9) * amp * 0.7;
        const spread = 0.8 * (1 - Math.exp(-s / 1.0));
        P[q].copy(O).addScaledVector(D, s).addScaledVector(out, spread + w1).addScaledVector(X2, w2);
      }
      const ga = f.m.geometry.attributes, A = ga.position.array, E = ga.fdE.array, prev = _rlkV4;
      for (let q = 0; q < N; q++) {
        const u = q / (N - 1), d = _rlkV6.subVectors(P[Math.min(q + 1, N - 1)], P[Math.max(q - 1, 0)]).normalize();
        const toC = cp ? _rlkV.subVectors(cp, P[q]).normalize() : _rlkV.set(0, 0, 1);
        const x = _rlkV7.crossVectors(d, toC), Lx = x.length();   // (across it, facing the camera; kept turning the same way all along)
        if (Lx < 1e-3) x.copy(q ? prev : out); else x.divideScalar(Lx);
        if (q ? x.dot(prev) < 0 : x.dot(out) < 0) x.negate();
        prev.copy(x);
        // seen end-on it fades to its glow, so it never looks like a flat board
        E[q * 2] = E[q * 2 + 1] = 1 - 0.7 * clamp((Math.abs(d.dot(toC)) - 0.6) / 0.35, 0, 1);
        // its width: snug around his hand, swelling just past it, a little narrower toward its ragged end; it breathes
        const hw = f.wid * (0.45 + 0.55 * Math.min(1, u / 0.14)) * (1 - 0.45 * u) * (0.84 + 0.2 * Math.sin(u * 13 - t * 15 + f.ph) * Math.sin(u * 4.7 - t * 6.3 + f.ph * 2.3) + 0.1 * Math.sin(u * 29 - t * 23 + f.ph)) * (0.5 + 0.5 * S.k) / 0.6;
        const o = q * 6, p = P[q];
        A[o] = p.x - x.x * hw; A[o + 1] = p.y - x.y * hw; A[o + 2] = p.z - x.z * hw;
        A[o + 3] = p.x + x.x * hw; A[o + 4] = p.y + x.y * hw; A[o + 5] = p.z + x.z * hw;
      }
      ga.position.needsUpdate = true; ga.fdE.needsUpdate = true;
    }
  },
  // ---- the rings: around the wrist or ankle, along the forearm or shin, wobbling and pulsing
  rings(J, S) {
    const t = S.t;
    for (const r of S.rg) {
      const A = J.bones[r.i].getWorldPosition(_rlkV), B = J.bones[r.pi].getWorldPosition(_rlkV2);
      const ax = _rlkV3.subVectors(A, B), L = ax.length(); if (L < 1e-4) continue; ax.divideScalar(L);
      r.m.position.copy(A).addScaledVector(ax, -r.at);
      r.m.quaternion.setFromUnitVectors(_rlkZ, ax);
      _rlkV4.set(1, 0, 0).applyQuaternion(r.m.quaternion);   // (a little wobble about a line across it)
      r.m.quaternion.premultiply(_rlkQ.setFromAxisAngle(_rlkV4, r.tilt * (0.22 + 0.12 * Math.sin(t * 3.1 + r.ph))));
      r.m.scale.setScalar(r.rad * (1 + 0.1 * Math.sin(t * 7 + r.ph)) * (0.35 + 0.65 * S.k));
    }
  },
  // ---- the orbs: on each hand and foot, flickering
  orbs(J, S) {
    const g = S.orb.geometry.attributes, pa = g.position.array, aa = g.fdA.array, t = S.t;
    S.fl.forEach((f, j) => {
      const p = J.bones[f.i].getWorldPosition(_rlkV), b = J.bones[f.pi].getWorldPosition(_rlkV2);
      p.addScaledVector(_rlkV3.subVectors(p, b).normalize(), j < 2 ? 0.07 : 0.03);   // (the middle of the hand, just past the wrist)
      pa[j * 3] = p.x; pa[j * 3 + 1] = p.y; pa[j * 3 + 2] = p.z;
      aa[j * 2] = S.k * (0.62 + 0.12 * Math.sin(t * 17 + j * 2.1) + 0.06 * Math.sin(t * 31 + j));
      aa[j * 2 + 1] = (j < 2 ? 0.5 : 0.44) * (0.9 + 0.1 * Math.sin(t * 9 + j));
    });
    g.position.needsUpdate = true; g.fdA.needsUpdate = true;
  },
  // ---- the stars: popping up around him and staying with him as he falls (drifting slowly up and away from him),
  // twinkling, then gone
  stars(R, a, J, S, dt, want) {
    const i = RedlineModel.idx.Spine1; if (i == null) return;
    const c = J.bones[i].getWorldPosition(_rlkV);
    if (want && S.k > 0.3 && dt > 0) {
      S.acc += dt * 34 * S.k;
      while (S.acc >= 1) {
        S.acc -= 1;
        const s = S.sp.find(x => x.t >= x.life); if (!s) { S.acc = 0; break; }
        const r = _rlkV2.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1); if (r.lengthSq() > 1) r.normalize();
        s.p.copy(r).multiplyScalar(2.1).addScaledVector(S.dir, Math.random() * 1.4);   // (where it is, from his chest)
        s.v.copy(S.dir).multiplyScalar(0.6 + Math.random() * 1.2).add(_rlkV3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.7));
        s.t = 0; s.life = 0.5 + Math.random() * 0.8; s.s = 0.26 + Math.random() * 0.34; s.r = (Math.random() - 0.5) * 0.7; s.w = 6 + Math.random() * 8;
      }
    }
    const g = S.st.geometry.attributes, pa = g.position.array, aa = g.fdA.array; let live = 0;
    S.sp.forEach((s, j) => {
      if (s.t < s.life) {
        s.t += dt; s.p.addScaledVector(s.v, dt); live++;
        const f = Math.min(1, s.t / s.life), pop = Math.pow(Math.sin(Math.PI * f), 0.6);
        pa[j * 3] = c.x + s.p.x; pa[j * 3 + 1] = c.y + s.p.y; pa[j * 3 + 2] = c.z + s.p.z;
        aa[j * 3] = pop * (0.72 + 0.28 * Math.sin(s.t * s.w + j)); aa[j * 3 + 1] = s.s * (0.35 + 0.65 * pop); aa[j * 3 + 2] = s.r + s.t * 0.5;
      } else aa[j * 3] = 0;
    });
    S.live = live; S.st.visible = live > 0; g.position.needsUpdate = true; g.fdA.needsUpdate = true;
  },
  off(J) {
    const S = J && J.hsky; if (!S) return; J.hsky = null;
    for (const o of S.objs) if (o.parent) o.parent.remove(o);
    for (const g of new Set(S.geos)) g.dispose();
    for (const m of S.mats) m.dispose();
  },
};
