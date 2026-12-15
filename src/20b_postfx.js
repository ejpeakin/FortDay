// =====================================================================
//  The finishing pass over each match frame (Graphics: Auto and Pretty; not Fast, Performance Mode or software drawing).
//  The island is drawn into a picture first, then copied to the screen with colour grading: a little more colour and
//  contrast, warm highlights and cool shadows, and a soft darkening at the edges of the screen. Pretty also adds glow:
//  bright, coloured things (loot, fire, neon, gold, lightning) bleed a soft light around them. Plain white snow
//  doesn't glow, only bright colours do.
//  If a match runs slowly on Auto, GFX.watch gives up the glow first, then the grading (PostFX.noBloom, PostFX.off).
// =====================================================================
const PostFX = {
  rt: null, bA: null, bB: null, scene: null, cam: null, quad: null, mats: null, w: 0, h: 0, off: false, noBloom: false, _v: null,
  want() { return Match.state === 'play' && !GFX.fast && !SOFT_GL && !this.off; },
  bloomOn() { return (Profile.d.gfx || 'auto') === 'pretty' && !this.noBloom; },
  reset() { this.off = false; this.noBloom = false; },
  init() {
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this._v = new THREE.Vector2();
    const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    const mk = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: fs, depthTest: false, depthWrite: false });
    this.mats = {
      // keeps only bright, coloured light (so the snow stays calm)
      bright: mk(`uniform sampler2D tSrc; varying vec2 vUv;
        void main(){ vec3 c = texture2D(tSrc, vUv).rgb; float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
          float w = smoothstep(0.72, 0.98, hi) * smoothstep(0.3, 0.6, hi - lo); gl_FragColor = vec4(c * w, 1.0); }`, { tSrc: { value: null } }),
      blur: mk(`uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
        void main(){ vec3 s = texture2D(tSrc, vUv).rgb * 0.227;
          s += (texture2D(tSrc, vUv + uDir * 1.385).rgb + texture2D(tSrc, vUv - uDir * 1.385).rgb) * 0.316;
          s += (texture2D(tSrc, vUv + uDir * 3.231).rgb + texture2D(tSrc, vUv - uDir * 3.231).rgb) * 0.070;
          gl_FragColor = vec4(s, 1.0); }`, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }),
      grade: mk(`uniform sampler2D tScene; uniform sampler2D tBloom; uniform float uBloom; uniform vec2 uPx; varying vec2 vUv;
        void main(){ vec3 c0 = texture2D(tScene, vUv).rgb;
          vec3 nb = texture2D(tScene, vUv + vec2(uPx.x, 0.0)).rgb + texture2D(tScene, vUv - vec2(uPx.x, 0.0)).rgb + texture2D(tScene, vUv + vec2(0.0, uPx.y)).rgb + texture2D(tScene, vUv - vec2(0.0, uPx.y)).rgb;
          c0 = clamp(c0 + (c0 - nb * 0.25) * 0.45, 0.0, 1.0);                     // sharpened: edges and fine detail stand out crisply
          vec3 c = c0 + min(texture2D(tBloom, vUv).rgb * uBloom, vec3(0.3));   // (the glow is capped so a lightning flash doesn't white out the sky)
          c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);                               // a gentle S-curve: a little more contrast
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          c = mix(vec3(l), c, 1.14);                                               // a little more colour
          vec3 tint = mix(vec3(0.95, 0.99, 1.06), vec3(1.04, 1.0, 0.95), smoothstep(0.1, 0.6, l));   // cool shadows, warm midtones
          c *= mix(tint, vec3(1.0), smoothstep(0.72, 0.97, l));                    // (white snow stays white)
          vec2 d = vUv - 0.5; c *= 1.0 - 0.07 * smoothstep(0.15, 0.5, dot(d, d));  // a touch darker in the corners
          gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`, { tScene: { value: null }, tBloom: { value: null }, uBloom: { value: 0 }, uPx: { value: new THREE.Vector2() } }),
    };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mats.grade); this.quad.frustumCulled = false; this.scene.add(this.quad);
  },
  fit() {
    renderer.getDrawingBufferSize(this._v); const w = Math.max(2, this._v.x | 0), h = Math.max(2, this._v.y | 0);
    if (this.rt && w === this.w && h === this.h) return;
    for (const t of [this.rt, this.bA, this.bB]) if (t) t.dispose();
    this.w = w; this.h = h; if (this.mats) this.mats.grade.uniforms.uPx.value.set(1 / w, 1 / h);
    const aa = renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget && Profile.d.gfx !== 'fast';   // keeps the edges smooth like the normal screen
    this.rt = aa ? new THREE.WebGLMultisampleRenderTarget(w, h) : new THREE.WebGLRenderTarget(w, h); if (aa) this.rt.samples = 4;
    const bw = Math.max(2, w >> 2), bh = Math.max(2, h >> 2), o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.bA = new THREE.WebGLRenderTarget(bw, bh, o); this.bB = new THREE.WebGLRenderTarget(bw, bh, o);
  },
  pass(mat, target) { this.quad.material = mat; renderer.setRenderTarget(target); renderer.render(this.scene, this.cam); },
  // draws a match frame: through the finishing pass when it is on, straight to the screen otherwise
  render(sc, cam) {
    if (!this.want()) { renderer.render(sc, cam); return; }
    try {
      if (!this.scene) this.init(); this.fit();
      renderer.setRenderTarget(this.rt); renderer.render(sc, cam);
      const M = this.mats, bloom = this.bloomOn();
      if (bloom) {
        M.bright.uniforms.tSrc.value = this.rt.texture; this.pass(M.bright, this.bA);
        for (let i = 0; i < 2; i++) {
          M.blur.uniforms.tSrc.value = this.bA.texture; M.blur.uniforms.uDir.value.set(1 / this.bA.width, 0); this.pass(M.blur, this.bB);
          M.blur.uniforms.tSrc.value = this.bB.texture; M.blur.uniforms.uDir.value.set(0, 1 / this.bA.height); this.pass(M.blur, this.bA);
        }
      }
      M.grade.uniforms.tScene.value = this.rt.texture; M.grade.uniforms.tBloom.value = this.bA.texture; M.grade.uniforms.uBloom.value = bloom ? 1.0 : 0;
      this.pass(M.grade, null);
    } catch (e) { this.off = true; renderer.setRenderTarget(null); console.error('[postfx]', e); renderer.render(sc, cam); }
  },
};
