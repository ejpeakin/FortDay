// =====================================================================
//  Redline's finer look (only him: every other character keeps the plain cel shading of src/79z_toon.js). He stays
//  cel-shaded, with his dark outline, but is drawn with more care:
//  - four bands of light instead of three, with crisp but smooth edges between them (no jagged steps)
//  - his shadows are tinted: warm and reddish on his skin, cool and violet on his clothes, the way an animated film
//    paints them, instead of just darker
//  - flat, sharp-edged highlights that suit what each part is made of: a bright glint on his dark glasses, a golden
//    shine on his chain, a band of sheen along his dreads, a broad satin sheen on his puffer jacket, a soft one on his
//    skin, and a little on his pants and sneakers (the tee stays matte)
//  - a thin rim of light along his edges on the side the sun is on
//  RedlineModel.attach (src/79h_redline.js) gives his body and his jacket these materials; marks() reads which part
//  each corner of his body is from its colour (as tools/redline_model.py paints them) and which bone carries it.
// =====================================================================
const RedlineLook = {
  // each corner of his body: [highlight strength, gloss (x100), warm shadows (skin), metal]
  marks(g, model) {
    if (g.attributes.fdSh) return;
    const col = g.attributes.color, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = g.attributes.position.count;
    const out = new Float32Array(n * 4); g.setAttribute('fdSh', new THREE.BufferAttribute(out, 4));
    if (!col) return;
    const head = model.idx.Head, sa = sw ? sw.array : null, sc = sw && sw.normalized ? (sa instanceof Uint8Array ? 255 : sa instanceof Uint16Array ? 65535 : 1) : 1;
    const onHead = v => { if (!si || !sa || head == null) return 0; let w = 0; for (let k = 0; k < 4; k++) if (si.array[v * 4 + k] === head) w += sa[v * 4 + k] / sc; return w; };
    const near = (r, g2, b, R, G, B, t) => Math.abs(r - R) < t && Math.abs(g2 - G) < t && Math.abs(b - B) < t;
    const cs = col.normalized ? (col.array instanceof Uint8Array ? 255 : col.array instanceof Uint16Array ? 65535 : 1) : 1;
    const skin = new THREE.Color().setHex(0x5a3825);   // (as tools/redline_model.py --skin paints him)
    for (let v = 0; v < n; v++) {
      const r = col.getX(v) / cs, gg = col.getY(v) / cs, b = col.getZ(v) / cs, h = onHead(v) > 0.5, o = v * 4;
      let m;
      if (near(r, gg, b, 0.95, 0.72, 0.25, 0.03) && !h) m = [0.9, 1.0, 0, 1];   // the gold chain: metal, small bright glints
      else if (near(r, gg, b, 0.05, 0.05, 0.06, 0.006) && b > r + 0.004) m = [1.0, 1.3, 0, 0];   // the glasses: a sharp glint
      else if (h && (r > 0.5 || (r < 0.06 && gg < 0.05))) m = [0.3, 0.5, 0, 0.5];   // dreads (black to golden orange) and the goatee: a sheen in their own colour
      else if (near(r, gg, b, skin.r, skin.g, skin.b, 0.03)) m = [0.2, 0.22, 1, 0];   // skin
      else if (r > 0.8 && gg > 0.8 && b > 0.8) m = [0.2, 0.35, 0, 0];   // the sneakers
      else if (near(r, gg, b, 0.42, 0.13, 0.66, 0.03)) m = [0.04, 0.2, 0, 0];   // the purple tee: matte
      else if (h && r > 0.1) m = [0.3, 0.5, 0, 0.5];   // (the dreads' middle, between black and orange)
      else m = [0.08, 0.3, 0, 0];   // the pants
      out[o] = m[0]; out[o + 1] = m[1]; out[o + 2] = m[2]; out[o + 3] = m[3];
    }
  },
  // the Phong lighting with its direct light replaced by his (found once; if three.js ever words it differently he keeps
  // plain Phong light instead of breaking)
  chunk(fn) {
    const src = THREE.ShaderChunk.lights_phong_pars_fragment, out = src.replace(/void RE_Direct_BlinnPhong\([\s\S]*?\n}\n/, () => fn);
    if (out === src && !this._warned) { this._warned = true; console.warn('RedlineLook: lighting not replaced'); }
    return out;
  },
  // a material for him: the jacket passes its fixed look (sh) and its swing (sway); the body reads fdSh from each corner
  mat(opts, sh, sway) {
    const m = new THREE.MeshPhongMaterial(Object.assign({ skinning: true, side: THREE.DoubleSide, shininess: 30, specular: 0x000000 }, opts));
    Toon.done.add(m);   // (Toon's plain bands stay off him: these replace them)
    m.onBeforeCompile = shd => {
      if (sway) sway(shd);
      shd.uniforms.fdToonOn = TOON_ON;
      const fixed = sh ? `vec4( ${sh.map(x => x.toFixed(3)).join(', ')} )` : null;
      shd.vertexShader = shd.vertexShader.replace('void main() {', (fixed ? '' : 'attribute vec4 fdSh;\n') + 'varying vec4 vFdSh;\nvoid main() {\n  vFdSh = ' + (fixed || 'fdSh') + ';');
      shd.fragmentShader = shd.fragmentShader.replace('#include <lights_phong_pars_fragment>', `uniform float fdToonOn;
varying vec4 vFdSh;
` + RedlineLook.chunk(`void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in GeometricContext geometry, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
  float d = dot( geometry.normal, directLight.direction ), w = 0.035;
  // four bands of light, crisp but smooth between them
  float l = fdToonOn > 0.5 ? 0.14 + 0.32 * smoothstep( -0.16 - w, -0.16 + w, d ) + 0.32 * smoothstep( 0.16 - w, 0.16 + w, d ) + 0.22 * smoothstep( 0.6 - w, 0.6 + w, d ) : saturate( d );
  // shadows tinted: warm on skin, cool violet on clothes (fading out in full light)
  vec3 tint = mix( mix( vec3( 0.84, 0.84, 1.1 ), vec3( 1.12, 0.8, 0.74 ), vFdSh.z ), vec3( 1.0 ), smoothstep( 0.55, 0.95, l ) );
  vec3 irradiance = l * directLight.color * tint;
  #ifndef PHYSICALLY_CORRECT_LIGHTS
    irradiance *= PI;
  #endif
  reflectedLight.directDiffuse += irradiance * BRDF_Diffuse_Lambert( material.diffuseColor );
  // a flat highlight with a sharp edge, as big as the part's gloss allows (metal shines in its own colour)
  vec3 H = normalize( directLight.direction + geometry.viewDir );
  float sp = pow( saturate( dot( geometry.normal, H ) ), max( 1.0, vFdSh.y * 100.0 ) );
  float hi = smoothstep( 0.42, 0.52, sp ) * smoothstep( 0.0, 0.1, d );
  vec3 sc = mix( vec3( 1.0 ), material.diffuseColor * 1.5 + 0.1, vFdSh.w );
  reflectedLight.directSpecular += directLight.color * PI * hi * vFdSh.x * sc * 0.55;
  // a thin rim of light along his edges, on the side the light comes from
  float rim = smoothstep( 0.7, 0.76, 1.0 - saturate( dot( geometry.normal, geometry.viewDir ) ) ) * smoothstep( 0.0, 0.3, d );
  reflectedLight.directSpecular += directLight.color * PI * rim * ( 0.07 + 0.12 * vFdSh.x ) * mix( vec3( 1.0 ), material.diffuseColor * 1.6 + 0.2, 0.3 );
}
`));
    };
    m.customProgramCacheKey = () => 'fdRlLook' + (sh ? 'F' + sh.join(',') : 'A') + (sway ? 'S' : '');
    return m;
  },
};
