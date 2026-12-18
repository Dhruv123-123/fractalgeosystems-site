// Ink engine: renders three.js scenes as pen-and-ink technical drawings.
// Pass 1 writes view normals + log depth; pass 2 renders hatched / stippled
// surfaces and explicit lines; a composite pass inks silhouettes and creases
// from pass 1, adds paper grain and a "drawing in" reveal.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

export { THREE };
THREE.ColorManagement.enabled = false;

const LINE_LAYER = 1; // drawn in colour pass only, never outlined

const surfVert = /* glsl */`
  varying vec3 vN; varying vec3 vV; varying vec2 vT; varying float vDepth;
  varying vec3 vIC;
  void main(){
    vec3 p = position; vec3 n = normal;
    vIC = vec3(-1.);
    #ifdef USE_INSTANCING
      p = (instanceMatrix * vec4(p,1.)).xyz; n = mat3(instanceMatrix) * n;
    #endif
    #ifdef USE_INSTANCING_COLOR
      vIC = instanceColor;
    #endif
    vec4 mv = modelViewMatrix * vec4(p,1.);
    vN = normalize(normalMatrix * n); vV = mv.xyz; vT = uv; vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;

const surfFrag = /* glsl */`
  uniform vec3 uPaper; uniform vec3 uInk; uniform vec3 uAcc; uniform vec3 uFill;
  uniform float uTone; uniform float uShade; uniform float uAccMix; uniform float uFillMix;
  uniform float uPattern; uniform float uScale; uniform float uAngle; uniform float uDpr;
  uniform vec3 uLight; uniform float uOpacity; uniform float uRim;
  varying vec3 vN; varying vec3 vV; varying vec2 vT; varying float vDepth;
  varying vec3 vIC;
  float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
  // anti-aliased line coverage for a family of parallel lines
  float lines(vec2 q, float ang, float sp, float w){
    vec2 d = vec2(cos(ang), sin(ang));
    float s = dot(q, vec2(-d.y, d.x)) / sp;
    float f = abs(fract(s) - .5) * sp;          // px distance to centre line
    return 1. - smoothstep(w*.5 - .6, w*.5 + .6, f);
  }
  void main(){
    vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n;
    float tone = uTone, acc = uAccMix;
    if(vIC.r >= 0.){ tone = vIC.r; acc = vIC.g; }
    float lam = dot(n, normalize(uLight)) * .5 + .5;
    float rim = pow(1. - abs(dot(n, normalize(-vV))), 3.) * uRim;
    float dark = clamp(tone + (1. - lam) * uShade + rim, 0., 1.);
    vec2 q = gl_FragCoord.xy / uDpr / uScale;
    float a = radians(uAngle);
    float cov = 0.;
    if(uPattern < .5){ // hatch, cross-hatch as it darkens
      cov = max(cov, lines(q, a, 6., 1.1) * step(.22, dark));
      cov = max(cov, lines(q, a + 1.5708, 6., 1.0) * step(.52, dark));
      cov = max(cov, lines(q + 3., a, 6., 1.1) * step(.74, dark));
      cov = max(cov, lines(q, a + .7854, 4.2, .9) * step(.9, dark));
    } else if(uPattern < 1.5){ // stipple
      vec2 c = floor(q / 3.2); vec2 f = fract(q / 3.2) - .5;
      vec2 j = vec2(h21(c), h21(c + 7.1)) - .5;
      float r = length(f - j * .5) * 3.2;
      cov = (1. - smoothstep(.55, 1.05, r)) * step(h21(c + 3.3), dark * 1.05);
    } else if(uPattern < 2.5){ // fine engraving lines, density by tone (metal, glass)
      float sp = mix(7., 3.2, dark);
      cov = lines(q, a, sp, mix(.7, 1.3, dark)) * step(.08, dark);
    } else if(uPattern < 3.5){ // flat
      cov = dark;
    } else { // none
      cov = 0.;
    }
    vec3 base = mix(uPaper, uFill, uFillMix);
    base = mix(base, uAcc, acc);
    vec3 col = mix(base, uInk, cov * .92);
    gl_FragColor = vec4(col, uOpacity);
  }`;

const ndVert = /* glsl */`
  varying vec3 vN; varying float vD;
  void main(){
    vec3 p = position; vec3 n = normal;
    #ifdef USE_INSTANCING
      p = (instanceMatrix * vec4(p,1.)).xyz; n = mat3(instanceMatrix) * n;
    #endif
    vec4 mv = modelViewMatrix * vec4(p,1.);
    vN = normalize(normalMatrix * n); vD = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const ndFrag = /* glsl */`
  uniform float uFar; varying vec3 vN; varying float vD;
  void main(){
    vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n;
    gl_FragColor = vec4(n * .5 + .5, log2(max(vD, 1e-4)) / log2(uFar));
  }`;

const compVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`;
const compFrag = /* glsl */`
  uniform sampler2D tCol; uniform sampler2D tND; uniform vec2 uTex; uniform vec3 uInk; uniform vec3 uPaper;
  uniform float uThick; uniform float uReveal; uniform float uTime; uniform float uDepthK; uniform float uGrain;
  varying vec2 vUv;
  float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
  float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
  vec4 nd(vec2 o){ return texture2D(tND, vUv + o * uTex * uThick); }
  void main(){
    vec4 c = nd(vec2(0)), a = nd(vec2(1,1)), b = nd(vec2(-1,-1)), d = nd(vec2(1,-1)), e = nd(vec2(-1,1));
    float dn = max(length(a.rgb - b.rgb), length(d.rgb - e.rgb));
    float dz = max(abs(a.a - b.a), abs(d.a - e.a));
    float edge = max(smoothstep(.32, .62, dn), smoothstep(uDepthK, uDepthK * 2.2, dz));
    vec3 col = texture2D(tCol, vUv).rgb;
    col = mix(col, uInk, edge * .95);
    // paper grain + faint fibres
    float g = vnoise(gl_FragCoord.xy * .7) * .6 + vnoise(gl_FragCoord.xy * .08) * .4;
    col = mix(col, col * (1. - uGrain) + uGrain * .5 * (uInk + uPaper), g * .5);
    // drawing-in reveal: lines arrive from top-left, with ragged pen edge
    float n = vnoise(vUv * vec2(9., 6.)) * .35 + vnoise(vUv * 40.) * .08;
    float k = (vUv.x * .45 + (1. - vUv.y) * .55) * .85 + n;
    float m = smoothstep(k - .06, k + .02, uReveal * 1.45 - .02);
    col = mix(uPaper, col, m);
    gl_FragColor = vec4(col, 1.);
  }`;

let probe;
function css(v) {
  // resolve a custom property (may use light-dark()) to an rgb() string
  if (!probe) { probe = document.createElement('i'); probe.style.display = 'none'; document.body.appendChild(probe); }
  probe.style.color = '';
  probe.style.color = `var(${v})`;
  const c = getComputedStyle(probe).color;
  return c && c !== 'rgba(0, 0, 0, 0)' ? c : '';
}

export class Ink {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    r.setPixelRatio(this.dpr);
    r.autoClear = true;
    this.camera = new THREE.PerspectiveCamera(40, 1, .01, 5000);
    this.scene = new THREE.Scene();
    this.palette = { paper: new THREE.Color(), ink: new THREE.Color(), acc: new THREE.Color() };
    this.mats = new Set();
    this.lineMats = new Set();
    this.light = new THREE.Vector3(-.45, .8, .55);
    this.ndMat = new THREE.ShaderMaterial({ vertexShader: ndVert, fragmentShader: ndFrag, uniforms: { uFar: { value: 5000 } }, side: THREE.DoubleSide });
    const rtOpts = { type: THREE.HalfFloatType, depthBuffer: true };
    this.rtND = new THREE.WebGLRenderTarget(4, 4, rtOpts);
    this.rtCol = new THREE.WebGLRenderTarget(4, 4, { ...rtOpts, samples: 4 });
    this.comp = new THREE.ShaderMaterial({
      vertexShader: compVert, fragmentShader: compFrag, depthTest: false, depthWrite: false,
      uniforms: {
        tCol: { value: this.rtCol.texture }, tND: { value: this.rtND.texture }, uTex: { value: new THREE.Vector2() },
        uInk: { value: this.palette.ink }, uPaper: { value: this.palette.paper }, uThick: { value: 1 },
        uReveal: { value: 1 }, uTime: { value: 0 }, uDepthK: { value: .0025 }, uGrain: { value: .05 },
      },
    });
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.comp));
    this.readPalette();
    this.resize();
  }

  readPalette() {
    const p = this.palette;
    p.paper.set(css('--paper') || '#f9f6ee');
    p.ink.set(css('--ink') || '#0c0a0a');
    p.acc.set(css('--acc') || '#e2a400');
    this.dark = p.paper.getHSL({}).l < .5;
    for (const m of this.mats) this._syncMat(m);
    for (const m of this.lineMats) m.color.copy(m.userData.role === 'acc' ? p.acc : m.userData.role === 'paper' ? p.paper : p.ink);
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.w = w; this.h = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const W = Math.round(w * this.dpr), H = Math.round(h * this.dpr);
    this.rtND.setSize(W, H); this.rtCol.setSize(W, H);
    this.comp.uniforms.uTex.value.set(1 / W, 1 / H);
    this.comp.uniforms.uThick.value = this.dpr > 1.5 ? 1.25 : .9;
    for (const m of this.mats) m.uniforms.uDpr.value = this.dpr;
    for (const m of this.lineMats) m.resolution.set(W, H);
  }

  _syncMat(m) {
    const u = m.uniforms, p = this.palette, d = m.userData;
    u.uPaper.value.copy(p.paper); u.uInk.value.copy(p.ink); u.uAcc.value.copy(p.acc);
    if (d.fill === 'ink') u.uFill.value.copy(p.ink);
    else if (d.fill === 'acc') u.uFill.value.copy(p.acc);
    else if (d.fill) u.uFill.value.set(d.fill);
    u.uDpr.value = this.dpr;
  }

  // Surface material. pattern: hatch | stipple | engrave | flat | none
  mat({ tone = 0, shade = .55, pattern = 'hatch', fill = null, fillMix = 1, acc = 0, angle = 45, scale = 1, rim = 0, opacity = 1, side = THREE.FrontSide } = {}) {
    const P = { hatch: 0, stipple: 1, engrave: 2, flat: 3, none: 4 }[pattern] ?? 0;
    const m = new THREE.ShaderMaterial({
      vertexShader: surfVert, fragmentShader: surfFrag, side, transparent: opacity < 1,
      uniforms: {
        uPaper: { value: new THREE.Color() }, uInk: { value: new THREE.Color() }, uAcc: { value: new THREE.Color() }, uFill: { value: new THREE.Color() },
        uTone: { value: tone }, uShade: { value: shade }, uAccMix: { value: acc }, uFillMix: { value: fill ? fillMix : 0 },
        uPattern: { value: P }, uScale: { value: scale }, uAngle: { value: angle }, uDpr: { value: 1 },
        uLight: { value: this.light }, uOpacity: { value: opacity }, uRim: { value: rim },
      },
    });
    m.userData.fill = fill;
    this.mats.add(m); this._syncMat(m);
    return m;
  }

  // Thick screen-space lines. pts: flat array of segment pairs [x,y,z, x,y,z, ...]
  lines(pts, { width = 1.2, role = 'ink', dashed = false, dash = 6, gap = 4, opacity = 1 } = {}) {
    const g = new LineSegmentsGeometry();
    g.setPositions(pts instanceof Float32Array ? pts : new Float32Array(pts));
    const m = new LineMaterial({ linewidth: width * this.dpr, dashed, dashSize: dash, gapSize: gap, worldUnits: false, transparent: opacity < 1, opacity });
    m.userData.role = role;
    m.color.copy(role === 'acc' ? this.palette.acc : role === 'paper' ? this.palette.paper : this.palette.ink);
    m.resolution.set(this.rtCol.width, this.rtCol.height);
    this.lineMats.add(m);
    const l = new LineSegments2(g, m);
    if (dashed) l.computeLineDistances();
    l.layers.set(LINE_LAYER);
    return l;
  }

  // polyline helper -> segment pairs
  static poly(points, closed = false) {
    const out = [];
    for (let i = 0; i < points.length - 1; i++) out.push(...points[i], ...points[i + 1]);
    if (closed) out.push(...points[points.length - 1], ...points[0]);
    return out;
  }

  noOutline(o) { o.traverse(c => c.layers.set(LINE_LAYER)); return o; }

  setScene(group) {
    if (this.active) this.scene.remove(this.active);
    this.active = group;
    if (group) this.scene.add(group);
  }

  render(time = 0) {
    const r = this.renderer, cam = this.camera;
    this.ndMat.uniforms.uFar.value = cam.far;
    // pass 1: normals + depth of outlined geometry only
    cam.layers.set(0);
    this.scene.overrideMaterial = this.ndMat;
    r.setRenderTarget(this.rtND);
    r.setClearColor(new THREE.Color(.5, .5, 1), 1);
    r.clear();
    r.render(this.scene, cam);
    this.scene.overrideMaterial = null;
    // pass 2: surfaces + lines
    cam.layers.enableAll();
    r.setRenderTarget(this.rtCol);
    r.setClearColor(this.palette.paper, 1);
    r.clear();
    r.render(this.scene, cam);
    // composite
    this.comp.uniforms.uTime.value = time;
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
  }
}
