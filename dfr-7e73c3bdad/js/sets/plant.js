// Set "plant": surface processing plant (ion exchange, elution / precipitation / drumming)
// and the lab bench test rig (vein core in a Hoek cell in a press).
// Units: metres. Plant floor at y = 0 around the origin; the lab bench lives at LAB.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export default function build(ink, THREE) {
  const g = new THREE.Group();
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const v = a => (a.isVector3 ? a.clone() : V(...a));
  const UP = V(0, 1, 0);
  const ONE = V(1, 1, 1);
  const TAU = Math.PI * 2;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
  const ease = x => { x = clamp(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };

  // ------------------------------------------------------------------ batching
  // Static parts are merged per material so the scene stays a few dozen draw calls.
  const batches = new Map();
  function put(geo, mat, m4) {
    let gg = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m4) gg.applyMatrix4(m4);
    for (const k of Object.keys(gg.attributes)) if (!['position', 'normal', 'uv'].includes(k)) gg.deleteAttribute(k);
    if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(gg.attributes.position.count * 2), 2));
    gg.clearGroups();
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(gg);
    geo.dispose();
  }
  function flush(parent) {
    for (const [mat, list] of batches) parent.add(new THREE.Mesh(mergeGeometries(list), mat));
    batches.clear();
  }
  const M4 = (p = [0, 0, 0], q = null, s = null) =>
    new THREE.Matrix4().compose(v(p), q || new THREE.Quaternion(), s ? v(s) : ONE);
  const qDir = d => new THREE.Quaternion().setFromUnitVectors(UP, v(d).normalize());
  const qY = a => new THREE.Quaternion().setFromAxisAngle(UP, a);
  const radial = th => V(Math.sin(th), 0, Math.cos(th)); // CylinderGeometry angle convention
  function perp(d) {
    const a = Math.abs(d.y) < .9 ? UP : V(1, 0, 0);
    const u = V().crossVectors(d, a).normalize();
    return [u, V().crossVectors(d, u).normalize()];
  }

  // ------------------------------------------------------------------ lines
  const plantLines = {}, labLines = {};
  let lineSets = plantLines, curParent = g;
  function L(key, pts) { (lineSets[key] = lineSets[key] || []).push(...pts); }
  const needles = [];
  const Lpoly = (key, pts, closed) => {
    const P = pts.map(v);
    for (let i = 0; i < P.length - 1; i++) L(key, [...P[i].toArray(), ...P[i + 1].toArray()]);
    if (closed) L(key, [...P[P.length - 1].toArray(), ...P[0].toArray()]);
  };
  function circlePts(c, n1, r, seg = 48, a0 = 0, a1 = TAU) {
    c = v(c); const [u, w] = perp(v(n1).normalize()); const out = [];
    for (let i = 0; i <= seg; i++) {
      const a = a0 + (a1 - a0) * i / seg;
      out.push(c.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r));
    }
    return out;
  }

  // ------------------------------------------------------------------ materials
  const mat = {
    floor: ink.mat({ pattern: 'none', tone: 0, shade: 0 }),
    plinth: ink.mat({ pattern: 'stipple', tone: .1, shade: .45 }),
    shell: ink.mat({ pattern: 'engrave', tone: .04, shade: .6, angle: 90 }),
    shellIn: ink.mat({ pattern: 'hatch', tone: .2, shade: .3, angle: 45, side: THREE.BackSide }),
    cut: ink.mat({ pattern: 'flat', fill: 'ink', tone: 0, shade: 0, side: THREE.DoubleSide }),
    steel: ink.mat({ pattern: 'hatch', tone: 0, shade: .7, angle: 45 }),
    steelD: ink.mat({ pattern: 'hatch', tone: .25, shade: .6, angle: 45 }),
    pipeH: ink.mat({ pattern: 'engrave', tone: .03, shade: .6, angle: 0 }),
    pipeV: ink.mat({ pattern: 'engrave', tone: .03, shade: .6, angle: 90 }),
    flange: ink.mat({ pattern: 'hatch', tone: .05, shade: .65, angle: -45 }),
    bolt: ink.mat({ pattern: 'flat', fill: 'ink', tone: 0, shade: 0 }),
    grate: ink.mat({ pattern: 'hatch', tone: .3, shade: .3, angle: 0, scale: .7 }),
    paint: ink.mat({ pattern: 'hatch', tone: .08, shade: .6, angle: 30 }),
    dark: ink.mat({ pattern: 'hatch', tone: .55, shade: .35, angle: -30 }),
    rubber: ink.mat({ pattern: 'flat', fill: 'ink', tone: 0, shade: 0 }),
    glass: ink.mat({ pattern: 'engrave', tone: .0, shade: .25, angle: 90 }),
    rock: ink.mat({ pattern: 'stipple', tone: .22, shade: .5 }),
    vein: ink.mat({ pattern: 'stipple', fill: 'acc', tone: .3, shade: .3, side: THREE.DoubleSide }),
    powder: ink.mat({ pattern: 'stipple', fill: 'acc', tone: .28, shade: .35, side: THREE.DoubleSide }),
    powderCut: ink.mat({ pattern: 'stipple', fill: 'acc', tone: .42, shade: 0, side: THREE.DoubleSide }),
    wood: ink.mat({ pattern: 'hatch', tone: .12, shade: .4, angle: 0, scale: 1.3 }),
    plate: ink.mat({ pattern: 'hatch', tone: .06, shade: .55, angle: 90, scale: .8 }),
    liquid: ink.mat({ pattern: 'engrave', tone: .2, shade: .1, angle: 0 }),
  };

  // ------------------------------------------------------------------ primitives
  function cylAB(a, b, r, m, seg = 24, open = false, rTop = null) {
    const A = v(a), B = v(b), d = B.clone().sub(A), len = d.length();
    put(new THREE.CylinderGeometry(rTop ?? r, r, len, seg, 1, open), m, M4(A.clone().add(B).multiplyScalar(.5), qDir(d)));
  }
  function box(p, s, m, rotY = 0) { put(new THREE.BoxGeometry(...s), m, M4(p, qY(rotY))); }
  function boxAB(a, b, w, h, m) { // beam from a to b with cross-section w x h (h along up-ish)
    const A = v(a), B = v(b), d = B.clone().sub(A), len = d.length();
    const q = qDir(d);
    put(new THREE.BoxGeometry(w, len, h), m, M4(A.clone().add(B).multiplyScalar(.5), q));
  }
  // ring of hex bolt heads (and studs) around axis `dir` at point p
  function boltRing(p, dir, rc, n, rb, len, m = mat.bolt, phase = .5) {
    const P = v(p), d = v(dir).normalize(), [u, w] = perp(d);
    for (let i = 0; i < n; i++) {
      const a = (i + phase) / n * TAU;
      const c = P.clone().addScaledVector(u, Math.cos(a) * rc).addScaledVector(w, Math.sin(a) * rc);
      cylAB(c, c.clone().addScaledVector(d, len), rb, m, 6);
    }
  }
  // pipe flange: disc + bolts on both faces
  function flange(p, dir, r, { m = mat.flange, t = null, n = 8 } = {}) {
    const P = v(p), d = v(dir).normalize();
    const ro = r * 1.7 + .02, tt = t ?? Math.max(.02, r * .45);
    cylAB(P.clone().addScaledVector(d, -tt), P.clone().addScaledVector(d, tt), ro, m, 32);
    const rc = (r + ro) / 2 + .005, rb = Math.max(.008, (ro - r) * .16);
    boltRing(P.clone().addScaledVector(d, tt), d, rc, n, rb, rb * 1.4);
    boltRing(P.clone().addScaledVector(d, -tt), d.clone().negate(), rc, n, rb, rb * 1.4);
  }
  function elbow(P, a, b, R, r, m) {
    const X = b.clone().negate(), Y = a.clone(), Z = V().crossVectors(a, b);
    const C = P.clone().addScaledVector(a, -R).addScaledVector(b, R);
    const mm = new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(C);
    put(new THREE.TorusGeometry(R, r, 14, 10, Math.PI / 2), m, mm);
  }
  // orthogonal pipe run with long-radius elbows. Returns segment info for valves, flanges and flow lines.
  function pipe(pts, r, { bend = null, ends = true, startFlange = ends, endFlange = ends, joints = [] } = {}) {
    const P = pts.map(v), R = bend ?? Math.max(r * 3, .08);
    const segs = [];
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], d = b.clone().sub(a).normalize();
      const s = i === 0 ? a : a.clone().addScaledVector(d, R);
      const e = i === P.length - 2 ? b : b.clone().addScaledVector(d, -R);
      cylAB(s, e, r, Math.abs(d.y) > .7 ? mat.pipeV : mat.pipeH, 18, true);
      segs.push({ a, b, d });
    }
    for (let i = 1; i < P.length - 1; i++) elbow(P[i], segs[i - 1].d, segs[i].d, R, r, mat.pipeH);
    if (startFlange) flange(P[0].clone().addScaledVector(segs[0].d, .03), segs[0].d, r);
    if (endFlange) { const s = segs[segs.length - 1]; flange(s.b.clone().addScaledVector(s.d, -.03), s.d, r); }
    for (const [i, f] of joints) { const s = segs[i]; flange(s.a.clone().lerp(s.b, f), s.d, r); }
    return segs;
  }
  // gate valve with rising stem and handwheel
  function valve(p, dir, r, up = UP, { wheel = 2.4 } = {}) {
    const P = v(p), d = v(dir).normalize(), U = v(up).normalize();
    put(new THREE.SphereGeometry(r * 1.55, 20, 14), mat.steelD, M4(P));
    flange(P.clone().addScaledVector(d, r * 1.9), d, r);
    flange(P.clone().addScaledVector(d, -r * 1.9), d, r);
    cylAB(P, P.clone().addScaledVector(U, r * 3.2), r * .9, mat.steelD, 16);
    flange(P.clone().addScaledVector(U, r * 3.2), U, r * .55, { n: 6 });
    const top = P.clone().addScaledVector(U, r * 5.2);
    cylAB(P.clone().addScaledVector(U, r * 3.2), top.clone().addScaledVector(U, r * .8), r * .14, mat.steel, 8);
    // yoke
    const [u] = perp(U);
    for (const sgn of [-1, 1]) cylAB(P.clone().addScaledVector(U, r * 3.4).addScaledVector(u, sgn * r * .55), top.clone().addScaledVector(u, sgn * r * .45), r * .12, mat.steel, 6);
    const wr = r * wheel;
    put(new THREE.TorusGeometry(wr, r * .14, 8, 36), mat.steel, M4(top, qDir(U).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2))));
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU, [uu, ww] = perp(U);
      cylAB(top, top.clone().addScaledVector(uu, Math.cos(a) * wr).addScaledVector(ww, Math.sin(a) * wr), r * .09, mat.steel, 6);
    }
  }
  // dashed flow line drawn just in front of a pipe run (towards the camera)
  const flows = [];
  function flowLine(segs, r, toCam, role, { width = 2, dash = .25, gap = .18, speed = .6, lift = 2 } = {}) {
    const off = v(toCam).normalize().multiplyScalar(r * lift);
    const pts = [];
    for (const s of segs) pts.push(...s.a.clone().add(off).toArray(), ...s.b.clone().add(off).toArray());
    const l = ink.lines(pts, { width, role, dashed: true, dash, gap });
    l.material.worldUnits = false;
    l.userData.speed = speed;
    flows.push(l); g.add(l);
    return l;
  }
  // flow arrow head (chevron) at point p pointing along d
  function chevron(key, p, d, s, side) {
    const P = v(p), D = v(d).normalize(), S = v(side).normalize();
    const back = P.clone().addScaledVector(D, -s);
    L(key, [...back.clone().addScaledVector(S, s * .6).toArray(), ...P.toArray(), ...P.toArray(), ...back.clone().addScaledVector(S, -s * .6).toArray()]);
  }

  // ===================================================================== PLANT
  // Floor: paper, with faint slab joints.
  { // floor: paper, not outlined (grazing depth would ink the horizon)
    const f = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), mat.floor);
    f.rotation.x = -Math.PI / 2; f.position.x = 6; g.add(ink.noOutline(f));
  }
  for (let x = -12; x <= 24; x += 4) L('floor', [x, .002, -10, x, .002, 12]);
  for (let z = -10; z <= 12; z += 4) L('floor', [-12, .002, z, 24, .002, z]);

  // ---------------------------------------------------- ion-exchange column
  const R = 1.25, TH = .05;           // shell radius and (drawn) wall thickness
  const Y0 = 1.5, Y1 = 5.9;           // straight shell
  const HD = .62;                     // 2:1 ellipsoidal head depth
  const CA = 1.75, CB = 5.6;          // cutaway height range
  const BED0 = 1.95, BED1 = 4.75;     // resin bed
  const camIX = V(8.6, 4.0, 13.0);
  const thC = Math.atan2(camIX.x, camIX.z); // direction of camera from the column axis
  const WED = THREE.MathUtils.degToRad(104);
  const thS = thC + WED / 2, thL = TAU - WED; // shell sector kept
  const toCamIX = V(camIX.x, 0, camIX.z).normalize().add(V(0, .25, 0)).normalize();

  put(new THREE.BoxGeometry(3.6, .18, 3.6), mat.plinth, M4([0, .09, 0]));
  // shell: full below / above the cut, sector in the cut zone
  const shellPart = (y0, y1, sector) => {
    const h = y1 - y0, c = [0, (y0 + y1) / 2, 0];
    put(new THREE.CylinderGeometry(R, R, h, 72, 1, true, sector ? thS : 0, sector ? thL : TAU), mat.shell, M4(c));
    put(new THREE.CylinderGeometry(R - TH, R - TH, h, 72, 1, true, sector ? thS : 0, sector ? thL : TAU), mat.shellIn, M4(c));
  };
  shellPart(Y0, CA, false); shellPart(CA, CB, true); shellPart(CB, Y1, false);
  // section faces of the wall (solid black, thin-wall convention)
  for (const th of [thS, thS + thL]) {
    put(new THREE.BoxGeometry(TH, CB - CA, .004), mat.cut, M4(radial(th).multiplyScalar(R - TH / 2).add(V(0, (CA + CB) / 2, 0)), qY(th - Math.PI / 2)));
  }
  for (const y of [CA, CB]) {
    put(new THREE.RingGeometry(R - TH, R, 24, 1, thC - WED / 2 - Math.PI / 2, WED), mat.cut, M4([0, y, 0], new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2)));
  }
  // girth seams and head welds
  for (const y of [Y0 + .02, 2.95, 4.45, Y1 - .02]) {
    if (y > CA && y < CB) Lpoly('seam', circlePts([0, y, 0], UP, R + .004, 60, -thS + Math.PI / 2 - thL, -thS + Math.PI / 2));
    else Lpoly('seam', circlePts([0, y, 0], UP, R + .004, 72));
  }
  // heads
  put(new THREE.SphereGeometry(R, 56, 14, 0, TAU, 0, Math.PI / 2), mat.shell, M4([0, Y1, 0], null, [1, HD / R, 1]));
  put(new THREE.SphereGeometry(R, 56, 14, 0, TAU, Math.PI / 2, Math.PI / 2), mat.shell, M4([0, Y0, 0], null, [1, HD / R, 1]));
  // legs (4 I-section legs with gussets and base plates)
  for (let i = 0; i < 4; i++) {
    const a = thC + Math.PI / 4 + i * Math.PI / 2, d = radial(a);
    const c = d.clone().multiplyScalar(R + .07);
    box([c.x, (.18 + 2.15) / 2, c.z], [.2, 2.15 - .18, .2], mat.paint, a);
    box([c.x, .2, c.z], [.42, .04, .42], mat.steel, a);
    put(new THREE.BoxGeometry(.24, .5, .02), mat.steel, M4([c.x + d.x * .08, 1.95, c.z + d.z * .08], qY(a - Math.PI / 2)));
    for (const s of [-1, 1]) { const q = V(-d.z, 0, d.x).multiplyScalar(s * .14).add(c); cylAB([q.x, .21, q.z], [q.x, .27, q.z], .018, mat.bolt, 6); }
  }

  // nozzle stub from the shell: neck along dir, flange at end
  function nozzle(base, dir, r, len, { blind = false } = {}) {
    const B = v(base), d = v(dir).normalize(), E = B.clone().addScaledVector(d, len);
    cylAB(B, E, r, mat.pipeH, 24);
    flange(E.clone().addScaledVector(d, -.03), d, r, { n: r > .15 ? 16 : 8 });
    if (blind) {
      cylAB(E, E.clone().addScaledVector(d, .04), r * 2 + .02, mat.flange, 40);
      boltRing(E.clone().addScaledVector(d, .04), d, r * 1.5 + .02, 16, .018, .03);
    }
    return E;
  }
  // top inlet & bottom outlet
  nozzle([0, Y1 + HD - .05, 0], UP, .1, .32);
  nozzle([0, Y0 - HD + .05, 0], [0, -1, 0], .1, .3);
  // manway (side, with blind cover and davit)
  const thM = thC - WED / 2 - THREE.MathUtils.degToRad(42);
  const mwB = radial(thM).multiplyScalar(R - .05).add(V(0, 2.55, 0));
  const mwE = nozzle(mwB, radial(thM), .3, .38, { blind: true });
  {
    const d = radial(thM), side = V(-d.z, 0, d.x);
    const hinge = mwE.clone().addScaledVector(side, -.75).addScaledVector(d, -.1);
    cylAB(hinge.clone().add(V(0, -.45, 0)), hinge.clone().add(V(0, .55, 0)), .025, mat.steel, 10);
    cylAB(hinge.clone().add(V(0, .55, 0)), mwE.clone().add(V(0, .55, 0)).addScaledVector(d, .02), .022, mat.steel, 10);
    cylAB(mwE.clone().add(V(0, .55, 0)).addScaledVector(d, .02), mwE.clone().addScaledVector(d, .04).add(V(0, .05, 0)), .012, mat.steel, 6);
    cylAB(mwE.clone().add(V(0, .3, 0)), mwE.clone().add(V(0, .3, 0)).addScaledVector(d, .1), .01, mat.steel, 6);
  }
  // resin sample / sight nozzles, right side
  const thN = thC + WED / 2 + THREE.MathUtils.degToRad(22);
  for (const y of [2.3, 3.2, 4.1]) nozzle(radial(thN).multiplyScalar(R - .03).add(V(0, y, 0)), radial(thN), .045, .24);
  // resin transfer nozzle on top head + vent
  nozzle(radial(thC + 2.2).multiplyScalar(.55).add(V(0, Y1 + .45, 0)), UP, .07, .28);
  nozzle(radial(thC + 3.3).multiplyScalar(.75).add(V(0, Y1 + .3, 0)), UP, .04, .3);
  // nameplate
  put(new THREE.BoxGeometry(.32, .2, .01), mat.steel, M4(radial(thM + .45).multiplyScalar(R + .006).add(V(0, 1.85, 0)), qY(thM + .45)));

  // internals visible through the cut: nozzle plate (under-drain) and top distributor
  put(new THREE.CylinderGeometry(R - TH, R - TH, .09, 64, 1, false, thS, thL), mat.steelD, M4([0, BED0 - .05, 0]));
  for (const th of [thS, thS + thL]) put(new THREE.BoxGeometry(R - TH, .09, .004), mat.cut, M4(radial(th).multiplyScalar((R - TH) / 2).add(V(0, BED0 - .05, 0)), qY(th - Math.PI / 2)));
  for (let i = 0; i < 9; i++) { // strainer nozzles under the plate
    const a = thC + Math.PI + (i - 4) * .3, c = radial(a).multiplyScalar(.85);
    cylAB([c.x, BED0 - .2, c.z], [c.x, BED0 - .09, c.z], .025, mat.steel, 8);
  }
  // top distributor: hub + laterals
  cylAB([0, Y1 + .3, 0], [0, 5.2, 0], .09, mat.pipeV, 18);
  put(new THREE.SphereGeometry(.12, 16, 12), mat.steelD, M4([0, 5.2, 0]));
  for (let i = 0; i < 6; i++) {
    const a = thC + Math.PI + (i - 2.5) * (TAU / 6) * .55;
    const e = radial(a).multiplyScalar(R - .16).add(V(0, 5.2, 0));
    cylAB([0, 5.2, 0], e, .035, mat.pipeH, 10);
    cylAB(e, e.clone().add(V(0, -.12, 0)), .035, mat.pipeV, 10);
  }

  // ---------------------------------------------------- resin beads (instanced)
  const beadR = .05, sp = .104;
  const beadPos = [];
  for (const [k, th] of [[0, thS], [1, thS + thL]]) {
    const d = radial(th), inward = V(0, 1, 0).cross(d).multiplyScalar(k ? 1 : -1); // into the kept sector
    for (let layer = 0; layer < 2; layer++) {
      let row = 0;
      for (let y = BED0 + beadR; y < BED1 - beadR * .5; y += sp * .87, row++) {
        for (let s = beadR + .01 + ((row + layer) % 2) * sp / 2; s < R - TH - beadR; s += sp) {
          const j = Math.sin(s * 91.7 + y * 37.1 + layer * 5) * .008;
          beadPos.push(d.clone().multiplyScalar(s + j).addScaledVector(inward, beadR + .002 + layer * sp * .8).add(V(0, y + j, 0)));
        }
      }
    }
  }
  // The engine's fragment shader does not see per-instance colour, so the loading state is shown with three
  // instanced meshes (fresh / loading / loaded) and each bead is scaled to zero in the two it is not in.
  const beadGeo = new THREE.SphereGeometry(beadR, 12, 9);
  const beadSets = [
    mat.steel,
    ink.mat({ pattern: 'hatch', tone: 0, shade: .5, acc: .4 }),
    ink.mat({ pattern: 'hatch', tone: 0, shade: .42, acc: 1 }),
  ].map(m => { const im = new THREE.InstancedMesh(beadGeo, m, beadPos.length); g.add(im); return im; });
  const beadState = new Int8Array(beadPos.length).fill(-1);
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  function setBead(i, s) {
    if (beadState[i] === s) return;
    beadState[i] = s;
    beadSets.forEach((im, k) => im.setMatrixAt(i, k === s ? M4(beadPos[i]) : ZERO));
  }
  for (let i = 0; i < beadPos.length; i++) setBead(i, 0);
  // loading-front marker: two radial dashes across the cut faces at y = 0 (moved by update)
  const frontLine = (() => {
    const a = radial(thS).multiplyScalar(R - TH + .01), b = radial(thS + thL).multiplyScalar(R - TH + .01);
    const o = toCamIX.clone().multiplyScalar(.09);
    return ink.lines([a.x + o.x, 0, a.z + o.z, o.x, 0, o.z, o.x, 0, o.z, b.x + o.x, 0, b.z + o.z], { width: 1.6, role: 'ink', dashed: true, dash: .07, gap: .05 });
  })();
  g.add(frontLine);

  // ---------------------------------------------------- ladder + top platform
  {
    const thLd = thC + WED / 2 + THREE.MathUtils.degToRad(62);
    const d = radial(thLd), s = V(-d.z, 0, d.x), c = d.clone().multiplyScalar(R + .32);
    const yTop = Y1 + .1;
    for (const k of [-1, 1]) cylAB(c.clone().addScaledVector(s, k * .23).setY(.18), c.clone().addScaledVector(s, k * .23).setY(yTop + 1.05), .022, mat.steel, 8);
    for (let y = .45; y < yTop + .1; y += .3) cylAB(c.clone().addScaledVector(s, -.23).setY(y), c.clone().addScaledVector(s, .23).setY(y), .012, mat.steel, 6);
    for (const y of [1.0, 3.0, 5.0]) for (const k of [-1, 1]) boxAB(c.clone().addScaledVector(s, k * .23).setY(y), d.clone().multiplyScalar(R).addScaledVector(s, k * .23).setY(y), .03, .03, mat.steel);
    // safety cage: hoops + vertical straps
    const cc = c.clone().addScaledVector(d, .3);
    for (let y = 2.4; y < yTop + 1.0; y += .7) {
      Lpoly('cage', circlePts(cc.clone().setY(y), UP, .36, 24, 0, TAU).filter(p => p.clone().sub(cc.clone().setY(y)).dot(d) > -.18));
    }
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 - .9 + i * .45 + Math.PI / 2; // straps spread around the outer half
      const off = d.clone().multiplyScalar(Math.cos(a - Math.PI / 2) * .36).addScaledVector(s, Math.sin(a - Math.PI / 2) * .36);
      Lpoly('cage', [cc.clone().add(off).setY(2.4), cc.clone().add(off).setY(yTop + .95)]);
    }
    // platform: annular sector at the shell top, behind the column
    const a0 = thLd - 1.0, span = 2.2;
    put(new THREE.CylinderGeometry(R + .85, R + .85, .05, 48, 1, false, a0, span), mat.grate, M4([0, yTop, 0]));
    // handrail posts and rails
    const rail = [];
    for (let i = 0; i <= 8; i++) {
      const a = a0 + span * i / 8;
      if (Math.abs(a - thLd) < .12) continue;
      const p = radial(a).multiplyScalar(R + .82);
      cylAB(p.clone().setY(yTop), p.clone().setY(yTop + 1.05), .02, mat.steel, 6);
    }
    for (let i = 0; i <= 40; i++) rail.push(radial(a0 + span * i / 40).multiplyScalar(R + .82));
    for (const h of [.55, 1.05]) Lpoly('rail', rail.map(p => p.clone().setY(yTop + h)));
    for (const h of [.55, 1.05]) {
      for (let i = 0; i < rail.length - 1; i += 1) cylAB(rail[i].clone().setY(yTop + h), rail[i + 1].clone().setY(yTop + h), .016, mat.steel, 6);
    }
    // brackets under platform
    for (let i = 0; i <= 4; i++) {
      const a = a0 + span * i / 4, p = radial(a);
      boxAB(p.clone().multiplyScalar(R).setY(yTop - .02), p.clone().multiplyScalar(R + .8).setY(yTop - .02), .05, .1, mat.steel);
      boxAB(p.clone().multiplyScalar(R).setY(yTop - .6), p.clone().multiplyScalar(R + .75).setY(yTop - .05), .04, .04, mat.steel);
    }
  }

  // ---------------------------------------------------- pipework
  const PR = .1;
  // pregnant solution in (from the wellfield, left), over the top into the inlet nozzle
  const yIn = Y1 + HD + .55;
  const pregSegs = pipe([[-7.5, yIn, 0], [0, yIn, 0], [0, Y1 + HD + .3, 0]], PR, { startFlange: false, joints: [[0, .45]] });
  valve([-1.6, yIn, 0], [1, 0, 0], PR, UP);
  // pipe rack support for the inlet line
  for (const x of [-3.8, -6.6]) {
    cylAB([x, 0, -.25], [x, yIn - PR - .05, -.25], .07, mat.paint, 12);
    boxAB([x, yIn - PR - .03, -.6], [x, yIn - PR - .03, .4], .14, .06, mat.paint);
    box([x, .02, -.25], [.4, .04, .4], mat.steel);
    put(new THREE.TorusGeometry(PR + .012, .008, 6, 20, Math.PI), mat.steel, M4([x, yIn, 0], qY(Math.PI / 2)));
  }

  // barren out: bottom nozzle -> O2 skid -> carbonate make-up -> back to injector
  const yB = .5, zB = 1.75, xRis = 6.3, yRet = 3.3;
  const barSegs = pipe([[0, Y0 - HD - .28, 0], [0, yB, 0], [1.6, yB, 0], [1.6, yB, zB], [xRis, yB, zB], [xRis, yRet, zB], [xRis, yRet, -7]], PR,
    { endFlange: false, joints: [[2, .5], [3, .2], [3, .62], [4, .5], [5, .3]] });
  valve([.9, yB, 0], [1, 0, 0], PR, UP, { wheel: 2.2 });
  valve([xRis, 1.6, zB], [0, 1, 0], PR, V(-1, 0, 0), { wheel: 2 });
  // pipe shoes on the floor run
  for (const x of [2.4, 4.9]) box([x, (yB - PR) / 2 + .01, zB], [.12, yB - PR - .02, .3], mat.steel);
  // return line support at the back
  for (const z of [-1.5, -5]) {
    cylAB([xRis + .3, 0, z], [xRis + .3, yRet - PR - .04, z], .07, mat.paint, 12);
    boxAB([xRis - .3, yRet - PR - .03, z], [xRis + .5, yRet - PR - .03, z], .14, .06, mat.paint);
    box([xRis + .3, .02, z], [.4, .04, .4], mat.steel);
  }

  // ---------------------------------------------------- oxygen top-up skid
  const skX = 3.3, skZ = zB + .05;
  {
    // skid base frame (channel steel), drip tray
    const W = 1.9, D = 1.3;
    for (const z of [-D / 2, D / 2]) boxAB([skX - W / 2, .08, skZ + z], [skX + W / 2, .08, skZ + z], .1, .14, mat.paint);
    for (const x of [-W / 2, 0, W / 2]) boxAB([skX + x, .08, skZ - D / 2], [skX + x, .08, skZ + D / 2], .1, .12, mat.paint);
    box([skX, .16, skZ - .35], [W - .1, .02, .6], mat.grate);
    // inline static mixer (wider spool) with injection quill
    cylAB([skX - .35, yB, zB], [skX + .35, yB, zB], PR * 1.45, mat.pipeH, 24);
    flange([skX - .37, yB, zB], [1, 0, 0], PR * 1.45);
    flange([skX + .37, yB, zB], [1, 0, 0], PR * 1.45);
    // O2 bottles in a rack (behind the line)
    const bottles = [];
    for (let i = 0; i < 3; i++) {
      const bx = skX - .55 + i * .34, bz = skZ - .38, h = 1.45, r = .115;
      bottles.push([bx, bz]);
      cylAB([bx, .17, bz], [bx, .17 + h - r, bz], r, mat.pipeV, 28);
      put(new THREE.SphereGeometry(r, 28, 10, 0, TAU, 0, Math.PI / 2), mat.pipeV, M4([bx, .17 + h - r, bz]));
      cylAB([bx, .17 + h - .02, bz], [bx, .17 + h + .07, bz], .03, mat.steelD, 10);
      put(new THREE.TorusGeometry(.04, .01, 6, 14), mat.steel, M4([bx, .17 + h + .1, bz], new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2)));
      cylAB([bx, .17 + h + .04, bz], [bx, .17 + h + .04, bz + .09], .014, mat.steel, 8);
      Lpoly('bottle', circlePts([bx, .17 + h * .78, bz], UP, r + .003, 32));
    }
    // rack frame + chain
    for (const x of [skX - .8, skX + .5]) cylAB([x, .17, skZ - .55], [x, 1.35, skZ - .55], .025, mat.steel, 8);
    boxAB([skX - .8, 1.15, skZ - .55], [skX + .5, 1.15, skZ - .55], .04, .06, mat.steel);
    Lpoly('rail', [[skX - .8, 1.0, skZ - .25], [skX + .5, 1.0, skZ - .25]]);
    // manifold: pigtails -> header -> regulator -> flowmeter -> quill
    const yh = 1.72;
    for (const [bx, bz] of bottles) {
      const t = new THREE.CatmullRomCurve3([V(bx, 1.71, bz + .09), V(bx, 1.84, bz + .2), V(bx + .05, yh, skZ - .05)]);
      put(new THREE.TubeGeometry(t, 12, .01, 6), mat.steel);
    }
    cylAB([skX - .7, yh, skZ - .05], [skX + .5, yh, skZ - .05], .022, mat.pipeH, 10);
    // regulator body + dome + gauges
    const rg = V(skX + .62, yh, skZ - .05);
    put(new THREE.BoxGeometry(.1, .12, .1), mat.steelD, M4(rg));
    cylAB(rg.clone().add(V(0, .06, 0)), rg.clone().add(V(0, .2, 0)), .055, mat.steel, 18);
    cylAB(rg.clone().add(V(0, .2, 0)), rg.clone().add(V(0, .27, 0)), .015, mat.steel, 8);
    gaugeAt(rg.clone().add(V(-.11, .1, .06)), V(.3, 0, 1), .055, 'g1');
    gaugeAt(rg.clone().add(V(.11, .1, .06)), V(.3, 0, 1), .055, 'g2');
    // vertical drop to the quill on the mixer, with a rotameter tube
    const q0 = rg.clone().add(V(.08, 0, 0));
    cylAB(q0, V(skX + .78, yh, skZ - .05), .018, mat.pipeH, 8);
    cylAB(V(skX + .78, yh, skZ - .05), V(skX + .78, 1.15, skZ - .05), .018, mat.pipeV, 8);
    cylAB(V(skX + .78, 1.15, skZ - .05), V(skX + .78, .82, skZ - .05), .035, mat.glass, 16);
    for (const y of [1.15, .82]) cylAB(V(skX + .78, y - .02, skZ - .05), V(skX + .78, y + .02, skZ - .05), .05, mat.steelD, 12);
    cylAB(V(skX + .78, .82, skZ - .05), V(skX + .78, yB + PR * 1.5 + .05, skZ - .05), .018, mat.pipeV, 8);
    cylAB(V(skX + .78, yB + PR * 1.5 + .05, skZ - .05), V(skX + .1, yB + PR * 1.5 + .05, skZ - .05), .018, mat.pipeH, 8);
    cylAB(V(skX + .1, yB + PR * 1.5 + .05, skZ - .05), V(skX + .1, yB, zB - .02), .02, mat.pipeV, 8);
    // tiny float in rotameter
    put(new THREE.SphereGeometry(.022, 10, 8), mat.bolt, M4([skX + .78, .98, skZ - .05]));
  }

  // ---------------------------------------------------- carbonate make-up tank + dosing pump
  const ctX = 5.25, ctZ = -.1;
  {
    const r = .55, y0 = .6, h = 1.25;
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .4, p = radial(a).multiplyScalar(r - .02); cylAB([ctX + p.x, 0, ctZ + p.z], [ctX + p.x, y0 + .1, ctZ + p.z], .035, mat.paint, 8); box([ctX + p.x, .015, ctZ + p.z], [.16, .03, .16], mat.steel); }
    put(new THREE.SphereGeometry(r, 40, 8, 0, TAU, Math.PI / 2, Math.PI / 2), mat.shell, M4([ctX, y0, ctZ], null, [1, .45, 1]));
    cylAB([ctX, y0, ctZ], [ctX, y0 + h, ctZ], r, mat.shell, 48, true);
    put(new THREE.CylinderGeometry(r + .03, r + .03, .03, 48), mat.flange, M4([ctX, y0 + h, ctZ]));
    for (const y of [y0 + .4, y0 + .85]) Lpoly('seam', circlePts([ctX, y, ctZ], UP, r + .003, 48));
    // lid, agitator gearmotor, bridge
    boxAB([ctX - r, y0 + h + .05, ctZ], [ctX + r, y0 + h + .05, ctZ], .12, .08, mat.paint);
    cylAB([ctX, y0 + h + .09, ctZ], [ctX, y0 + h + .24, ctZ], .09, mat.steelD, 20);
    cylAB([ctX, y0 + h + .24, ctZ], [ctX, y0 + h + .52, ctZ], .1, mat.steel, 20);
    for (let y = y0 + h + .28; y < y0 + h + .5; y += .045) Lpoly('seam', circlePts([ctX, y, ctZ], UP, .102, 20));
    put(new THREE.SphereGeometry(.1, 20, 8, 0, TAU, 0, Math.PI / 2), mat.steel, M4([ctX, y0 + h + .52, ctZ], null, [1, .4, 1]));
    // hatch on lid
    box([ctX - .28, y0 + h + .04, ctZ + .2], [.22, .04, .2], mat.steelD);
    // sight level gauge
    cylAB([ctX + r + .06, y0 + .15, ctZ], [ctX + r + .06, y0 + h - .1, ctZ], .02, mat.glass, 10);
    for (const y of [y0 + .15, y0 + h - .1]) cylAB([ctX + r, y, ctZ], [ctX + r + .06, y, ctZ], .015, mat.steel, 6);
    // dosing pump on a little plinth, line to the barren main
    box([ctX + .75, .08, ctZ + .75], [.5, .16, .35], mat.plinth);
    box([ctX + .72, .3, ctZ + .75], [.22, .26, .2], mat.steelD);
    cylAB([ctX + .83, .3, ctZ + .75], [ctX + 1.0, .3, ctZ + .75], .07, mat.steel, 16);
    cylAB([ctX, y0 - .25, ctZ], [ctX, .3, ctZ], .025, mat.pipeV, 8);
    const ds = [[ctX, .3, ctZ], [ctX, .3, ctZ + .75], [ctX + .6, .3, ctZ + .75]];
    for (let i = 0; i < 2; i++) cylAB(ds[i], ds[i + 1], .025, mat.pipeH, 8);
    const ds2 = [[ctX + .72, .43, ctZ + .75], [ctX + .72, .95, ctZ + .75], [ctX + .72, .95, zB], [ctX + .72, yB + PR, zB]];
    for (let i = 0; i < 3; i++) cylAB(ds2[i], ds2[i + 1], .025, i === 1 ? mat.pipeH : mat.pipeV, 8);
  }

  // building: a few steel portal columns behind, kept light
  L('wall', [-14, 0, -7.7, 26, 0, -7.7]);

  // ---------------------------------------------------- gauges (dials drawn with lines)
  function gaugeAt(p, facing, r, key, { hose = false } = {}) {
    const P = v(p), n = v(facing).normalize();
    cylAB(P.clone().addScaledVector(n, -r * .45), P.clone().addScaledVector(n, r * .05), r, mat.steel, 28);
    put(new THREE.TorusGeometry(r * .97, r * .08, 6, 32), mat.steelD, M4(P.clone().addScaledVector(n, r * .05), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n)));
    cylAB(P.clone().addScaledVector(n, -r * .45), P.clone().addScaledVector(n, -r * .45).add(V(0, -r * 1.2, 0)), r * .18, mat.steelD, 8);
    const c = P.clone().addScaledVector(n, r * .07);
    const u = V().crossVectors(UP, n).normalize(), w = V().crossVectors(n, u).normalize();
    const at = (a, rr) => c.clone().addScaledVector(u, Math.cos(a) * rr).addScaledVector(w, Math.sin(a) * rr);
    // dial arc 270 deg with ticks
    const a0 = Math.PI * 1.25, a1 = -Math.PI * .25;
    const arc = [];
    for (let i = 0; i <= 30; i++) arc.push(at(a0 + (a1 - a0) * i / 30, r * .72));
    Lpoly('dial', arc);
    for (let i = 0; i <= 10; i++) {
      const a = a0 + (a1 - a0) * i / 10, l = i % 5 === 0 ? .58 : .64;
      L('dial', [...at(a, r * l).toArray(), ...at(a, r * .72).toArray()]);
    }
    // needle (animated), hub
    const nl = ink.lines([0, 0, 0, 1, 0, 0], { width: 1.6 });
    needles.push({ l: nl, c, u, w, r: r * .62, key });
    curParent.add(nl);
    put(new THREE.SphereGeometry(r * .08, 8, 6), mat.bolt, M4(c));
  }
  function setNeedle(nd, f) {
    const a = Math.PI * 1.25 + (-Math.PI * 1.5) * clamp(f);
    const tip = nd.c.clone().addScaledVector(nd.u, Math.cos(a) * nd.r).addScaledVector(nd.w, Math.sin(a) * nd.r);
    const tail = nd.c.clone().addScaledVector(nd.u, -Math.cos(a) * nd.r * .2).addScaledVector(nd.w, -Math.sin(a) * nd.r * .2);
    nd.l.geometry.setPositions([...tail.toArray(), ...tip.toArray()]);
  }

  // ===================================================================== DRUM AREA (elution, precipitation, filter press, drum)
  const DX = 10.6, DZ = 2.9;         // drum centre on the floor
  // elution tank (vertical, dished heads, legs)
  function vtank(x, z, r, y0, h, { cone = false, agit = false } = {}) {
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU + Math.PI / 4, p = radial(a).multiplyScalar(r);
      box([x + p.x, (y0 + .2) / 2, z + p.z], [.1, y0 + .2, .1], mat.paint, a);
      box([x + p.x, .015, z + p.z], [.22, .03, .22], mat.steel, a);
    }
    if (cone) {
      cylAB([x, y0 - r * .9, z], [x, y0, z], .08, mat.shell, 40, true, r);
      cylAB([x, y0 - r * .9 - .2, z], [x, y0 - r * .9, z], .06, mat.pipeV, 12);
      flange([x, y0 - r * .9 - .18, z], UP, .06);
    } else {
      put(new THREE.SphereGeometry(r, 48, 10, 0, TAU, Math.PI / 2, Math.PI / 2), mat.shell, M4([x, y0, z], null, [1, .5, 1]));
    }
    cylAB([x, y0, z], [x, y0 + h, z], r, mat.shell, 56, true);
    put(new THREE.SphereGeometry(r, 48, 10, 0, TAU, 0, Math.PI / 2), mat.shell, M4([x, y0 + h, z], null, [1, .35, 1]));
    for (let y = y0 + .02; y < y0 + h; y += h / 3) Lpoly('seam', circlePts([x, y, z], UP, r + .004, 56));
    Lpoly('seam', circlePts([x, y0 + h, z], UP, r + .004, 56));
    if (agit) {
      const top = y0 + h + r * .35;
      cylAB([x, top - .05, z], [x, top + .12, z], .14, mat.flange, 24);
      cylAB([x, top + .12, z], [x, top + .36, z], .12, mat.steelD, 24);
      cylAB([x, top + .36, z], [x, top + .72, z], .13, mat.steel, 24);
      for (let y = top + .4; y < top + .7; y += .05) Lpoly('seam', circlePts([x, y, z], UP, .132, 24));
    }
    // top nozzles
    nozzle([x + r * .5, y0 + h + r * .22, z], UP, .06, .2);
    nozzle([x - r * .45, y0 + h + r * .24, z + r * .2], UP, .1, .18, { blind: true });
  }
  vtank(7.9, -1.9, .8, 1.0, 2.0);
  vtank(13.0, -2.2, .9, 1.4, 1.8, { cone: true, agit: true });
  // eluate line elution tank -> precipitation; slurry -> press
  pipe([[7.9 + .8 * .5, 3.0 + .8 * .22 + .2, -1.9], [7.9 + .4, 4.0, -1.9], [13.0, 4.0, -1.9], [13.0, 3.2 + .3, -1.9]], .06, { startFlange: false, endFlange: false, joints: [[1, .5]] });
  pipe([[13.0, 1.4 - .81 - .2, -2.2], [13.0, .35, -2.2], [13.0, .35, -1.3], [13.9, .35, -1.3], [13.9, .35, -.3], [13.3, .35, -.3]], .06, { joints: [[1, .5]] });
  // slurry pump
  box([13.25, .1, -.9], [.7, .2, .4], mat.plinth);
  cylAB([13.0, .36, -.9], [13.45, .36, -.9], .11, mat.steelD, 20);
  put(new THREE.SphereGeometry(.17, 20, 14), mat.steel, M4([13.6, .36, -.9]));

  // ---------------------------------------------------- filter press
  const FX0 = 8.3, FX1 = 12.9, FZ = -.3, FY = 1.05, PS = .8; // plate size
  {
    // legs and end heads
    for (const [x, w] of [[FX0, .22], [FX1, .26]]) {
      box([x, FY, FZ], [w, PS + .3, PS + .3], mat.paint);
      for (const s of [-1, 1]) box([x, (FY - PS / 2 - .15) / 2, FZ + s * (PS / 2 + .1)], [w * .8, FY - PS / 2 - .15, .12], mat.paint);
      for (const s of [-1, 1]) box([x, .02, FZ + s * (PS / 2 + .1)], [w + .2, .04, .3], mat.steel);
    }
    // side bars
    for (const s of [-1, 1]) {
      cylAB([FX0, FY + PS / 2 + .03, FZ + s * (PS / 2 + .06)], [FX1, FY + PS / 2 + .03, FZ + s * (PS / 2 + .06)], .045, mat.pipeH, 14);
    }
    // hydraulic cylinder at the closing end, follower plate
    const xf = FX1 - .95;
    cylAB([FX1 - .13, FY, FZ], [FX1 - .62, FY, FZ], .13, mat.steelD, 24);
    flange([FX1 - .6, FY, FZ], [1, 0, 0], .12, { n: 8 });
    cylAB([FX1 - .62, FY, FZ], [xf + .08, FY, FZ], .06, mat.pipeH, 16);
    box([xf, FY, FZ], [.16, PS + .12, PS + .12], mat.paint);
    // power pack
    box([FX1 + .55, .35, FZ + .25], [.5, .7, .5], mat.steelD);
    cylAB([FX1 + .55, .7, FZ + .25], [FX1 + .55, .95, FZ + .25], .1, mat.steel, 16);
    // plates: recessed chamber plates with handles, stack between heads
    const n = 26, x0 = FX0 + .15, pitch = (xf - .1 - x0) / n;
    for (let i = 0; i < n; i++) {
      const x = x0 + pitch * (i + .5);
      box([x, FY, FZ], [pitch * .82, PS, PS], mat.plate);
      box([x, FY, FZ], [pitch * .82 + .012, PS - .1, PS - .1], mat.steelD);
      for (const s of [-1, 1]) box([x, FY + PS / 2 + .02, FZ + s * (PS / 2 + .06)], [pitch * .4, .07, .07], mat.bolt);
      // corner ports
      L('plate', [x - pitch * .42, FY + PS / 2 - .07, FZ + PS / 2 + .002, x + pitch * .42, FY + PS / 2 - .07, FZ + PS / 2 + .002]);
    }
    // feed port / filtrate manifold
    cylAB([FX0 - .1, FY + .1, FZ], [FX0 - .45, FY + .1, FZ], .06, mat.pipeH, 14);
    flange([FX0 - .43, FY + .1, FZ], [1, 0, 0], .06);
    for (let i = 0; i < n; i += 3) {
      const x = x0 + pitch * (i + .5);
      cylAB([x, FY - PS / 2, FZ + PS / 2 - .06], [x, FY - PS / 2 - .18, FZ + PS / 2 + .04], .012, mat.steel, 6);
    }
    cylAB([x0, FY - PS / 2 - .26, FZ + PS / 2 + .08], [xf, FY - PS / 2 - .26, FZ + PS / 2 + .08], .07, mat.glass, 16, true);
    // cake hopper under the press
    put(new THREE.CylinderGeometry(.55, .18, .35, 4, 1, true, Math.PI / 4), mat.steelD, M4([(x0 + xf) / 2, .4, FZ], null, [3.2, 1, 1.2]));
    L('wall', [x0, .58, FZ - .6, xf, .58, FZ - .6]);
  }

  // ---------------------------------------------------- platform scale + readout
  const SC = .12;           // scale platform top
  {
    box([DX, SC / 2, DZ], [.95, SC, .95], mat.steel);
    box([DX, SC + .004, DZ], [.9, .008, .9], mat.plate);
    for (let i = -4; i <= 4; i++) L('tread', [DX - .43, SC + .009, DZ + i * .1, DX + .43, SC + .009, DZ + i * .1]);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cylAB([DX + sx * .42, 0, DZ + sz * .42], [DX + sx * .42, .025, DZ + sz * .42], .04, mat.rubber, 10);
    // load cell cable + column + indicator box
    const cx = DX + .62, cz = DZ - .3;
    box([cx, .015, cz], [.3, .03, .3], mat.steel);
    cylAB([cx, .03, cz], [cx, 1.12, cz], .03, mat.pipeV, 12);
    box([cx, 1.25, cz], [.3, .22, .1], mat.paint, -.35);
    const nrm = V(Math.sin(-.35 + 0), 0, Math.cos(-.35)).normalize();
    const face = V(cx, 1.25, cz).addScaledVector(nrm, .052);
    // display window and keys drawn as lines
    const u = V().crossVectors(UP, nrm).normalize();
    const rect = (c, w, h) => [c.clone().addScaledVector(u, -w).add(V(0, -h, 0)), c.clone().addScaledVector(u, w).add(V(0, -h, 0)), c.clone().addScaledVector(u, w).add(V(0, h, 0)), c.clone().addScaledVector(u, -w).add(V(0, h, 0))];
    put(new THREE.BoxGeometry(.2, .07, .01), mat.rubber, M4(face.clone().add(V(0, .03, 0)), qY(-.35)));
    for (let i = 0; i < 4; i++) Lpoly('dial', rect(face.clone().addScaledVector(u, -.09 + i * .06).add(V(0, -.055, 0)), .018, .012), true);
    const tCable = new THREE.CatmullRomCurve3([V(cx, .5, cz), V(cx - .05, .1, cz + .1), V(DX + .4, .05, DZ - .1)]);
    put(new THREE.TubeGeometry(tCable, 16, .008, 6), mat.rubber);
  }

  // ---------------------------------------------------- 208 L drum (cutaway) on the scale
  const DR = .286, DH = .851, DY = SC + .002;
  const camDR = V(DX + .8, .85, DZ + 3.1);
  const thD = Math.atan2(camDR.x - DX, camDR.z - DZ), WD = THREE.MathUtils.degToRad(84);
  const thW = thD - .42;               // wedge turned left so the right flank (hoops, lid ring lug) stays whole
  const dS = thW + WD / 2, dL = TAU - WD;
  {
    const c = (y, h) => M4([DX, DY + y + h / 2, DZ]);
    put(new THREE.CylinderGeometry(DR, DR, DH, 64, 1, true, dS, dL), ink.mat({ pattern: 'engrave', tone: 0, shade: .5, angle: 90 }), c(0, DH));
    put(new THREE.CylinderGeometry(DR - .006, DR - .006, DH, 64, 1, true, dS, dL), ink.mat({ pattern: 'hatch', tone: .12, shade: .3, angle: 45, side: THREE.BackSide }), c(0, DH));
    put(new THREE.CylinderGeometry(DR - .004, DR - .004, .004, 64, 1, false, dS, dL), mat.steel, c(.006, .004)); // bottom
    // rolling hoops (swaged ribs) and chimes, cut with the wedge
    for (const [y, rr] of [[DH / 3, .009], [DH * 2 / 3, .009], [.004, .011], [DH - .004, .011]]) {
      put(new THREE.TorusGeometry(DR, rr, 8, 64, dL), mat.steel, M4([DX, DY + y, DZ], new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2).premultiply(qY(dS - Math.PI / 2))));
    }
    // section faces of the drum wall + cut hoops
    for (const th of [dS, dS + dL]) {
      put(new THREE.BoxGeometry(.008, DH, .002), mat.cut, M4(radial(th).multiplyScalar(DR - .003).add(V(DX, DY + DH / 2, DZ)), qY(th - Math.PI / 2)));
    }
    // lid (sector), lid ring with bolt lug, bung
    const ly = DY + DH + .006;
    put(new THREE.CylinderGeometry(DR + .006, DR + .006, .012, 64, 1, false, dS, dL), ink.mat({ pattern: 'engrave', tone: .05, shade: .6, angle: 0 }), M4([DX, ly, DZ]));
    put(new THREE.TorusGeometry(DR + .012, .014, 8, 64, dL), mat.steelD, M4([DX, ly, DZ], new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2).premultiply(qY(dS - Math.PI / 2))));
    for (const th of [dS, dS + dL]) put(new THREE.BoxGeometry(DR + .006, .012, .002), mat.cut, M4(radial(th).multiplyScalar((DR + .006) / 2).add(V(DX, ly, DZ)), qY(th - Math.PI / 2)));
    const lug = radial(dS + dL * .72).multiplyScalar(DR + .03).add(V(DX, ly, DZ));
    box(lug, [.06, .035, .03], mat.steel, dS + dL * .72 - Math.PI / 2);
    cylAB(lug.clone().add(radial(dS + dL * .72 + Math.PI / 2).multiplyScalar(-.05)), lug.clone().add(radial(dS + dL * .72 + Math.PI / 2).multiplyScalar(.05)), .006, mat.bolt, 6);
    for (const k of [.4, .62]) { const b = radial(dS + dL * k).multiplyScalar(DR * .55).add(V(DX, ly + .006, DZ)); cylAB(b, b.clone().add(V(0, .012, 0)), .028, mat.steelD, 16); }
    // lid stiffening rings
    for (const rr of [DR * .8, DR * .45]) Lpoly('seam', circlePts([DX, ly + .0065, DZ], UP, rr, 40, -dS - dL + Math.PI / 2 + 0, -dS + Math.PI / 2).map(p => p));
  }
  // powder fill: sector body, wedge faces (stippled accent) and conical heap, scaled by update()
  const powder = new THREE.Group();
  const PRr = DR - .008, cone = .07;
  {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(PRr, PRr, 1, 64, 1, true, dS, dL), mat.powder);
    body.position.y = .5; body.userData.k = 'body';
    const faces = new THREE.Group(); faces.userData.k = 'faces';
    for (const th of [dS, dS + dL]) {
      const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(PRr, 0), new THREE.Vector2(PRr, 1), new THREE.Vector2(0, 1)]);
      const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat.powderCut);
      m.quaternion.copy(qY(th - Math.PI / 2)); faces.add(m);
    }
    const heap = new THREE.Group(); heap.userData.k = 'heap';
    const cm = new THREE.Mesh(new THREE.ConeGeometry(PRr, cone, 64, 1, true, dS, dL), mat.powder);
    cm.position.y = cone / 2; heap.add(cm);
    for (const th of [dS, dS + dL]) {
      const sh = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(PRr, 0), new THREE.Vector2(0, cone)]);
      const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat.powderCut);
      m.quaternion.copy(qY(th - Math.PI / 2)); heap.add(m);
    }
    powder.add(body, faces, heap);
    powder.position.set(DX, DY + .012, DZ);
    g.add(powder);
  }
  // filling spout over the drum: chute from the dryer above (out of shot), slide gate, spout through the lid
  const spX = DX + radial(thW + Math.PI).x * .06, spZ = DZ + radial(thW + Math.PI).z * .06;
  {
    cylAB([spX, 1.72, spZ], [spX, 4.0, spZ], .075, mat.pipeV, 28);
    flange([spX, 2.3, spZ], UP, .075, { n: 8, t: .015 });
    cylAB([spX, 1.5, spZ], [spX, 1.72, spZ], .045, mat.shell, 28, false, .075);
    box([spX, 1.46, spZ], [.16, .06, .16], mat.steelD);
    cylAB([spX + .08, 1.46, spZ], [spX + .3, 1.46, spZ], .012, mat.steel, 6);
    cylAB([spX + .3, 1.42, spZ], [spX + .3, 1.5, spZ], .035, mat.steelD, 12);
    cylAB([spX, 1.43, spZ], [spX, DY + DH + .08, spZ], .045, mat.pipeV, 16);
    // flexible dust sleeve with clamp bands, seated on the lid opening
    cylAB([spX, DY + DH + .012, spZ], [spX, DY + DH + .16, spZ], .075, mat.dark, 20);
    for (let y = DY + DH + .03; y < DY + DH + .16; y += .03) Lpoly('seam', circlePts([spX, y, spZ], UP, .077, 20));
    // vent line from the sleeve
    cylAB([spX, DY + DH + .12, spZ], [spX - .25, DY + DH + .12, spZ - .25], .02, mat.pipeH, 8);
    cylAB([spX - .25, DY + DH + .12, spZ - .25], [spX - .25, 2.6, spZ - .25], .02, mat.pipeV, 8);
  }
  // falling powder stream (accent dashes)
  const streams = [-1, 0, 1].map(k => {
    const l = ink.lines([0, 0, 0, 0, 1, 0], { width: k ? 1.4 : 2.4, role: 'acc', dashed: true, dash: k ? .012 : .04, gap: k ? .05 : .025 });
    l.userData.k = k; g.add(l); return l;
  });

  // ===================================================================== LAB BENCH (status)
  const LAB = V(-30, 0, 0);
  const lab = new THREE.Group(); lab.position.copy(LAB);
  flush(g);                       // plant meshes done; lab meshes go into the lab group
  lineSets = labLines; curParent = lab;
  const BY = .9; // bench top
  // bench
  box([0, BY - .02, 0], [1.9, .04, .78], mat.wood);
  for (let x = -.92; x <= .93; x += .1) L('lab', [x, BY + .0005, -.39, x, BY + .0005, .39]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box([sx * .88, (BY - .04) / 2, sz * .34], [.04, BY - .04, .04], mat.steelD);
  for (const sz of [-1, 1]) box([0, .15, sz * .34], [1.76, .04, .03], mat.steelD);
  box([0, .17, 0], [1.76, .02, .66], mat.wood);
  // back panel (pegboard)
  box([0, BY + .5, -.39], [1.9, 1.0, .02], mat.floor);
  for (let x = -.85; x <= .86; x += .1) for (let y = BY + .1; y < BY + .96; y += .1) Lpoly('peg', circlePts([x, y, -.379], V(0, 0, 1), .004, 6));

  // press frame (centre)
  const PX = -.05, PZ = .02;
  box([PX, BY + .02, PZ], [.38, .04, .27], mat.steelD);
  const colX = .145, colZ = .085, CT = BY + .5; // crosshead bottom
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = PX + sx * colX, z = PZ + sz * colZ;
    cylAB([x, BY + .04, z], [x, CT + .1, z], .016, mat.pipeV, 16);
    for (let y = CT + .065; y < CT + .1; y += .006) Lpoly('thread', circlePts([x, y, z], UP, .0165, 12));
    for (const y of [CT - .025, CT + .05]) cylAB([x, y, z], [x, y + .025, z], .028, mat.steel, 6);
    cylAB([x, BY + .04, z], [x, BY + .06, z], .028, mat.steel, 6);
  }
  box([PX, CT + .025, PZ], [.38, .05, .27], mat.steelD);
  // ram cylinder + piston + lower platen
  cylAB([PX, BY + .04, PZ], [PX, BY + .13, PZ], .065, mat.steel, 32);
  Lpoly('seam', circlePts([PX, BY + .125, PZ], UP, .066, 32));
  cylAB([PX, BY + .13, PZ], [PX, BY + .15, PZ], .045, mat.pipeV, 28);
  cylAB([PX, BY + .15, PZ], [PX, BY + .175, PZ], .07, mat.steelD, 32);
  // spherical seat + lower loading piston
  const y0c = BY + .2; // core bottom
  cylAB([PX, BY + .175, PZ], [PX, y0c, PZ], .0318, mat.pipeV, 28);
  // Hoek cell (cutaway) around a 63.5 mm core
  const CR = .03175, CL = .127, cy0 = y0c, cy1 = y0c + CL;
  const camLB = V(PX + .5, BY + .5, PZ + 1.3);
  const thLb = Math.atan2(camLB.x - PX, camLB.z - PZ), WL = THREE.MathUtils.degToRad(110);
  const lS = thLb + WL / 2, lL = TAU - WL;
  const cellM = M4([PX, (cy0 + cy1) / 2, PZ]);
  const ce0 = cy0 + .012, ce1 = cy1 - .012, ceh = ce1 - ce0;
  put(new THREE.CylinderGeometry(.075, .075, ceh, 64, 1, true, lS, lL), mat.shell, M4([PX, (ce0 + ce1) / 2, PZ]));
  put(new THREE.CylinderGeometry(.04, .04, ceh, 64, 1, true, lS, lL), mat.shellIn, M4([PX, (ce0 + ce1) / 2, PZ]));
  for (const th of [lS, lS + lL]) put(new THREE.BoxGeometry(.035, ceh, .001), ink.mat({ pattern: 'hatch', tone: .5, shade: 0, angle: 45, scale: .6, side: THREE.DoubleSide }), M4(radial(th).multiplyScalar(.0575).add(V(PX, (ce0 + ce1) / 2, PZ)), qY(th - Math.PI / 2)));
  for (const y of [ce0, ce1]) put(new THREE.RingGeometry(.04, .075, 24, 1, thLb - WL / 2 - Math.PI / 2, WL), ink.mat({ pattern: 'hatch', tone: .5, shade: 0, angle: 45, scale: .6, side: THREE.DoubleSide }), M4([PX, y, PZ], new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2)));
  // membrane (thin black sector)
  put(new THREE.CylinderGeometry(.0345, .0345, ceh, 48, 1, true, lS, lL), mat.rubber, M4([PX, (ce0 + ce1) / 2, PZ]));
  // threaded end caps
  for (const [y, s] of [[ce0, -1], [ce1, 1]]) {
    put(new THREE.CylinderGeometry(.068, .068, .02, 48), mat.steelD, M4([PX, y + s * .01, PZ]));
    for (let k = 0; k < 4; k++) Lpoly('thread', circlePts([PX, y + s * (.003 + k * .0045), PZ], UP, .0685, 40));
  }
  // cell oil ports + quick couplings
  const port = radial(thLb - WL / 2 - .6).multiplyScalar(.075).add(V(PX, (ce0 + ce1) / 2 + .02, PZ));
  const portDir = radial(thLb - WL / 2 - .6);
  cylAB(port, port.clone().addScaledVector(portDir, .03), .008, mat.steel, 6);
  cylAB(port.clone().addScaledVector(portDir, .03), port.clone().addScaledVector(portDir, .055), .011, mat.steelD, 6);
  // the core with its vein
  cylAB([PX, cy0, PZ], [PX, cy1, PZ], CR, mat.rock, 48);
  {
    const tilt = .9, w = .008, yc = (cy0 + cy1) / 2, n = 72, pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const a = i / n * TAU, x = Math.sin(a) * (CR + .0004), z = Math.cos(a) * (CR + .0004);
      const y = yc + Math.tan(tilt) * CR * Math.sin(a) * .62;
      pos.push(PX + x, y - w / 2, PZ + z, PX + x, y + w / 2, PZ + z);
      if (i < n) idx.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    put(geo, mat.vein);
    // vein ends on the core faces (lines across the end discs)
    for (const yy of [cy0 - .0004, cy1 + .0004]) {
      const yv = yy;
      L('veinE', [PX - CR * .3, yv, PZ - CR * .95, PX - CR * .3, yv, PZ + CR * .95]);
    }
  }
  // upper loading piston, spherical seat, load cell
  cylAB([PX, cy1, PZ], [PX, cy1 + .045, PZ], .0318, mat.pipeV, 28);
  put(new THREE.SphereGeometry(.04, 24, 10, 0, TAU, 0, Math.PI / 2), mat.steel, M4([PX, cy1 + .045, PZ], null, [1, .5, 1]));
  cylAB([PX, cy1 + .062, PZ], [PX, cy1 + .09, PZ], .05, mat.steelD, 32);
  cylAB([PX, cy1 + .09, PZ], [PX, cy1 + .135, PZ], .042, mat.steel, 32);
  cylAB([PX, cy1 + .135, PZ], [PX, CT, PZ], .02, mat.pipeV, 16);
  for (let y = cy1 + .14; y < CT - .005; y += .005) Lpoly('thread', circlePts([PX, y, PZ], UP, .0205, 12));
  // pore-fluid ports through the pistons
  const pIn = V(PX, BY + .188, PZ).add(radial(thLb + .5).multiplyScalar(.032));
  const pOut = V(PX, cy1 + .025, PZ).add(radial(thLb + .5).multiplyScalar(.032));
  for (const p of [pIn, pOut]) cylAB(p, p.clone().add(radial(thLb + .5).multiplyScalar(.02)), .005, mat.steel, 6);

  // hand pump (left) with lever, reservoir, gauge
  const HPx = -.46, HPz = .16;
  box([HPx, BY + .015, HPz], [.32, .03, .12], mat.steelD);
  cylAB([HPx - .08, BY + .03, HPz], [HPx - .08, BY + .1, HPz], .035, mat.steel, 20);
  cylAB([HPx + .04, BY + .03, HPz], [HPx + .04, BY + .085, HPz], .04, mat.pipeV, 20);
  put(new THREE.BoxGeometry(.24, .05, .08), mat.paint, M4([HPx + .05, BY + .055, HPz - .0]));
  cylAB([HPx + .14, BY + .085, HPz], [HPx + .14, BY + .13, HPz], .01, mat.steel, 8);
  const lever = new THREE.Group();
  {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, .42, 10), mat.steel);
    h.position.set(-.21, 0, 0); h.rotation.z = Math.PI / 2;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .1, 12), mat.rubber);
    grip.position.set(-.4, 0, 0); grip.rotation.z = Math.PI / 2;
    lever.add(h, grip);
    lever.position.set(HPx + .14, BY + .13, HPz);
    lab.add(lever);
  }
  gaugeAt([HPx - .08, BY + .2, HPz + .02], [0, 0, 1], .045, 'load');
  cylAB([HPx - .08, BY + .1, HPz + .02], [HPx - .08, BY + .15, HPz + .02], .006, mat.steel, 6);
  // second pump + gauge for confining pressure (right of the press, behind)
  const CPx = .24, CPz = -.36;
  box([CPx, BY + .015, CPz], [.2, .03, .1], mat.steelD);
  cylAB([CPx - .04, BY + .03, CPz], [CPx - .04, BY + .085, CPz], .03, mat.pipeV, 20);
  cylAB([CPx + .05, BY + .03, CPz], [CPx + .05, BY + .11, CPz], .02, mat.steel, 12);
  gaugeAt([CPx - .04, BY + .34, CPz + .03], [.1, 0, 1], .045, 'conf');
  cylAB([CPx - .04, BY + .085, CPz + .03], [CPx - .04, BY + .3, CPz + .03], .006, mat.steel, 6);

  // syringe pump (right)
  const SPx = .5, SPz = -.16;
  box([SPx, BY + .06, SPz], [.36, .12, .16], mat.paint);
  box([SPx + .13, BY + .125, SPz + .02], [.08, .01, .1], mat.steelD);
  for (let i = 0; i < 3; i++) Lpoly('dial', [[SPx + .1 + i * .025, BY + .07, SPz + .081], [SPx + .115 + i * .025, BY + .07, SPz + .081]]);
  box([SPx - .06, BY + .075, SPz + .081], [.07, .03, .002], mat.rubber);
  // syringe barrel and lead screw on top
  const sy = BY + .17;
  cylAB([SPx - .16, sy, SPz], [SPx + .1, sy, SPz], .028, mat.glass, 28);
  for (const x of [SPx - .16, SPx + .1]) cylAB([x - .006, sy, SPz], [x + .006, sy, SPz], .036, mat.steelD, 20);
  for (let i = 1; i < 12; i++) L('lab', [SPx - .16 + i * .02, sy + .028, SPz + .004, SPx - .16 + i * .02, sy + (i % 5 ? .02 : .014), SPz + .015]);
  box([SPx - .16, sy - .02, SPz], [.03, .06, .06], mat.steelD);
  box([SPx + .145, sy - .02, SPz], [.03, .06, .06], mat.steelD);
  cylAB([SPx - .175, sy - .03, SPz - .022], [SPx + .17, sy - .03, SPz - .022], .006, mat.steel, 6);
  for (let x = SPx - .17; x < SPx + .17; x += .006) L('thread', [x, sy - .03 - .006, SPz - .022 + .0062, x + .003, sy - .03 + .006, SPz - .022 + .0062]);
  const pusher = new THREE.Group();
  {
    const b = new THREE.Mesh(new THREE.BoxGeometry(.03, .07, .07), mat.steelD); pusher.add(b);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .1, 8), mat.steel); rod.rotation.z = Math.PI / 2; rod.position.set(-.05, .02, .022); pusher.add(rod);
    const plg = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .01, 20), mat.rubber); plg.rotation.z = Math.PI / 2; plg.position.set(-.1, .02, .022); pusher.add(plg);
    pusher.position.set(SPx + .2, sy - .02, SPz - .022);
    lab.add(pusher);
  }
  // collection vials in a rack (far right)
  const VRx = .36, VRz = .2;
  box([VRx, BY + .03, VRz], [.26, .012, .07], mat.steelD);
  box([VRx, BY + .005, VRz], [.26, .01, .07], mat.steelD);
  for (const s of [-1, 1]) box([VRx + s * .125, BY + .02, VRz], [.01, .04, .07], mat.steelD);
  const vials = [];
  for (let i = 0; i < 6; i++) {
    const x = VRx - .1 + i * .04;
    cylAB([x, BY + .01, VRz], [x, BY + .085, VRz], .013, mat.glass, 20, true);
    cylAB([x, BY + .085, VRz], [x, BY + .095, VRz], .0145, mat.rubber, 20);
    vials.push(x);
  }
  // tubing (1/8" lines) : syringe -> inlet port ; outlet port -> vial ; pumps -> ram and cell
  const tube = (pts, r = .0022, m = mat.rubber) => put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(v)), 48, r, 6), m);
  const pinE = pIn.clone().add(radial(thLb + .5).multiplyScalar(.02));
  const poutE = pOut.clone().add(radial(thLb + .5).multiplyScalar(.02));
  tube([[SPx - .166, sy, SPz], [SPx - .22, sy - .01, SPz + .01], [.26, BY + .05, -.02], [.2, BY + .02, -.02], [.12, BY + .03, .02], pinE.clone().add(V(.05, -.015, .04)), pinE], .0022, mat.steel);
  tube([poutE, poutE.clone().add(V(.05, .04, .03)), [.2, cy1 + .03, .12], [VRx - .1, BY + .16, VRz], [VRx - .1, BY + .1, VRz]], .0022, mat.steel);
  const portE = port.clone().addScaledVector(portDir, .055);
  tube([portE, portE.clone().addScaledVector(portDir, .08).add(V(0, -.03, 0)), [CPx - .2, BY + .05, CPz + .06], [CPx - .04, BY + .06, CPz + .03]], .0032);
  tube([[HPx + .16, BY + .03, HPz], [HPx + .28, BY + .012, HPz + .08], [PX - .16, BY + .012, PZ + .14], [PX - .05, BY + .06, PZ + .06], [PX - .06, BY + .09, PZ + .04]], .0032);
  // in-line gauge on the pore-fluid line
  gaugeAt([.2, BY + .1, -.02], [-.2, 0, 1], .03, 'pore');
  box([.2, BY + .02, -.02], [.03, .03, .03], mat.steelD);
  // drip line glyph into the active vial
  const drip = ink.lines([0, 0, 0, 0, 0, 0], { width: 2, role: 'ink' });
  lab.add(drip);

  // move lab lines (those keyed 'lab'… were already authored in world x); build all lines now
  flush(lab);
  g.add(lab);

  // ===================================================================== line sets
  const style = {
    floor: { width: .8, opacity: .35 }, wall: { width: 1 }, seam: { width: 1 }, cage: { width: 1.3 }, rail: { width: 1.2 },
    bottle: { width: 1.2 }, dial: { width: 1 }, plate: { width: .8 }, tread: { width: .7, opacity: .7 },
    lab: { width: .8, opacity: .6 }, peg: { width: .6, opacity: .35 }, thread: { width: .7 }, veinE: { width: 2.2, role: 'acc' },
  };
  for (const [set, parent] of [[plantLines, g], [labLines, lab]]) {
    for (const [k, pts] of Object.entries(set)) if (!k.startsWith('chev')) parent.add(ink.lines(pts, style[k] || {}));
  }
  lineSets = plantLines;

  // flow lines on the plant pipes
  const fPreg = flowLine(pregSegs, PR, toCamIX, 'acc', { width: 3.4, dash: .45, gap: .3, speed: .7 });
  const fBar = flowLine(barSegs, PR, toCamIX, 'ink', { width: 3.2, dash: .3, gap: .3, speed: .7 });
  // chevrons along flows
  const chev = [];
  chevron('chevA', [-4.6, yIn, 0].map((x, i) => x + toCamIX.toArray()[i] * PR * 1.1), [1, 0, 0], .14, [0, 1, 0]);
  chevron('chevI', [xRis + toCamIX.x * PR * 1.1, yRet + toCamIX.y * PR * 1.1, -3.5 + toCamIX.z * PR], [0, 0, -1], .14, [1, 0, 0]);
  chevron('chevI', [4.6 + toCamIX.x * PR * 1.1, yB + toCamIX.y * PR * 1.1, zB + toCamIX.z * PR * 1.1], [1, 0, 0], .14, [0, 1, 0]);
  g.add(ink.lines(lineSets.chevA, { width: 2.6, role: 'acc' }));
  g.add(ink.lines(lineSets.chevI, { width: 1.8 }));

  // ===================================================================== shots & anchors
  const shots = {
    'ion-exchange': { pos: camIX.toArray(), tgt: [1.25, 3.25, -.3], fov: 39, near: .1, far: 120 },
    'drum': { pos: camDR.toArray(), tgt: [DX - .15, 1.0, DZ - 1.5], fov: 40, near: .05, far: 120 },
    'status': { pos: camLB.clone().add(LAB).toArray(), tgt: [LAB.x + PX + .08, BY + .2, PZ - .05], fov: 34, near: .02, far: 60 },
  };
  const anchors = {
    'ion-exchange': [
      { t: 'ion-exchange column', p: radial(thN - .2).multiplyScalar(R).add(V(0, 5.3, 0)).toArray() },
      { t: 'resin beads loading', p: radial(thS + thL - .02).multiplyScalar(R * .6).add(V(0, 3.7, 0)).toArray() },
      { t: 'oxygen top-up', p: [skX - .21, 1.45, skZ - .38 + .11] },
      { t: 'carbonate make-up', p: [ctX + .4, 1.35, ctZ + .4] },
      { t: 'back to injector', p: [xRis, yRet + .1, -2.2] },
    ],
    'drum': [
      { t: 'elution', p: [7.9 + .55, 2.4, -1.9 + .55] },
      { t: 'precipitation', p: [13.0 - .62, 2.5, -2.2 + .6] },
      { t: 'U3O8: 84.8% uranium by mass', p: [DX + radial(thD).x * .1, DY + .25, DZ + radial(thD).z * .1] },
      { t: 'steel drum, on a scale (kg)', p: [DX + radial(thD + .9).x * DR, DY + .62, DZ + radial(thD + .9).z * DR] },
      { t: 'kg', p: [DX + .62 + .12, 1.31, DZ - .3 + .1] },
    ],
    'status': [
      { t: 'vein core in a press', p: [LAB.x + PX + .03, cy0 + .07, PZ + .03] },
      { t: 'transmissivity under 20-40 MPa', p: [LAB.x + .2 + .02, BY + .1, .01] },
    ],
  };

  // ===================================================================== animation
  const col = new THREE.Color();
  const frontPos = frontLine.position;
  function update(stop, t, time) {
    for (const f of flows) f.material.dashOffset = -time * f.userData.speed;
    if (stop === 'ion-exchange' || stop === 'drum') {
      // loading front moves down the bed with t (a little ahead at the start)
      const k = ease(clamp(t * 1.05));
      const front = BED1 - (BED1 - BED0) * (.08 + .82 * k);
      for (let i = 0; i < beadPos.length; i++) {
        const d = beadPos[i].y - front + Math.sin(i * 12.9898) * .05; // ragged front
        setBead(i, d > .14 ? 2 : d > -.06 ? 1 : 0);
      }
      for (const im of beadSets) im.instanceMatrix.needsUpdate = true;
      frontPos.y = front;
    }
    if (stop === 'drum' || stop === 'ion-exchange') {
      const fill = .08 + .74 * ease(clamp(t));
      const h = DH * fill - cone;
      for (const c of powder.children) {
        if (c.userData.k === 'body') { c.scale.y = h; c.position.y = h / 2; }
        if (c.userData.k === 'faces') c.scale.y = h;
        if (c.userData.k === 'heap') c.position.y = h;
      }
      const side = V(-Math.cos(thD), 0, Math.sin(thD)).multiplyScalar(.02);
      for (const l of streams) {
        const k = l.userData.k, x = spX + side.x * k, z = spZ + side.z * k;
        l.geometry.setPositions([x, DY + DH + .05, z, x + side.x * k * .6, DY + .012 + h + cone * .6, z + side.z * k * .6]);
        l.computeLineDistances();
        l.material.dashOffset = -time * (.9 + .25 * k * k);
      }
    }
    if (stop === 'status') {
      const k = ease(clamp(t));
      for (const nd of needles) {
        const f = nd.key === 'load' ? .15 + .5 * k : nd.key === 'conf' ? .2 + .45 * k : nd.key === 'pore' ? .1 + .25 * k : .55;
        setNeedle(nd, f);
      }
      lever.rotation.y = -.75; lever.rotation.z = -.15 - .35 * (.5 + .5 * Math.sin(time * 2.2)) * (t < .95 ? 1 : 0);
      pusher.position.x = SPx + .2 - .14 * k;
      // drip into the active vial
      const ph = (time * .8) % 1;
      const vx = vials[0];
      drip.geometry.setPositions([vx, BY + .095 - ph * .03, VRz, vx, BY + .09 - ph * .03 - .01, VRz]);
    } else {
      for (const nd of needles) setNeedle(nd, nd.key === 'g1' ? .62 : .35);
    }
  }
  // initialise
  for (const nd of needles) setNeedle(nd, .4);
  update('ion-exchange', 0, 0);

  return { group: g, near: .05, far: 120, shots, anchors, update };
}
