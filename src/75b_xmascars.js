// =====================================================================
//  The Christmas cars, made by tools/vehicle_models.py from uploaded models (both CC BY 4.0, credited in Settings):
//   - El Grinch's Snowplow (assets/plow.glb): "1992 Kumatsu Pickup with snowplow" by Andrew Duong. It comes with the
//     El Grinch skin: while you wear him, any car you get into becomes it (unless you picked another special car).
//   - the Christmas Sleigh (assets/sleigh.glb): "Christmas Sleigh" by local.yany. Sold in the Christmas Shop; it leaves
//     a trail of glittering magic dust behind its runners while it moves.
//  Each loads the first time something needs it (a car turns into one, or the Shop or Locker shows it), so the page
//  doesn't carry them. Until it has loaded the car is drawn as nothing for a moment; it collides as a car all along.
// =====================================================================
const XMAS_CARS = {
  plow: { url: 'assets/plow.glb', state: 'idle', parts: null, wait: [], halfLen: 2.26 },
  sleigh: { url: 'assets/sleigh.glb', state: 'idle', parts: null, wait: [], halfLen: 2.3,
    dust: [[0.72, 0.22, -2.0], [-0.72, 0.22, -2.0]] },   // where the magic dust comes off (the backs of the runners, car units)
};
function loadXmasCar(id) {
  const C = XMAS_CARS[id]; if (C.state !== 'idle' || !THREE.GLTFLoader) return;
  C.state = 'loading';
  const done = g => {
    try {
      const mats = new Map(), parts = [];
      const mat = m => {   // the game draws in plain (linear) colour: a Lambert material, its texture and colour as made
        if (!mats.has(m)) {
          const o = new THREE.MeshLambertMaterial({ side: m.side });
          if (m.map) { o.map = m.map; o.map.encoding = THREE.LinearEncoding; } else o.color.copy(m.color).convertLinearToSRGB();
          mats.set(m, o);
        }
        return mats.get(m);
      };
      g.scene.updateMatrixWorld(true);
      g.scene.traverse(o => { if (o.isMesh) parts.push({ name: o.name || (o.parent && o.parent.name) || '', geo: o.geometry, mat: mat(o.material), at: o.getWorldPosition(new THREE.Vector3()) }); });
      C.parts = parts; C.state = 'ready';
      for (const f of C.wait) f(); C.wait = [];
    } catch (e) { C.state = 'failed'; console.warn(id + ' car unavailable', e); }
  };
  const fail = e => { C.state = 'failed'; console.warn(id + ' car failed to load', e); };
  // hosts that won't serve .glb files get the same model as base64 text (url + '.txt')
  const asText = () => fetch(C.url + '.txt').then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }).then(t => {
    const bin = atob(t.trim()), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    new THREE.GLTFLoader().parse(u8.buffer, '', done, fail);
  }).catch(fail);
  new THREE.GLTFLoader().load(C.url, done, undefined, asText);
}
function buildXmasCar(id) {
  const C = XMAS_CARS[id], g = new THREE.Group(), body = new THREE.Group(); g.add(body); g.rotation.order = 'YXZ'; body.scale.setScalar(CAR_K);
  const wheels = [], paintMeshes = [];
  g.userData = { wheels, body, paintMeshes, premium: true, xmas: true, kind: id, halfLen: C.halfLen };
  const fill = () => {
    for (const p of C.parts) {
      const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = true; paintMeshes.push(m);
      if (/^wheel_/.test(p.name)) {   // the pickup's wheels spin, and the front ones steer
        const w = new THREE.Group(); w.position.copy(p.at); w.rotation.order = 'YXZ'; w.userData.front = /^wheel_f/.test(p.name); w.add(m); body.add(w); wheels.push(w);
      } else { m.receiveShadow = true; body.add(m); }
    }
    if (g.userData.wrecked) for (const m of paintMeshes) m.material = lam(0x2a2624);
  };
  if (C.state === 'ready') fill(); else { C.wait.push(fill); loadXmasCar(id); }
  return g;
}

// ---- magic dust: glittering specks (gold, pink, ice blue, violet and a little white) that drift up and twinkle out over
// two seconds. They are drawn as coloured sparkles rather than added light, so they still show over snow.
const DUST_COLORS = [0xffc21a, 0xffd84a, 0xff4fc0, 0x38c8ff, 0xa66bff, 0xffffff];
function makeMagicDust(parent, max) {
  const pos = new Float32Array(max * 3), col = new Float32Array(max * 3), al = new Float32Array(max), sz = new Float32Array(max), P = [];
  for (let i = 0; i < max; i++) { pos[i * 3 + 1] = -9999; P.push({ life: 0 }); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('dcol', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('alpha', new THREE.BufferAttribute(al, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('size', new THREE.BufferAttribute(sz, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    uniforms: { scale: { value: 400 } }, transparent: true, depthWrite: false,
    vertexShader: 'attribute float alpha; attribute float size; attribute vec3 dcol; uniform float scale; varying vec3 vC; varying float vA;' +
      'void main() { vC = dcol; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * scale / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }',
    // a soft round glow with a four-pointed sparkle through it
    fragmentShader: 'varying vec3 vC; varying float vA; void main() { vec2 p = gl_PointCoord - 0.5; float d = length(p);' +
      'float glow = smoothstep(0.5, 0.0, d); float star = max(0.0, 1.0 - abs(p.x) * 14.0) * smoothstep(0.5, 0.0, abs(p.y)) + max(0.0, 1.0 - abs(p.y) * 14.0) * smoothstep(0.5, 0.0, abs(p.x));' +
      'float a = min(1.0, vA * (glow * 1.3 + star * 0.9)); if (a < 0.02) discard; gl_FragColor = vec4(mix(vC, vec3(1.0), glow * glow * 0.45), a); }',
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; parent.add(pts);
  let n = 0, live = 0;
  return {
    pts,
    emit(x, y, z, vx, vy, vz) {
      const i = n * 3, p = P[n]; n = (n + 1) % max;
      p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = p.max = 1.3 + Math.random() * 0.9; p.s = 0.13 + Math.random() * 0.2; p.ph = Math.random() * TAU;
      _c1.setHex(DUST_COLORS[(Math.random() * DUST_COLORS.length) | 0]); col[i] = _c1.r; col[i + 1] = _c1.g; col[i + 2] = _c1.b;
      geo.attributes.dcol.needsUpdate = true; live = 2.3;
    },
    update(dt, cam, h) {
      if (live <= 0) { pts.visible = false; return; }
      live -= dt; pts.visible = true;
      mat.uniforms.scale.value = h / (2 * Math.tan(cam.fov * Math.PI / 360));
      const t = performance.now() / 1000;
      for (let k = 0; k < max; k++) {
        const p = P[k], i = k * 3;
        if (p.life <= 0) { if (al[k] !== 0) { al[k] = 0; pos[i + 1] = -9999; } continue; }
        p.life -= dt; const d = 1 - 1.6 * dt; p.vx *= d; p.vz *= d; p.vy = p.vy * d + 0.5 * dt;   // slows, then floats up
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        pos[i] = p.x; pos[i + 1] = p.y; pos[i + 2] = p.z;
        const k1 = Math.max(0, p.life / p.max), tw = 0.55 + 0.45 * Math.sin(t * 13 + p.ph);
        al[k] = Math.min(1, k1 * 1.6) * tw; sz[k] = p.s * (0.6 + 0.6 * tw) * (0.5 + 0.5 * k1);
      }
      geo.attributes.position.needsUpdate = true; geo.attributes.alpha.needsUpdate = true; geo.attributes.size.needsUpdate = true;
    },
  };
}
// throws dust off a sleigh's runners: amount per second, at the sleigh group g, drifting back and out
const _dsV = new THREE.Vector3(), _dsV2 = new THREE.Vector3();
function sleighDust(D, g, rate, dt, speed) {
  const spots = XMAS_CARS.sleigh.dust; g.updateMatrixWorld(true);
  g.userData._dust = (g.userData._dust || 0) + rate * dt;
  while (g.userData._dust >= 1) {
    g.userData._dust -= 1;
    const s = spots[(Math.random() * spots.length) | 0];
    _dsV.set(s[0] + (Math.random() - 0.5) * 0.5, s[1] + Math.random() * 0.5, s[2] + (Math.random() - 0.5) * 0.6).multiplyScalar(CAR_K);
    g.userData.body.localToWorld(_dsV);
    _dsV2.set((Math.random() - 0.5) * 1.1, 0.2 + Math.random() * 0.9, -speed * 0.2 - Math.random() * 0.8).transformDirection(g.matrixWorld).multiplyScalar(1 + speed * 0.04);
    D.emit(_dsV.x, _dsV.y, _dsV.z, _dsV2.x * 1.2, 0.2 + Math.random() * 0.8, _dsV2.z * 1.2);
  }
}
const XmasCars = {
  dust: null,
  // every frame in a match (inside Guard, src/99_main.js): sleighs on the move leave magic dust
  update(dt) {
    let any = false;
    for (const v of Vehicles.list) {
      const g = v.mesh; if (g.userData.kind !== 'sleigh' || v.wrecked || !g.visible) continue;
      const sp = Math.abs(v.speed); if (sp < 0.6) continue;
      if (!this.dust) this.dust = makeMagicDust(scene, 800);
      if (camera.position.distanceToSquared(g.position) > (Perf.on ? 70 * 70 : 130 * 130)) continue;
      any = true; sleighDust(this.dust, g, (Perf.on ? 0.4 : 1) * (50 + sp * 7), dt, sp);
    }
    if (this.dust) this.dust.update(dt, camera, renderer.domElement.height);
    return any;
  },
};
