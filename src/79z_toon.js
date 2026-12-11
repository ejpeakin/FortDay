// =====================================================================
//  Cel-shaded characters: every character (players, bots, bosses and the detailed skins, in matches and in the
//  lobby) is lit in three flat bands of light instead of a smooth fade, and has a dark outline drawn around them.
//  The rest of the world keeps its normal look.
//  - The bands: each character material (Lambert or Phong) is patched in place, so code that keeps a material and
//    changes it later (the red glow while knocked down, Juice Earth's colours) keeps working.
//  - The outline: a dark copy of each big body piece, drawn from the inside and pushed out a few pixels on screen,
//    bound to the same skeleton so it moves with the body. Small parts (hats, glasses, hair cards) have none.
//  It stays on in Performance Mode too (the user wants the look everywhere): the bands cost nothing, and Performance
//  Mode already keeps fewer detailed bodies close by, so there are fewer outlines to draw.
//  CharModel.animate (src/79_charmodel.js) calls Toon.rig for every character it moves; the far, simple bot bodies
//  (BotRig in src/40_actors.js) get the bands only.
// =====================================================================
const TOON_ON = { value: 1 }, TOON_PX = { value: new THREE.Vector2(0.004, 0.006) };
const TOON_INK = 0x14121c, TOON_LINE = 1.8;   // outline colour, and its width in pixels up close
const Toon = {
  done: new WeakSet(), _sz: new THREE.Vector2(),
  get on() { return true; },
  // three flat bands of light on a character material
  mat(m) {
    if (!m || Array.isArray(m)) { if (m) m.forEach(x => this.mat(x)); return; }
    if (this.done.has(m) || !(m.isMeshLambertMaterial || m.isMeshPhongMaterial)) return;
    this.done.add(m);
    const prev = m.onBeforeCompile, lam = m.isMeshLambertMaterial, prevKey = prev ? prev.toString() : '';
    m.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.uniforms.fdToonOn = TOON_ON;
      if (lam) {
        // the light reaching this point, stepped into bands (keeping its colour)
        sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform float fdToonOn;
vec3 fdToon( vec3 v ) {
  if ( fdToonOn < 0.5 ) return v;
  float l = max( max( v.r, v.g ), v.b ) / PI;
  float q = l > 0.42 ? max( l, 0.9 ) : l > 0.1 ? 0.45 : 0.1;
  return v * ( q / max( l, 1e-4 ) );
}
void main() {`).replace('reflectedLight.directDiffuse *= BRDF_Diffuse_Lambert( diffuseColor.rgb ) * getShadowMask();',
          'reflectedLight.directDiffuse = fdToon( reflectedLight.directDiffuse );\n\treflectedLight.directDiffuse *= BRDF_Diffuse_Lambert( diffuseColor.rgb ) * getShadowMask();');
      } else {
        sh.fragmentShader = sh.fragmentShader.replace('#include <lights_phong_pars_fragment>', 'uniform float fdToonOn;\n' + THREE.ShaderChunk.lights_phong_pars_fragment.replace(
          'float dotNL = saturate( dot( geometry.normal, directLight.direction ) );',
          'float dotNL = saturate( dot( geometry.normal, directLight.direction ) );\n\tif ( fdToonOn > 0.5 ) dotNL = dotNL > 0.42 ? 1.0 : dotNL > 0.1 ? 0.5 : 0.1;'));
      }
    };
    m.customProgramCacheKey = () => prevKey + '|fdToon';
    m.needsUpdate = true;
  },
  // the outline material: drawn from the inside, every point pushed out along its normal by a few pixels on screen
  ink() {
    if (this._ink) return this._ink;
    // (drawn a little further back than it really is, so it only shows around the edges and never pokes through a
    //  thin part in front, like a nose, an ear or a beard)
    const m = this._ink = new THREE.MeshBasicMaterial({ color: TOON_INK, side: THREE.BackSide, skinning: true, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 24 });
    m.onBeforeCompile = sh => {
      sh.uniforms.fdPx = TOON_PX;
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'uniform vec2 fdPx;\nvoid main() {')
        .replace('#include <begin_vertex>', '#include <beginnormal_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>')
        .replace('#include <project_vertex>', `#include <project_vertex>
  vec4 fdC = projectionMatrix * vec4( normalize( normalMatrix * objectNormal ), 0.0 );
  float fdL = length( fdC.xy );
  if ( fdL > 1e-5 ) gl_Position.xy += fdC.xy / fdL * fdPx * gl_Position.w * clamp( 9.0 / max( gl_Position.w, 0.1 ), 0.35, 1.0 );`);
    };
    m.customProgramCacheKey = () => 'fdInk';
    return m;
  },
  // a mesh that should get an outline: a big, solid, skinned body piece that is drawn
  wants(o) {
    if (!o.isSkinnedMesh || o.userData.fdHull || o.userData.fdNoHull || !o.geometry || !o.geometry.attributes.position || !o.geometry.attributes.normal) return false;
    return o.geometry.attributes.position.count >= 400 && this.solid(o.material);
  },
  solid(m) { return Array.isArray(m) ? m.some(x => this.solid(x)) : !!m && m.visible !== false && !m.transparent && !m.isMeshBasicMaterial; },
  hull(o) {
    const h = new THREE.SkinnedMesh(o.geometry, this.ink()); h.bind(o.skeleton, o.bindMatrix);
    h.frustumCulled = false; h.castShadow = false; h.receiveShadow = false; h.userData.fdHullOf = o; h.renderOrder = -1;
    h.onBeforeRender = r => { r.getDrawingBufferSize(this._sz); TOON_PX.value.set(TOON_LINE * 2 / Math.max(1, this._sz.x), TOON_LINE * 2 / Math.max(1, this._sz.y)); };
    o.add(h); o.userData.fdHull = h; return h;
  },
  // every character, every frame: look again for new parts now and then, and keep the outlines matching their body
  rig(R) {
    if (!R || !R.root) return;
    const on = this.on; TOON_ON.value = on ? 1 : 0;
    if (on && !(R._fdT > 0)) {
      R._fdT = 0.5; const hulls = R._fdHulls || (R._fdHulls = []);
      const walk = o => {
        if (o === R.gun) return;   // the gun or tool in their hands keeps the normal look: only the character is cel-shaded
        if (o.isMesh && !o.userData.fdHullOf) { this.mat(o.material); if (this.wants(o)) hulls.push(this.hull(o)); }
        for (const c of o.children) walk(c);
      };
      walk(R.root);
    }
    R._fdT = (R._fdT || 0) - 1 / 60;
    if (R._fdHulls) for (const h of R._fdHulls) { const o = h.userData.fdHullOf; if (h.geometry !== o.geometry) h.geometry = o.geometry; h.visible = on && this.solid(o.material); }
  },
};
