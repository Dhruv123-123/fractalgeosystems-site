// Set "downhole": a horizontal open-hole lateral (216 mm bore) crossing one steep
// uranium vein in hard gneiss, drawn as a sectioned block. The block is cut on the
// vertical plane z = 0 through the well axis; all hardware in the hole is drawn whole.
// Units: metres. Well axis = +x (downhole), y up, z toward the viewer.
import { Ink } from '../engine.js';

export default function build(ink, THREE) {
  const g = new THREE.Group();
  const PI = Math.PI;

  // ---------------------------------------------------------------- geometry constants
  const DIP = 70 * PI / 180, SD = Math.sin(DIP), CD = Math.cos(DIP);
  const RB = 0.108;              // open hole radius (216 mm)
  const L = 2.2, H = 1.1, DEP = 1.4; // block half-length, half-height, depth behind the cut
  const VW = 0.225;              // vein half width (0.45 m true width)
  const HW = 0.345;              // outer edge of altered halo
  const sOf = (x, y) => x * SD + y * CD;       // signed normal distance from vein mid-plane
  const xAt = (s, y) => (s - y * CD) / SD;     // x of the plane s at height y
  // vein-plane coordinates: s across, u up-dip (in the x-y section), z along strike
  const vp = (s, u, z = 0) => [s * SD - u * CD, s * CD + u * SD, z];

  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const R = (a, b) => a + (b - a) * rnd();
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const ease = sstep;

  // ---------------------------------------------------------------- mesh builder
  class MB {
    constructor() { this.p = []; this.n = []; }
    tri(a, b, c, na, nb, nc) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      const rx = na[0] + nb[0] + nc[0], ry = na[1] + nb[1] + nc[1], rz = na[2] + nb[2] + nc[2];
      if (cx * rx + cy * ry + cz * rz < 0) { [b, c] = [c, b]; [nb, nc] = [nc, nb]; }
      this.p.push(...a, ...b, ...c); this.n.push(...na, ...nb, ...nc);
    }
    quad(a, b, c, d, na, nb, nc, nd) { this.tri(a, b, c, na, nb, nc); this.tri(a, c, d, na, nc, nd); }
    geo(old) {
      if (old) {
        old.attributes.position.array.set(this.p); old.attributes.position.needsUpdate = true;
        old.attributes.normal.array.set(this.n); old.attributes.normal.needsUpdate = true;
        return old;
      }
      const ge = new THREE.BufferGeometry();
      ge.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
      ge.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      return ge;
    }
  }

  // Prism: a polygon profile in the (y,z) plane swept along x between two boundary
  // functions xa(y) .. xb(y) (planes that only depend on y, e.g. the dipping vein walls).
  function prism(profile, smooth, xa, xb, old) {
    let P = profile, S = smooth;
    let area = 0;
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; area += a[0] * b[1] - b[0] * a[1]; }
    if (area < 0) { P = [...P].reverse(); S = [...S].reverse(); }
    const n = P.length, en = [], vn = [];
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n]; const dy = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dy, dz) || 1;
      en.push([dz / l, -dy / l]);
    }
    for (let i = 0; i < n; i++) {
      const e0 = en[(i - 1 + n) % n], e1 = en[i]; const y = e0[0] + e1[0], z = e0[1] + e1[1]; const l = Math.hypot(y, z) || 1;
      vn.push([y / l, z / l]);
    }
    const m = new MB();
    // flat walls first, then the curved (trough) walls, so the trough can take its own material
    for (const curved of [false, true]) {
      if (curved) m.split = m.p.length / 3;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, a = P[i], b = P[j];
        if ((S[i] || S[j]) !== curved) continue;
        const na = S[i] ? vn[i] : en[i], nb = S[j] ? vn[j] : en[i];
        const NA = [0, na[0], na[1]], NB = [0, nb[0], nb[1]];
        m.quad([xa(a[0]), a[0], a[1]], [xb(a[0]), a[0], a[1]], [xb(b[0]), b[0], b[1]], [xa(b[0]), b[0], b[1]], NA, NA, NB, NB);
      }
    }
    const curvedEnd = m.p.length / 3;
    const tris = THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), []);
    const capN = (f, sgn) => { // plane x = f(y): normal ∝ (1, -df/dy, 0)
      const d = (f(0.5) - f(-0.5)); const nx = 1, ny = -d; const l = Math.hypot(nx, ny); return [sgn * nx / l, sgn * ny / l, 0];
    };
    const na = capN(xa, -1), nb = capN(xb, 1);
    for (const t of tris) {
      const A = t.map(k => [xa(P[k][0]), P[k][0], P[k][1]]);
      const B = t.map(k => [xb(P[k][0]), P[k][0], P[k][1]]);
      m.tri(A[0], A[1], A[2], na, na, na);
      m.tri(B[0], B[1], B[2], nb, nb, nb);
    }
    const ge = m.geo(old);
    if (!old) { ge.addGroup(0, m.split, 0); ge.addGroup(m.split, curvedEnd - m.split, 1); ge.addGroup(curvedEnd, m.p.length / 3 - curvedEnd, 0); }
    return ge;
  }

  // Lathe about the x axis from a polyline [[x, r], ...] traversed in +x for outer
  // surfaces. Every profile vertex is a crease (separate rings per segment).
  function latheX(prof, segs = 48, a0 = 0, a1 = 2 * PI, old) {
    const m = new MB();
    for (let k = 0; k < prof.length - 1; k++) {
      const [x0, r0] = prof[k], [x1, r1] = prof[k + 1];
      const dx = x1 - x0, dr = r1 - r0, l = Math.hypot(dx, dr);
      const nx = l < 1e-9 ? 0 : -dr / l, nr = l < 1e-9 ? 1 : dx / l;
      for (let i = 0; i < segs; i++) {
        const t0 = a0 + (a1 - a0) * i / segs, t1 = a0 + (a1 - a0) * (i + 1) / segs;
        const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
        const N0 = [nx, nr * c0, nr * s0], N1 = [nx, nr * c1, nr * s1];
        m.quad([x0, r0 * c0, r0 * s0], [x1, r1 * c0, r1 * s0], [x1, r1 * c1, r1 * s1], [x0, r0 * c1, r0 * s1], N0, N0, N1, N1);
      }
    }
    return m.geo(old);
  }
  const mesh = (geo, mat, parent = g) => { const o = new THREE.Mesh(geo, mat); parent.add(o); return o; };
  const L2 = (pairs, opt, parent = g) => { const o = ink.lines(pairs.length ? pairs : [0, 0, 0, 0, 0, 0], opt); parent.add(o); return o; };
  const setLine = (line, pairs) => {
    if (!pairs.length) { line.visible = false; return; }
    line.visible = true; line.geometry.setPositions(pairs);
    if (line.material.dashed) line.computeLineDistances();
  };
  const poly = (pts, closed) => Ink.poly(pts, closed);
  // part of a polyline by arc-length fraction
  function partial(pts, f) {
    if (f <= 0) return [];
    if (f >= 1) return pts;
    let tot = 0; const seg = [];
    for (let i = 0; i < pts.length - 1; i++) { const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1], pts[i + 1][2] - pts[i][2]); seg.push(d); tot += d; }
    let want = tot * f; const out = [pts[0]];
    for (let i = 0; i < seg.length; i++) {
      if (want >= seg[i]) { out.push(pts[i + 1]); want -= seg[i]; continue; }
      const k = want / seg[i], a = pts[i], b = pts[i + 1];
      out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]); break;
    }
    return out;
  }

  // lines on the hanging-wall side (s > 0) are kept apart so that side can be ghosted
  const hangObjs = [];
  const sOfP = (a, b) => sOf((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  function L2split(pairs, opt) {
    const f = [], h = [];
    for (let i = 0; i < pairs.length; i += 6) {
      const seg = pairs.slice(i, i + 6);
      (sOfP(seg.slice(0, 3), seg.slice(3)) > 0 ? h : f).push(...seg);
    }
    L2(f, opt); hangObjs.push(L2(h, opt));
  }

  // ---------------------------------------------------------------- materials
  const M = {
    gneiss: ink.mat({ pattern: 'stipple', tone: .0, shade: .5 }),
    halo: ink.mat({ pattern: 'stipple', tone: .0, shade: .3, scale: .7 }),
    vein: ink.mat({ pattern: 'hatch', tone: .3, shade: .2, angle: 110 }),
    grain: ink.mat({ pattern: 'none', shade: 0, side: THREE.DoubleSide }),
    pitch: ink.mat({ pattern: 'flat', fill: 'ink', tone: 1, shade: 0 }),
    steel: ink.mat({ pattern: 'hatch', tone: .1, shade: .75, angle: 0, rim: .35 }),
    steelDark: ink.mat({ pattern: 'hatch', tone: .5, shade: .3, angle: 0 }),
    steelX: ink.mat({ pattern: 'hatch', tone: .2, shade: .7, angle: 90, rim: .35 }),
    troughG: ink.mat({ pattern: 'stipple', tone: .22, shade: .6, scale: .8 }),
    troughV: ink.mat({ pattern: 'hatch', tone: .45, shade: .3, angle: 110 }),
    veinPlug: ink.mat({ pattern: 'hatch', tone: .3, shade: .2, angle: 110 }),
    body: ink.mat({ pattern: 'hatch', tone: .3, shade: .6, angle: 30 }),
    blade: ink.mat({ pattern: 'hatch', tone: .08, shade: .6, angle: 60 }),
    carbide: ink.mat({ pattern: 'hatch', tone: .0, shade: .5, angle: 90 }),
    black: ink.mat({ pattern: 'flat', fill: 'ink', tone: 1, shade: 0 }),
    rubber: ink.mat({ pattern: 'hatch', fill: 'ink', fillMix: .88, tone: 0, shade: 0 }),
    paper: ink.mat({ pattern: 'none', shade: 0, side: THREE.DoubleSide }),
    arrow: ink.mat({ pattern: 'hatch', tone: .05, shade: .6, angle: 45 }),
    acid: ink.mat({ pattern: 'stipple', tone: .62, shade: 0, scale: .75, side: THREE.DoubleSide }),
    water: ink.mat({ pattern: 'engrave', tone: .34, shade: 0, angle: 0, side: THREE.DoubleSide }),
    secA: ink.mat({ pattern: 'hatch', tone: .3, shade: 0, angle: 20, scale: 1.2, side: THREE.DoubleSide }),
    secB: ink.mat({ pattern: 'hatch', tone: .3, shade: 0, angle: -50, scale: 1.2, side: THREE.DoubleSide }),
    gap: ink.mat({ pattern: 'flat', fill: 'acc', tone: 0, shade: 0, side: THREE.DoubleSide }),
    dot: ink.mat({ pattern: 'flat', fill: 'ink', tone: 1, shade: 0 }),
  };

  // ---------------------------------------------------------------- rock block
  const ARC = 40;
  const notch = [[RB, 0], [H, 0], [H, -DEP], [-H, -DEP], [-H, 0], [-RB, 0]];
  const notchS = [false, false, false, false, false, false];
  for (let i = 1; i < ARC; i++) { const a = PI + PI * i / ARC; notch.push([RB * Math.cos(a), RB * Math.sin(a)]); notchS.push(true); }
  const half = [[-RB, 0]]; const halfS = [false];
  for (let i = 1; i < ARC; i++) { const a = PI + PI * i / ARC; half.push([RB * Math.cos(a), RB * Math.sin(a)]); halfS.push(true); }
  half.push([RB, 0]); halfS.push(false);

  const bounds = [-Infinity, -HW, -VW, 0, VW, HW, Infinity];
  const regionMat = [M.gneiss, M.halo, M.vein, M.vein, M.halo, M.gneiss];
  const troughMat = [M.troughG, M.troughG, M.troughV, M.troughV, M.troughG, M.troughG];
  const bx = s => s === -Infinity ? () => -L : s === Infinity ? () => L : y => xAt(s, y);
  const plug = [];
  let plugX = 99;
  for (let i = 0; i < 6; i++) {
    const xa = bx(bounds[i]), xb = bx(bounds[i + 1]);
    const rm = mesh(prism(notch, notchS, xa, xb), [regionMat[i], troughMat[i]]);
    if (i >= 3) hangObjs.push(rm);
    // plug: rock still ahead of the bit (steer stop)
    const xa2 = y => clamp(plugX, xa(y), xb(y));
    const pm = mesh(prism(half, halfS, xa2, xb), regionMat[i] === M.vein ? M.veinPlug : regionMat[i]);
    pm.geometry.clearGroups();
    pm.frustumCulled = false;
    plug.push({ m: pm, xa2, xb });
  }
  const setPlug = x => {
    plugX = x;
    for (const p of plug) { p.m.visible = x < L; if (p.m.visible) prism(half, halfS, p.xa2, p.xb, p.m.geometry); }
    setPlugFol(x);
  };

  // contacts (vein walls, halo edges) on the visible faces, slightly wavy
  const EPS = 0.0015, ZO = .0045; // face lines; annotation lines above the grain mosaic
  const contacts = [], haloC = [];
  for (const s of [-VW, VW, -HW, HW]) {
    const out = (Math.abs(s) === VW) ? contacts : haloC;
    const ph = s * 31;
    const wob = (k) => 0.0035 * Math.sin(k * 21 + ph) + 0.002 * Math.sin(k * 57 + ph * 2);
    // front face, above and below the trough
    for (const [y0, y1] of [[RB, H], [-H, -RB]]) {
      const pts = [];
      for (let k = 0; k <= 40; k++) { const y = y0 + (y1 - y0) * k / 40; pts.push([xAt(s, y) + wob(y), y, EPS]); }
      out.push(...poly(pts));
    }
    // top face
    { const pts = []; for (let k = 0; k <= 40; k++) { const z = -DEP * k / 40; pts.push([xAt(s, H) + wob(z), H + EPS, z]); } out.push(...poly(pts)); }
    // trough wall (half ellipse where the plane cuts the bore)
    { const pts = []; for (let k = 0; k <= 40; k++) { const a = PI + PI * k / 40; const y = (RB - .001) * Math.cos(a), z = (RB - .001) * Math.sin(a); pts.push([xAt(s, y), y, z]); } out.push(...poly(pts)); }
  }
  L2split(contacts, { width: 1.5 });
  L2split(haloC, { width: .8, dashed: true, dash: 5, gap: 3 });

  // gneiss foliation: one consistent family of wavy planes, drawn where they meet the faces
  const nf = new THREE.Vector3(.27, .9, .34).normalize();
  const fol = [], folHalo = [], flecks = [];
  const zoneOf = (x, y) => { const s = Math.abs(sOf(x, y)); return s < VW ? 2 : s < HW ? 1 : 0; };
  function folFace(param, solve, inFace, n, step, oF = fol, oH = folHalo) {
    // param(k) -> parameter, solve(c, p) -> 3D point on face
    for (let c = -3; c <= 3; c += step) {
      let pen = R(0, 1) < .5, run = R(.05, .5), acc = 0, prev = null;
      for (let k = 0; k <= n; k++) {
        const p = param(k); const P = solve(c, p);
        const ok = P && inFace(P);
        const z = ok ? zoneOf(P[0], P[1]) : 3;
        if (prev && pen && ok && prev.z === z && z < 2) (z === 0 ? oF : oH).push(...prev.P, ...P);
        acc += 1 / n * 4.4; if (acc > run) { acc = 0; pen = !pen; run = pen ? R(.08, .6) : R(.01, .08); }
        prev = ok ? { P, z } : null;
      }
    }
  }
  const wav = (a, c) => 0.012 * Math.sin(a * 7 + c * 17) + 0.006 * Math.sin(a * 19 + c * 5) + 0.003 * Math.sin(a * 41 + c * 3);
  // front face z = 0
  folFace(k => -L + 2 * L * k / 260, (c, x) => { const y = (c - nf.x * x) / nf.y + wav(x, c); return [x, y, EPS]; },
    P => Math.abs(P[1]) < H - .004 && Math.abs(P[1]) > RB + .006, 260, .055);
  // the same foliation across the rock still ahead of the bit (steer stop)
  const plugFol = [], plugFolH = [];
  seed = 11;
  folFace(k => -L + 2 * L * k / 260, (c, x) => { const y = (c - nf.x * x) / nf.y + wav(x, c); return [x, y, EPS]; },
    P => Math.abs(P[1]) <= RB + .006, 260, .055, plugFol, plugFolH);
  // top face y = H
  folFace(k => -L + 2 * L * k / 260, (c, x) => { const z = (c - nf.y * H - nf.x * x) / nf.z + wav(x, c); return [x, H + EPS, z]; },
    P => P[2] < -.004 && P[2] > -DEP + .004, 260, .045);
  // end faces x = ±L
  for (const sx of [-1, 1]) {
    folFace(k => -DEP * k / 120, (c, z) => { const y = (c - nf.x * sx * L - nf.z * z) / nf.y + wav(z, c); return [sx * (L + EPS), y, z]; },
      P => Math.abs(P[1]) < H - .004 && !(Math.hypot(P[1], P[2]) < RB + .004), 120, .055);
  }
  // biotite flecks: short heavy strokes along the foliation
  const fdir = new THREE.Vector3(nf.y, -nf.x, 0).normalize();
  for (let i = 0; i < 420; i++) {
    const front = i < 260;
    const x = R(-L + .03, L - .03);
    let P;
    if (front) { const y = R(-H + .03, H - .03); if (Math.abs(y) < RB + .02) continue; P = [x, y, EPS]; }
    else { const z = R(-DEP + .03, -.03); P = [x, H + EPS, z]; }
    if (zoneOf(P[0], P[1]) !== 0) continue;
    const l = R(.008, .022);
    const d = front ? [fdir.x, fdir.y, 0] : (() => { const v = new THREE.Vector3(nf.z, 0, -nf.x).normalize(); return [v.x, 0, v.z]; })();
    flecks.push(P[0] - d[0] * l, P[1] - d[1] * l, P[2] - d[2] * l, P[0] + d[0] * l, P[1] + d[1] * l, P[2] + d[2] * l);
  }
  L2split(fol, { width: .75 });
  const plugFolL = L2([], { width: .75 }), plugFolHL = L2([], { width: .6, opacity: .55 });
  const setPlugFol = x => {
    const f = arr => { const o = []; for (let i = 0; i < arr.length; i += 6) if (arr[i] > x && arr[i + 3] > x) o.push(...arr.slice(i, i + 6)); return o; };
    setLine(plugFolL, x < L ? f(plugFol) : []); setLine(plugFolHL, x < L ? f(plugFolH) : []);
  };
  L2split(folHalo, { width: .6, opacity: .55 });
  L2split(flecks, { width: 2.2 });

  // vein growth banding: thin lines parallel to the walls
  const band = [];
  for (const s of [-.2, -.17, -.12, .12, .17, .2]) {
    for (const [y0, y1] of [[RB + .01, H - .01], [-H + .01, -RB - .01]]) {
      let pen = true, pts = [];
      for (let k = 0; k <= 60; k++) {
        const y = y0 + (y1 - y0) * k / 60; const P = [xAt(s, y) + .002 * Math.sin(y * 40 + s * 90), y, EPS];
        if (pen) pts.push(P);
        if (rnd() < .08) { if (pen && pts.length > 1) band.push(...poly(pts)); pts = []; pen = !pen; }
      }
      if (pen && pts.length > 1) band.push(...poly(pts));
    }
  }
  L2split(band, { width: .6, opacity: .7 });

  // vein fill: a mosaic of carbonate grains (comb texture at the walls, blocky in the
  // centre) drawn as paper polygons over a dark intergranular base, plus pitchblende specks
  const grains = [], specks = [];
  let plugMode = false;
  const faceMap = {
    front: (s, v, z) => vp(s, v, z),
    top: (s, v, z) => [xAt(s, H), H + z, v],
  };
  function mosaic(face, v0f, v1f, gs = 1) {
    // Voronoi cells of jittered seeds in (s, v); seeds denser near the walls (comb texture)
    const v0 = Math.min(v0f(-VW), v0f(VW)), v1 = Math.max(v1f(-VW), v1f(VW));
    const seeds = [];
    for (let tries = 0; tries < 6000 && seeds.length < (v1 - v0) * 190 / (gs * gs); tries++) {
      const s = R(-VW, VW), v = R(v0, v1);
      const edge = 1 - Math.abs(s) / VW; // 0 at the wall
      const rmin = (.022 + .03 * Math.min(edge * 1.6, 1)) * gs;
      if (seeds.some(q => ((q[0] - s) / 1.25) ** 2 + (q[1] - v) ** 2 < rmin * rmin)) continue;
      seeds.push([s, v]);
    }
    for (const [ss, sv] of seeds) {
      let P = [[-VW, sv - .2], [VW, sv - .2], [VW, sv + .2], [-VW, sv + .2]];
      for (const [qs, qv] of seeds) {
        if (qs === ss && qv === sv) continue;
        if (Math.abs(qv - sv) > .2 || Math.abs(qs - ss) > .3) continue;
        // keep the half-plane closer to (ss, sv)
        const nx = qs - ss, ny = qv - sv, c = (nx * (qs + ss) + ny * (qv + sv)) / 2;
        const out = [];
        for (let i = 0; i < P.length; i++) {
          const A = P[i], B = P[(i + 1) % P.length];
          const da = nx * A[0] + ny * A[1] - c, db = nx * B[0] + ny * B[1] - c;
          if (da <= 0) out.push(A);
          if ((da < 0) !== (db < 0)) { const k = da / (da - db); out.push([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k]); }
        }
        P = out; if (P.length < 3) break;
      }
      if (P.length < 3) continue;
      // clip to the face window (both limits are linear in s, v)
      for (const fn of [([s, v]) => v - v0f(s), ([s, v]) => v1f(s) - v]) {
        const out = [];
        for (let i = 0; i < P.length; i++) {
          const A = P[i], B = P[(i + 1) % P.length], fa = fn(A), fb = fn(B);
          if (fa >= 0) out.push(A);
          if ((fa < 0) !== (fb < 0)) { const k = fa / (fa - fb); out.push([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k]); }
        }
        P = out; if (P.length < 3) break;
      }
      if (P.length < 3) continue;
      const cs = P.reduce((a, p) => a + p[0], 0) / P.length, cv = P.reduce((a, p) => a + p[1], 0) / P.length;
      const d = face === 'front' ? Math.abs(cv) : Math.hypot((H - cs * CD) / SD, cv);
      const minX = Math.min(...P.map(([a, b]) => a * SD - b * CD));
      grains.push({ face, pts: P, cs, cv, d, plug: plugMode, minX });
    }
    // pitchblende: botryoidal specks, clustered near the vein centre line
    for (let i = 0; i < (plugMode ? 0 : face === 'front' ? 70 : 34); i++) {
      const s = (rnd() - .5) * VW * (rnd() < .6 ? .55 : 1.6);
      if (Math.abs(s) > VW - .015) continue;
      const v = R(v0f(s), v1f(s));
      const r = R(.004, .01) * (rnd() < .15 ? 1.7 : 1);
      const nrm = face === 'front' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm);
      q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), R(0, PI)));
      specks.push({ P: faceMap[face](s, v, 0), q, sc: new THREE.Vector3(r * R(1, 1.7), r, r * .9) });
    }
  }
  const uLo = s => (RB + .012 - s * CD) / SD, uHi = s => (H - .006 - s * CD) / SD;
  mosaic('front', uLo, uHi);
  mosaic('front', s => -(H - .006 + s * CD) / SD, s => -(RB + .012 + s * CD) / SD);
  plugMode = true;
  mosaic('front', s => (-RB - .03 - s * CD) / SD, s => (RB + .03 - s * CD) / SD);
  plugMode = false;
  mosaic('top', () => -DEP + .006, () => -.006, 2.1);
  const grainGeo = new THREE.BufferGeometry();
  let nTri = 0; grains.forEach(gr => { gr.o = nTri; nTri += gr.pts.length - 2; });
  grainGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(nTri * 9), 3));
  {
    const nn = new Float32Array(nTri * 9);
    grains.forEach(gr => { for (let k = 0; k < (gr.pts.length - 2) * 3; k++) nn.set(gr.face === 'front' ? [0, 0, 1] : [0, 1, 0], (gr.o * 3 + k) * 3); });
    grainGeo.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  }
  const grainMesh = mesh(grainGeo, M.grain);
  grainMesh.frustumCulled = false;
  const grainLines = L2([], { width: .8 });
  const setGrains = (kf) => {
    const pos = grainGeo.attributes.position.array, ln = [];
    grains.forEach((gr, i) => {
      const k = kf(gr);
      const P = gr.pts.map(([s, v]) => faceMap[gr.face](gr.cs + (s - gr.cs) * k, gr.cv + (v - gr.cv) * k, .0022));
      for (let k = 1; k < P.length - 1; k++) pos.set([...P[0], ...P[k], ...P[k + 1]], (gr.o + k - 1) * 9);
      ln.push(...poly(P.map(p => gr.face === 'front' ? [p[0], p[1], p[2] + .0003] : [p[0], p[1] + .0003, p[2]]), true));
    });
    grainGeo.attributes.position.needsUpdate = true;
    setLine(grainLines, ln);
  };
  setGrains(() => .9);
  const tmpM = new THREE.Matrix4(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
  const speckGeo = new THREE.IcosahedronGeometry(1, 1);
  for (const side of [-1, 1]) {
    const sp = specks.filter(q => Math.sign(sOf(q.P[0], q.P[1])) === side);
    const im = new THREE.InstancedMesh(speckGeo, M.pitch, sp.length);
    sp.forEach((q, i) => { tmpM.compose(tmpP.set(...q.P), q.q, q.sc); im.setMatrixAt(i, tmpM); });
    g.add(im); if (side > 0) hangObjs.push(im);
  }

  // the well continues beyond the block: dashed bore walls
  const boreGhost = [];
  for (const sx of [-1, 1]) for (const y of [RB, -RB]) boreGhost.push(sx * (L + .02), y, 0, sx * (L + .9), y, 0);
  L2(boreGhost, { width: .9, dashed: true, dash: 6, gap: 4 });

  // ================================================================= STOP: steer
  const bha = new THREE.Group(); g.add(bha);
  const bitSpin = new THREE.Group(); bha.add(bitSpin);
  const fx = r => r < .055 ? .038 - .026 * ((r - .055) / .055) ** 2 : .038 - .05 * ((r - .055) / .053) ** 2;
  {
    const prof = [[-.36, .060], [-.21, .060], [-.21, .079], [-.15, .079], [-.15, .086], [-.135, .088]];
    for (let r = .088; r >= 0; r -= .004) prof.push([fx(r) - .022, Math.max(r, 0)]);
    prof.push([fx(0) - .022, 0]);
    mesh(latheX(prof, 40), M.body, bitSpin);
    // blades with gauge pads
    for (let b = 0; b < 5; b++) {
      const sh = new THREE.Shape();
      const top = []; for (let r = .014; r <= .104; r += .005) top.push([fx(r) + .002, r]);
      sh.moveTo(top[0][0], top[0][1]);
      for (const p of top) sh.lineTo(p[0], p[1]);
      sh.lineTo(-.006, .1075); sh.lineTo(-.07, .1075); sh.lineTo(-.085, .094); sh.lineTo(-.085, .084);
      for (let r = .084; r >= .014; r -= .006) sh.lineTo(fx(r) - .03, r);
      const eg = new THREE.ExtrudeGeometry(sh, { depth: .026, bevelEnabled: false, curveSegments: 1 });
      eg.translate(0, 0, -.013);
      eg.rotateX(b * 2 * PI / 5);
      mesh(eg, M.blade, bitSpin);
    }
    // PDC cutters: carbide studs with a dark diamond table, on each blade's leading edge
    const cutG = new THREE.CylinderGeometry(.0068, .0068, .009, 16); cutG.rotateX(PI / 2);
    const tabG = new THREE.CylinderGeometry(.0069, .0069, .0025, 16); tabG.rotateX(PI / 2);
    const mats = [], tabs = [];
    for (let b = 0; b < 5; b++) {
      const ph = b * 2 * PI / 5;
      for (let r = (b % 2 ? .022 : .029); r <= .101; r += .0145) {
        const x = fx(r) - .002, rr = r + .001;
        const base = new THREE.Matrix4().makeRotationX(ph);
        const m1 = base.clone().multiply(new THREE.Matrix4().makeTranslation(x, rr, .011));
        const m2 = base.clone().multiply(new THREE.Matrix4().makeTranslation(x, rr, .0165));
        mats.push(m1); tabs.push(m2);
      }
    }
    const im1 = new THREE.InstancedMesh(cutG, M.carbide, mats.length), im2 = new THREE.InstancedMesh(tabG, M.black, tabs.length);
    mats.forEach((m, i) => im1.setMatrixAt(i, m)); tabs.forEach((m, i) => im2.setMatrixAt(i, m));
    bitSpin.add(im1, im2);
    // nozzles between blades
    const nzG = new THREE.CylinderGeometry(.008, .008, .006, 14); nzG.rotateZ(PI / 2);
    for (let b = 0; b < 5; b++) {
      const ph = (b + .5) * 2 * PI / 5, r = .045;
      const nz = mesh(nzG, M.black, bitSpin); nz.position.set(fx(r) - .022, r * Math.cos(ph), r * Math.sin(ph));
    }
  }
  // near-bit sensor sub with the azimuthal gamma ring, then the motor
  {
    const prof = [[-1.46, .084], [-.86, .084], [-.86, .086], [-.64, .086], [-.64, .091], [-.625, .093], [-.535, .093], [-.52, .091], [-.52, .086], [-.39, .086], [-.37, .074], [-.36, .074], [-.36, 0]];
    mesh(latheX(prof, 48), M.steel, bha);
    // stabiliser sleeve on the bearing section
    const st = [[-1.16, .084], [-1.13, .1], [-1.0, .1], [-.97, .084]];
    mesh(latheX(st, 48), M.steelX, bha);
    // four detector windows (up, toward viewer, down, back)
    const wG = new THREE.BoxGeometry(.05, .012, .026);
    for (let k = 0; k < 4; k++) {
      const a = k * PI / 2; const w = mesh(wG, M.black, bha);
      w.position.set(-.58, .09 * Math.cos(a), .09 * Math.sin(a)); w.rotation.x = a;
    }
    // bend housing and the power section behind it (tilted by the bend)
    const bend = new THREE.Group(); bend.position.set(-1.46, 0, 0); bend.rotation.z = .4 * PI / 180; bha.add(bend);
    mesh(latheX([[-.17, .086], [-.15, .09], [0, .09], [.02, .084]], 48), M.steelX, bend);
    mesh(latheX([[-3.2, .086], [-.17, .086]], 48), M.steel, bend);
    L2([-.12, .0, .0905, -.02, 0, .0905], { width: 1.4 }, bend); // scribe line of the bend setting
  }
  const gamTrace = L2([], { width: 1.5 });
  const gamTraceAcc = L2([], { width: 2.4, role: 'acc' });
  const gamAxis = L2([], { width: .8 });
  const gamLead = L2([], { width: .8, dashed: true, dash: 3, gap: 3 });
  const readInk = L2([], { width: 2 });
  const readAcc = L2([], { width: 2.6, role: 'acc' });
  // schematic gamma response along the well: background, halo shoulder, vein peak
  const gam = (x, y = 0) => {
    const s = sOf(x, y);
    return .06 + .012 * Math.sin(x * 37) + .008 * Math.sin(x * 91 + 1) + .11 * Math.exp(-((s / .36) ** 4)) + .38 * Math.exp(-((s / .24) ** 6));
  };
  // log track: a paper ribbon hovering just in front of the section, above the hole
  const TR = { y0: .3, y1: .64, z: .06 };
  const TRY = TR.y0 + .03, TRH = .5;
  const track = mesh(new THREE.PlaneGeometry(1, TR.y1 - TR.y0), M.paper);
  track.position.set(0, (TR.y0 + TR.y1) / 2, TR.z);

  // ================================================================= STOP: gamma-pick
  const tool = new THREE.Group(); g.add(tool);
  {
    const prof = [[-2.35, .03], [-2.3, .042], [-2.12, .045], [-2.1, .045], [-.02, .045], [0, .04], [.03, .028], [.045, 0]];
    mesh(latheX(prof, 36), M.steel, tool);
    // section joints and the televiewer transducer window
    const ring = (x, r = .0465, w = .012, mat = M.steelDark) => mesh(latheX([[x - w, .045], [x - w, r], [x + w, r], [x + w, .045]], 36), mat, tool);
    for (const x of [-.36, -.85, -1.35, -1.95]) ring(x);
    const tw = mesh(new THREE.BoxGeometry(.05, .02, .02), M.black, tool); tw.position.set(-.2, 0, .043);
    // spectral gamma detector housing (crystal window bands)
    for (const x of [-1.0, -1.08, -1.16]) ring(x, .0458, .004, M.black);
    // PFN generator: ribbed
    for (let x = -1.45; x > -1.9; x -= .045) ring(x, .047, .006, M.steelX);
  }
  // bow-spring centraliser (lines)
  const bows = [];
  for (let k = 0; k < 4; k++) {
    const a = k * PI / 2 + PI / 4; const pts = [];
    for (let i = 0; i <= 24; i++) { const f = i / 24, x = -.45 - .38 * f, r = .046 + (.104 - .046) * Math.sin(PI * f) ** .8; pts.push([x, r * Math.cos(a), r * Math.sin(a)]); }
    bows.push(...poly(pts));
  }
  L2(bows, { width: 1.6 }, tool);
  L2([-2.35, 0, 0, -6, 0, 0], { width: 2.2 }, tool); // wireline
  const pulse = L2([], { width: .9 });
  // televiewer strip (unrolled bore wall) below the hole, spectrum card above-left
  const TV = { x0: -1.75, x1: 1.75, y0: -.66, y1: -.25, z: .07 };
  const cardTV = mesh(new THREE.PlaneGeometry(TV.x1 - TV.x0, TV.y1 - TV.y0), M.paper);
  cardTV.position.set((TV.x0 + TV.x1) / 2, (TV.y0 + TV.y1) / 2, TV.z);
  const tvFrame = L2([], { width: 1 });
  const tvInk = L2([], { width: 1.4 });
  const tvThin = L2([], { width: .55, opacity: .55 });
  const tvAcc = L2([], { width: 2.4, role: 'acc' });
  const tvTex = L2([], { width: .7, opacity: .8 });
  const SP = { x0: -1.62, x1: -.42, y0: .3, y1: 1.0, z: .07 };
  const cardSP = mesh(new THREE.PlaneGeometry(SP.x1 - SP.x0, SP.y1 - SP.y0), M.paper);
  cardSP.position.set((SP.x0 + SP.x1) / 2, (SP.y0 + SP.y1) / 2, SP.z);
  const spInk = L2([], { width: 1.3 });
  const spAx = L2([], { width: 1 });
  const spAcc = L2([], { width: 2.4, role: 'acc' });
  const ringAcc = L2([], { width: 2.6, role: 'acc' });
  const dimW = L2([], { width: 1.7 });
  // televiewer image content (precomputed in strip coords)
  const TVH = TV.y1 - TV.y0 - .04;
  const tvY = th => TV.y0 + .02 + TVH * th / (2 * PI);
  const sinus = (fn, x0lim) => { // fn(theta) -> x on the bore wall
    const out = []; for (let i = 0; i <= 48; i++) { const th = 2 * PI * i / 48; out.push([fn(th), tvY(th), TV.z + .001]); } return out;
  };
  const wallX = (s, th) => xAt(s, RB * Math.cos(th));
  const tvLines = { vein: [-VW, VW].map(s => sinus(th => wallX(s, th))), halo: [-HW, HW].map(s => sinus(th => wallX(s, th))), fol: [] };
  for (let c = -1.2; c <= 1.2; c += .16) {
    tvLines.fol.push(sinus(th => (c + rnd() * .02 - nf.y * RB * Math.cos(th) - nf.z * RB * Math.sin(th)) / nf.x));
  }

  // ================================================================= STOP: slip-window
  const stress = new THREE.Group(); g.add(stress);
  const arrowGeo = (len, r) => {
    const p = [[0, 0], [0, r], [len - r * 4.2, r], [len - r * 4.2, r * 2.6], [len, 0]];
    return latheX(p.map(([x, rr]) => [x, rr]), 24);
  };
  const arrows = [];
  const addArrow = (from, dir, len, r) => {
    const m = mesh(arrowGeo(len, r), M.arrow, stress);
    m.position.set(...from);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), new THREE.Vector3(...dir).normalize());
    arrows.push({ m, from, dir, len });
    return m;
  };
  for (const x of [-1.45, 0, 1.45]) addArrow([x, H + 1.05, -.55], [0, -1, 0], .9, .036);
  for (const y of [-.45, .45]) { addArrow([-L - .9, y, -.55], [1, 0, 0], .74, .026); addArrow([L + .9, y, -.55], [-1, 0, 0], .74, .026); }
  // the slip-window dial: a card hovering at the left of the block, facing the camera
  const SW_POS = [2.9, 2.5, 6.6];
  const dial = new THREE.Group(); stress.add(dial);
  dial.position.set(-2.75, 2.05, .9); dial.scale.setScalar(1.25); dial.lookAt(...SW_POS);
  const dcard = mesh(new THREE.PlaneGeometry(1.78, 1.12), M.paper, dial); dcard.position.set(.06, .02, 0);
  const PC = [-.22, -.36, .003], PR = .6, DZ = .003;
  const pro = [];
  { const a = []; for (let i = 0; i <= 64; i++) { const t = PI * i / 64; a.push([PC[0] + PR * Math.cos(t), PC[1] + PR * Math.sin(t), DZ]); } pro.push(...poly(a)); }
  for (let d = 0; d <= 180; d += 10) { const t = d * PI / 180, r0 = PR - (d % 30 ? .025 : .05); pro.push(PC[0] + r0 * Math.cos(t), PC[1] + r0 * Math.sin(t), DZ, PC[0] + PR * Math.cos(t), PC[1] + PR * Math.sin(t), DZ); }
  pro.push(PC[0] - PR - .04, PC[1], DZ, PC[0] + PR + .04, PC[1], DZ);
  // small stress cross at the dial centre: sigma1 vertical, sigma3 horizontal
  for (const [dx, dy, l] of [[0, 1, .2], [0, -1, .2], [1, 0, .12], [-1, 0, .12]]) {
    const x0 = PC[0] + dx * (.03 + l), y0 = PC[1] + dy * (.03 + l), x1 = PC[0] + dx * .03, y1 = PC[1] + dy * .03;
    pro.push(x0, y0, DZ, x1, y1, DZ, x1, y1, DZ, x1 + (dx ? -dx * .03 : .015), y1 + (dy ? -dy * .03 : .015), DZ, x1, y1, DZ, x1 + (dx ? -dx * .03 : -.015), y1 + (dy ? -dy * .03 : -.015), DZ);
  }
  L2(pro, { width: 1 }, dial);
  // slip window sectors (dip 50-78 deg on both conjugate sides), hatched
  const win = [];
  for (const side of [1, -1]) {
    const a0 = side > 0 ? PI - 78 * PI / 180 : 50 * PI / 180, a1 = side > 0 ? PI - 50 * PI / 180 : 78 * PI / 180;
    for (let i = 0; i <= 12; i++) {
      const t = a0 + (a1 - a0) * i / 12, r0 = PR * .4;
      win.push(PC[0] + r0 * Math.cos(t), PC[1] + r0 * Math.sin(t), DZ, PC[0] + (PR - .06) * Math.cos(t), PC[1] + (PR - .06) * Math.sin(t), DZ);
    }
    for (const rr of [PR * .4, PR - .06]) { const arc = []; for (let i = 0; i <= 20; i++) { const t = a0 + (a1 - a0) * i / 20; arc.push([PC[0] + rr * Math.cos(t), PC[1] + rr * Math.sin(t), DZ]); } win.push(...poly(arc)); }
  }
  L2(win, { width: .7 }, dial);
  const trialDash = L2([], { width: 1.4, dashed: true, dash: 5, gap: 4 }, dial);
  const trialSolid = L2([], { width: 3.2 }, dial);
  // slip-tendency bar gauge
  const BG = { x: .7, y0: -.36, y1: .42, w: .1 };
  L2(poly([[BG.x - BG.w / 2, BG.y0, DZ], [BG.x + BG.w / 2, BG.y0, DZ], [BG.x + BG.w / 2, BG.y1, DZ], [BG.x - BG.w / 2, BG.y1, DZ]], true), { width: 1.2 }, dial);
  const barFill = L2([], { width: 1 }, dial);
  const thrCem = L2([], { width: 2.4 }, dial);
  const thrFric = L2([], { width: 1, dashed: true, dash: 3, gap: 2 }, dial);
  // leader from the dial to the vein's top edge
  dial.updateMatrixWorld(true);
  const dw = (x, y) => { const v = new THREE.Vector3(x, y, 0).applyMatrix4(dial.matrixWorld); return [v.x, v.y, v.z]; };
  L2([...dw(PC[0] + .2, -.54), ...[xAt(0, H) - .02, H + .004, -.05]], { width: .8, dashed: true, dash: 4, gap: 3 }, stress);
  const stitches = L2([], { width: 1.6 }, stress);
  const shearArr = L2([], { width: 2.4 }, stress);
  const tendency = beta => { // tau / sigma_n, sigma1 vertical = 1.6, sigma3 = 1 (relative)
    const s1 = 1.6, s3 = 1, sn = s1 * Math.cos(beta) ** 2 + s3 * Math.sin(beta) ** 2, tau = (s1 - s3) * Math.sin(beta) * Math.cos(beta);
    return tau / sn;
  };
  let tMax = 0; for (let b = 0; b < PI / 2; b += .01) tMax = Math.max(tMax, tendency(b));

  // ================================================================= STOP: packers (+ later)
  const liner = new THREE.Group(); g.add(liner);
  const RL = .0635;
  {
    const prof = [[-L - .45, .055], [-L - .45, RL]];
    // couplings
    for (const cx of [-1.75, 1.6]) { prof.push([cx - .07, RL], [cx - .065, .0705], [cx + .065, .0705], [cx + .07, RL]); }
    prof.push([L + .45, RL], [L + .45, .055]);
    mesh(latheX(prof, 48), M.steel, liner);
    mesh(latheX([[L + .45, .055], [-L - .45, .055]], 48), M.steelDark, liner); // bore of the cut pipe ends
  }
  const packers = [];
  const packerProf = (p, e) => {
    const out = [], n = 30;
    for (let i = 0; i <= n; i++) {
      const f = i / n, x = p.a + (p.b - p.a) * f;
      const k = sstep(0, .2, f) * sstep(1, .8, f);
      out.push([x, .068 + (RB - .0015 - .068) * e * (k ** .7)]);
    }
    return out;
  };
  for (const sx of [-1, 1]) {
    const x0 = sx < 0 ? -1.08 : .46, x1 = x0 + .62;
    mesh(latheX([[x0, RL], [x0 + .01, .076], [x0 + .07, .076], [x0 + .07, .068]], 40), M.steelX, liner);
    mesh(latheX([[x1 - .07, .068], [x1 - .07, .076], [x1 - .01, .076], [x1, RL]], 40), M.steelX, liner);
    const pk = { a: x0 + .07, b: x1 - .07 };
    pk.el = mesh(latheX([[pk.a, .068], ...packerProf(pk, 0), [pk.b, .068]], 40), M.rubber, liner);
    pk.el.frustumCulled = false;
    pk.ribs = L2([], { width: 1, role: 'paper', opacity: .8 }, liner);
    packers.push(pk);
  }
  const setPackers = e => {
    for (const p of packers) {
      const pr = packerProf(p, e);
      latheX([[p.a, .068], ...pr, [p.b, .068]], 40, 0, 2 * PI, p.el.geometry);
      const rib = [];
      for (let i = 4; i <= 26; i += 2) {
        const [x, r] = pr[i]; const pts = [];
        for (let j = 0; j <= 40; j++) { const a = 2 * PI * j / 40; pts.push([x, r * 1.012 * Math.cos(a), r * 1.012 * Math.sin(a)]); }
        rib.push(...poly(pts));
      }
      setLine(p.ribs, rib);
    }
  };
  // sliding sleeve sub between the packers
  const SL = { a: -.2, b: .44 };
  mesh(latheX([[SL.a, RL], [SL.a + .015, .069], [SL.b - .015, .069], [SL.b, RL]], 48), M.steelX, liner);
  const portG = new THREE.BoxGeometry(.11, .012, .03);
  const ports = [];
  for (let k = 0; k < 4; k++) {
    const a = k * PI / 2 + PI / 4; const p = mesh(portG, M.black, liner);
    p.position.set(0, .068 * Math.cos(a), .068 * Math.sin(a)); p.rotation.x = a; ports.push(p);
  }
  const sleeve = mesh(latheX([[-.12, .069], [-.11, .075], [.11, .075], [.12, .069]], 48), M.steel, liner);
  const sleeveGroove = L2([], { width: 1 }, liner);
  // bore diameter dimension (packers stop)
  const boreDim = L2([-.3, RB, .075, -.3, -RB, .075, -.33, RB, .075, -.27, RB, .075, -.33, -RB, .075, -.27, -RB, .075,
    -.3, RB, .075, -.31, RB - .025, .075, -.3, RB, .075, -.29, RB - .025, .075, -.3, -RB, .075, -.31, -RB + .025, .075, -.3, -RB, .075, -.29, -RB + .025, .075], { width: 1.2 });

  // annulus fluid in the compartment (sectioned half shell), vein front patches
  const shell = new MB();
  {
    const x0 = -.39, x1 = .45, r0 = .0715, r1 = RB - .002, n = 24;
    for (let i = 0; i < n; i++) {
      const a0 = PI + PI * i / n, a1 = PI + PI * (i + 1) / n;
      const p = (x, r, a) => [x, r * Math.cos(a), r * Math.sin(a)];
      const N0 = [0, -Math.cos(a0), -Math.sin(a0)], N1 = [0, -Math.cos(a1), -Math.sin(a1)];
      shell.quad(p(x0, r1, a0), p(x1, r1, a0), p(x1, r1, a1), p(x0, r1, a1), N0, N0, N1, N1);
    }
    // section faces at z = 0
    for (const sy of [1, -1]) shell.quad([x0, sy * r0, .0005], [x1, sy * r0, .0005], [x1, sy * r1, .0005], [x0, sy * r1, .0005], [0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]);
  }
  const annulus = mesh(shell.geo(), M.water);
  const NPC = 26, NPR = 40;
  const patchGeo = () => {
    const ge = new THREE.BufferGeometry();
    ge.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((NPC + 1) * (NPR + 1) * 3), 3));
    const nn = new Float32Array((NPC + 1) * (NPR + 1) * 3); for (let i = 0; i < nn.length; i += 3) nn[i + 2] = 1;
    ge.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    const idx = [];
    for (let i = 0; i < NPC; i++) for (let j = 0; j < NPR; j++) { const a = i * (NPR + 1) + j, b = a + NPR + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    ge.setIndex(idx); return ge;
  };
  // fill the vein band on the section face from the bore out to along-dip distance rad
  const patches = [mesh(patchGeo(), M.acid), mesh(patchGeo(), M.acid)];
  patches.forEach(p => p.frustumCulled = false);
  const frontLine = L2([], { width: 1.1 });
  const frontEdge = (s, sgn, rad) => rad * (1 + .07 * Math.sin(s * 70 + sgn * 2) + .05 * Math.sin(s * 160 + 1));
  function setPatches(rad, mat, ragged = true) {
    const fl = [];
    patches.forEach((pm, k) => {
      const sgn = k ? -1 : 1, pos = pm.geometry.attributes.position.array;
      pm.material = mat; pm.visible = rad > 0;
      const edge = [];
      for (let i = 0; i <= NPC; i++) {
        const s = -VW + 2 * VW * i / NPC;
        const u0 = (RB + .003 - sgn * s * CD) / SD; // leave the trough open
        let u1 = Math.max(u0, ragged ? frontEdge(s, sgn, rad) : rad);
        u1 = Math.min(u1, (H - .002 - sgn * s * CD) / SD);
        for (let j = 0; j <= NPR; j++) {
          const u = u0 + (u1 - u0) * j / NPR; const P = vp(s, sgn * u, .0012);
          pos.set(P, (i * (NPR + 1) + j) * 3);
        }
        edge.push(vp(s, sgn * u1, .0014));
      }
      pm.geometry.attributes.position.needsUpdate = true;
      if (rad > .12) fl.push(...poly(edge));
    });
    setLine(frontLine, ragged ? fl : []);
  }
  const ripples = L2([], { width: 1 });
  // pressure plot card
  const PP = { x0: .62, x1: 1.9, y0: .2, y1: 1.02, z: .16 };
  const cardPP = mesh(new THREE.PlaneGeometry(PP.x1 - PP.x0, PP.y1 - PP.y0), M.paper);
  cardPP.position.set((PP.x0 + PP.x1) / 2, (PP.y0 + PP.y1) / 2, PP.z);
  const ppAx = L2([], { width: 1.1 });
  const ppS3 = L2([], { width: 1.3, dashed: true, dash: 7, gap: 4 });
  const ppPore = L2([], { width: .9, dashed: true, dash: 2, gap: 3 });
  const ppStair = L2([], { width: 2.2 });
  const ppBand = L2([], { width: .6, opacity: .8 });
  const ppPen = L2([], { width: 1 });
  const ppX = f => PP.x0 + .1 + (PP.x1 - PP.x0 - .16) * f;
  const ppY = p => PP.y0 + .07 + (PP.y1 - PP.y0 - .13) * (p - 4) / 7.4;
  const stairPts = (() => {
    const pts = [[0, 6]];
    // fill: pressure rises from pore pressure, then steps of ~0.75 MPa with holds, then a long hold at ~9
    pts.push([.06, 6.05]);
    let p = 6, f = .1;
    for (let k = 0; k < 4; k++) { pts.push([f, p]); f += .03; p += .75; pts.push([f, p]); f += .1; }
    pts.push([1, 9]);
    return pts.map(([f, p]) => [ppX(f), ppY(p), PP.z + .001]);
  })();

  // ================================================================= STOP: hydroshear
  const shear = new THREE.Group(); g.add(shear);
  // ghost extension of the vein mid-plane behind the section (z <= 0)
  const SH = { u0: -2.8, u1: 2.8, z0: -4.6 };
  const sheet = [];
  sheet.push(...poly([vp(0, SH.u0, 0), vp(0, SH.u0, SH.z0), vp(0, SH.u1, SH.z0), vp(0, SH.u1, 0)]));
  const sheetHatch = [];
  for (let u = SH.u0 + .2; u < SH.u1; u += .2) { if (Math.abs(u) < H / SD) sheetHatch.push(...vp(.002, u, -DEP), ...vp(.002, u, SH.z0)); else sheetHatch.push(...vp(.002, u, 0), ...vp(.002, u, SH.z0)); }
  L2(sheet, { width: 1, dashed: true, dash: 8, gap: 5 }, shear);
  L2(sheetHatch, { width: .55, opacity: .45 }, shear);
  {
    const gh = [];
    for (const z of [0, -DEP]) gh.push(...poly([[xAt(0, H), H, z], [L, H, z], [L, -H, z], [xAt(0, -H), -H, z]]));
    for (const y of [H, -H]) gh.push(L, y, 0, L, y, -DEP);
    gh.push(...poly([[L, RB, 0], [L, -RB, 0]]));
    L2(gh, { width: .9, dashed: true, dash: 5, gap: 4 }, shear);
  }
  const patchOut = L2([], { width: 2.8, role: 'acc' }, shear);
  const patchFill = L2([], { width: 1, role: 'acc', opacity: .85 }, shear);
  const midAcc = L2([], { width: 3, role: 'acc' }, shear);
  const PRU = 2.3, PRZ = 3.7; // patch semi-axes at the end of the stop (schematic)
  const patchR = (phi) => 1 + .06 * Math.sin(phi * 5 + 1) + .04 * Math.sin(phi * 11 + 2);
  // microseismic events: flat discs in the vein plane
  const evG = new THREE.CylinderGeometry(1, 1, .25, 14);
  const evts = [];
  for (let i = 0; i < 75; i++) {
    const phi = R(0, PI), rr = Math.sqrt(rnd()) * .97;
    const u = PRU * rr * Math.cos(phi), z = -PRZ * rr * Math.sin(phi);
    if (z > -.08) continue;
    evts.push({ P: vp(.006, u, z), e: rr / patchR(phi), ph: R(0, 6.28), sz: R(.022, .038) });
  }
  const evMesh = new THREE.InstancedMesh(evG, M.dot, evts.length);
  const evQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(SD, CD, 0));
  shear.add(evMesh);
  // detail bubble: the fracture through the vein, magnified, slip exaggerated
  const bub = new THREE.Group(); shear.add(bub);
  const BCEN = new THREE.Vector3(-.9, 2.35, 1.4), BR = .8;
  const HS_POS = [5.9, 3.7, 4.1];
  bub.position.copy(BCEN); bub.lookAt(...HS_POS);
  const fdirB = [-CD, SD], wdirB = [SD, CD]; // along-fracture (up-dip) and across, in bubble 2D
  const b2 = (u, w, z = 0) => [u * fdirB[0] + w * wdirB[0], u * fdirB[1] + w * wdirB[1], z];
  const asp = u => .02 * Math.sin(u * 6 + .4) + .011 * Math.sin(u * 15 + 1.3) + .005 * Math.sin(u * 37 + 2.1);
  const NB = 120;
  const stripGeo = () => {
    const ge = new THREE.BufferGeometry();
    ge.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((NB + 1) * 2 * 3), 3));
    const nn = new Float32Array((NB + 1) * 2 * 3); for (let i = 0; i < nn.length; i += 3) nn[i + 2] = 1;
    ge.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
    const idx = []; for (let i = 0; i < NB; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    ge.setIndex(idx); return ge;
  };
  const bFoot = mesh(stripGeo(), M.secA, bub), bHang = mesh(stripGeo(), M.secB, bub), bGap = mesh(stripGeo(), M.gap, bub);
  [bFoot, bHang, bGap].forEach(m => m.frustumCulled = false);
  const bProf = L2([], { width: 1.6 }, bub);
  const bMark = L2([], { width: 2 }, bub);
  const bDim = L2([], { width: 1 }, bub);
  const bRim = [];
  { const pts = []; for (let i = 0; i <= 96; i++) { const a = 2 * PI * i / 96; pts.push([BR * Math.cos(a), BR * Math.sin(a), .002]); } bRim.push(...poly(pts)); }
  L2(bRim, { width: 3 }, bub);
  const bubCard = mesh(new THREE.CircleGeometry(BR * 1.04, 64), M.paper, bub); bubCard.position.z = -.002;
  // detail spot on the section and leaders to the bubble
  const SPOT = vp(0, .62, ZO), SPR = .07;
  const spotLines = [];
  { const pts = []; for (let i = 0; i <= 40; i++) { const a = 2 * PI * i / 40; pts.push([SPOT[0] + SPR * Math.cos(a), SPOT[1] + SPR * Math.sin(a), ZO + .001]); } spotLines.push(...poly(pts)); }
  bub.updateMatrixWorld(true);
  const bw = (x, y) => new THREE.Vector3(x, y, 0).applyMatrix4(bub.matrixWorld);
  for (const sgn of [1, -1]) {
    const a = bw(-.0, sgn * BR), sp = [SPOT[0], SPOT[1] + sgn * SPR, ZO];
    spotLines.push(sp[0], sp[1], sp[2], a.x, a.y, a.z);
  }
  L2(spotLines, { width: 1 }, shear);
  const faceShear = L2([], { width: 1.6 }, shear);
  const bubState = d => {
    // footwall face p(u); hanging face rides up by o so they touch at one point
    let o = 0; for (let i = 0; i <= 200; i++) { const u = -1 + 2 * i / 200; o = Math.max(o, asp(u) - asp(u + d)); }
    const q = u => asp(u + d) + o;
    const F = bFoot.geometry.attributes.position.array, Hh = bHang.geometry.attributes.position.array, Gp = bGap.geometry.attributes.position.array;
    const pf = [], ph = [];
    for (let i = 0; i <= NB; i++) {
      const u = -BR + 2 * BR * i / NB, wc = Math.sqrt(Math.max(BR * BR - u * u, 0)) * .999;
      const p = clamp(asp(u), -wc, wc), qq = clamp(q(u), -wc, wc);
      F.set([...b2(u, -wc), ...b2(u, p)], i * 6);
      Gp.set([...b2(u, p, .0005), ...b2(u, qq, .0005)], i * 6);
      Hh.set([...b2(u, qq), ...b2(u, wc)], i * 6);
      if (Math.abs(asp(u)) < wc) pf.push(b2(u, p, .001));
      if (Math.abs(q(u)) < wc) ph.push(b2(u, qq, .001));
    }
    for (const m of [bFoot, bHang, bGap]) m.geometry.attributes.position.needsUpdate = true;
    setLine(bProf, [...poly(pf), ...poly(ph)]);
    // offset marker: a straight scribe across the fracture, cut and displaced by the slip
    const um = -.3, wl = .5;
    const lo = [b2(um, -wl, .001), b2(um, asp(um), .001)];
    const hi = [b2(um - d, q(um - d), .001), b2(um - d, wl, .001)];
    setLine(bMark, [...lo[0], ...lo[1], ...hi[0], ...hi[1]]);
    // slip dimension (between the two marker halves) and aperture tick
    const dim = [];
    if (d > .02) {
      const w0 = asp(um) + .12;
      const A = b2(um, w0, .001), B = b2(um - d, w0, .001);
      dim.push(...A, ...B, ...b2(um, w0 - .04, .001), ...b2(um, w0 + .04, .001), ...b2(um - d, w0 - .04, .001), ...b2(um - d, w0 + .04, .001));
    }
    setLine(bDim, dim);
    return { o, q };
  };

  // ---------------------------------------------------------------- shots & anchors
  const shots = {
    'steer': { pos: [1.2, .62, 1.42], tgt: [.0, .1, -.1], fov: 38 },
    'gamma-pick': { pos: [.7, 2.0, 3.55], tgt: [-.05, .02, 0], fov: 38 },
    'slip-window': { pos: SW_POS, tgt: [-.5, .62, -.5], fov: 40 },
    'packers': { pos: [.12, .62, 1.9], tgt: [.0, .0, 0], fov: 36 },
    'acid': { pos: [.3, .42, 1.35], tgt: [.02, .1, 0], fov: 34 },
    'pressure': { pos: [.5, .62, 2.85], tgt: [.5, .34, 0], fov: 38 },
    'hydroshear': { pos: HS_POS, tgt: [-.5, .3, -1.5], fov: 42 },
  };
  const bubAt = (u, w) => { const v = new THREE.Vector3(...b2(u, w)).applyMatrix4(bub.matrixWorld); return [v.x, v.y, v.z]; };
  const anchors = {
    'steer': [
      { t: 'at-bit azimuthal spectral gamma', p: [-.58 + .55, .093, .03] },
      { t: 'PDC bit', p: [.5, .095, .035] },
      { t: 'bent motor', p: [-1.46 + .55, .09, .03] },
      { t: 'gamma trace along the well', p: [-.9, TRY + .05, TR.z] },
    ],
    'gamma-pick': [
      { t: 'Bi-214 peak, 1.764 MeV', p: [SP.x0 + .15 + (SP.x1 - SP.x0 - .25) * .62, SP.y0 + .52, SP.z] },
      { t: 'televiewer: vein dip, azimuth', p: [wallX(VW, PI * .5) + .05, tvY(PI * .5), TV.z] },
      { t: 'fission neutron: direct U check', p: [1.3 - 1.65, .05, .04] },
      { t: 'logged width ≥0.45 m', p: [...vp(VW + .02, .66, ZO)] },
    ],
    'slip-window': [
      { t: 'σ1', p: [1.45, H + .75, -.55] },
      { t: 'σ3', p: [L + .5, .45, -.55] },
      { t: 'slip tendency', p: dw(BG.x + BG.w / 2, BG.y1 - .1) },
      { t: 'cohesion: cement in the vein', p: [...vp(VW * .5, -.75, ZO)] },
    ],
    'packers': [
      { t: 'open hole 216 mm (8-1/2 in)', p: [-.3, -RB - .005, .075] },
      { t: 'liner 114-140 mm (4.5-5.5 in)', p: [-.33, RL * .7, RL * .7] },
      { t: 'packer', p: [-.77, .0, RB] },
      { t: 'packer', p: [.77, .0, RB] },
      { t: 'sleeve, open', p: [.25, .0, .075] },
    ],
    'acid': [
      { t: 'HCl ≤3%', p: [...vp(0, .25, ZO)] },
      { t: 'calcite dissolves', p: [...vp(.12, -.38, .01)] },
      { t: 'quartz, feldspar: >10^8× slower', p: [-.62, .3, ZO] },
      { t: 'pulse tool', p: [0, .0, .075] },
    ],
    'pressure': [
      { t: 'bottom-hole pressure ~9 MPa', p: [ppX(.5), ppY(9), PP.z] },
      { t: 'σ3 ~10 MPa at 600 m', p: [ppX(.03), ppY(10.45), PP.z] },
      { t: 'pore pressure ~6 MPa', p: [ppX(.42), ppY(5.55), PP.z] },
      { t: 'hard stop below σ3', p: [ppX(.03), ppY(9.5), PP.z] },
      { t: 'water', p: [...vp(0, -.55, ZO)] },
    ],
    'hydroshear': [
      { t: 'slip ~1 mm (Grimsel analogue)', p: bubAt(-.3, .55) },
      { t: 'aperture ~0.2 mm (design)', p: bubAt(.25, asp(.25) + .02) },
      { t: 'microseismic events, vein plane', p: [...vp(0, 1.9, -2.4)] },
      { t: 'patch goal 100-200 m, unmeasured', p: [...vp(0, 2.7, -1.6)] },
    ],
  };

  // ---------------------------------------------------------------- update
  // engraving on pipe-like parts runs along (or across) the well axis on screen
  const axisAng = {};
  for (const [k, sh] of Object.entries(shots)) {
    const cam = new THREE.PerspectiveCamera(sh.fov || 40, 1.6, .02, 60);
    cam.position.set(...sh.pos); cam.lookAt(...sh.tgt); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const a = new THREE.Vector3(...sh.tgt).project(cam), b = new THREE.Vector3(sh.tgt[0] + .3, sh.tgt[1], sh.tgt[2]).project(cam);
    axisAng[k] = Math.atan2(b.y - a.y, (b.x - a.x) * 1.6) * 180 / PI;
  }
  const ORDER = ['steer', 'gamma-pick', 'slip-window', 'packers', 'acid', 'pressure', 'hydroshear'];
  function update(stop, t, time) {
    const idx = ORDER.indexOf(stop);
    const ang = axisAng[stop] ?? 0;
    for (const m of [M.steel, M.steelDark]) m.uniforms.uAngle.value = ang;
    M.steelX.uniforms.uAngle.value = ang + 90;
    // --- visibility by stage
    bha.visible = stop === 'steer';
    tool.visible = stop === 'gamma-pick';
    for (const o of [cardTV, cardSP, tvFrame, tvInk, tvThin, tvAcc, tvTex, spInk, spAx, spAcc, ringAcc, dimW, pulse]) o.visible = stop === 'gamma-pick';
    for (const o of [gamTrace, gamTraceAcc, gamAxis, gamLead, readInk, readAcc, track]) o.visible = stop === 'steer';
    stress.visible = stop === 'slip-window';
    for (const o of hangObjs) o.visible = stop !== 'hydroshear';
    liner.visible = idx >= 3;
    shear.visible = stop === 'hydroshear';
    for (const o of [cardPP, ppAx, ppS3, ppPore, ppStair, ppBand, ppPen]) o.visible = stop === 'pressure';
    ripples.visible = stop === 'acid';
    boreDim.visible = stop === 'packers';
    const bitX = -1.05 + 1.6 * ease(0, .8, t);
    setPlug(stop === 'steer' ? bitX + .04 : 99);

    // --- carbonate crystals: dissolved by the acid front
    const acidR = stop === 'acid' ? 1.25 * ease(.22, 1, t) : idx > 4 ? 9 : -1;
    setGrains(c => {
      if (c.plug) return stop === 'steer' && c.minX > plugX ? .9 : 0;
      if (stop === 'hydroshear' && c.cs > 0) return 0;
      if (acidR < 0) return .9;
      const k = clamp((acidR - c.d + .06) / .18, 0, 1);
      return .9 - .38 * k;
    });

    // --- steer
    if (stop === 'steer') {
      bha.position.x = bitX;
      bitSpin.rotation.x = -time * 3.2;
      const senX = bitX - .58;
      const pts = [];
      const z = TR.z + .001;
      for (let x = -L + .05; x <= senX; x += .01) pts.push([x, TRY + TRH * (gam(x) - .04), z]);
      if (pts.length < 2) pts.push([-L + .05, TRY, z], [-L + .06, TRY, z]);
      track.scale.x = senX + .04 + L; track.position.x = (senX + .04 - L) / 2;
      setLine(gamTrace, poly(pts));
      const acc = pts.filter(p => Math.abs(sOf(p[0], 0)) < VW + .02);
      setLine(gamTraceAcc, acc.length > 1 ? poly(acc) : []);
      const ax = [-L + .05, TRY, z, senX, TRY, z];
      for (let x = -2; x <= senX; x += .25) ax.push(x, TR.y0, z, x, TR.y0 + .02, z);
      setLine(gamAxis, ax);
      const last = pts[pts.length - 1];
      setLine(gamLead, [senX, .1, .07, senX, last[1], z]);
      // four azimuthal readouts flicker
      const ri = [], ra = [];
      for (let k = 0; k < 4; k++) {
        const a = k * PI / 2, y = .095 * Math.cos(a), z = .095 * Math.sin(a);
        const v = gam(senX, y * 3) * (.85 + .15 * Math.sin(time * 23 + k * 2.1));
        const len = .02 + .2 * v;
        const seg = [senX, y, z, senX, y + len * Math.cos(a), z + len * Math.sin(a)];
        (v > .2 ? ra : ri).push(...seg);
      }
      setLine(readInk, ri); setLine(readAcc, ra);
    }

    // --- gamma-pick
    if (stop === 'gamma-pick') {
      const fx0 = -.75 + 1.85 * ease(0, .8, t);
      tool.position.x = fx0;
      const head = fx0 - .2, det = fx0 - 1.08, pfn = fx0 - 1.65;
      // strip frame and content up to the televiewer head
      setLine(tvFrame, poly([[TV.x0, TV.y0, TV.z + .001], [TV.x1, TV.y0, TV.z + .001], [TV.x1, TV.y1, TV.z + .001], [TV.x0, TV.y1, TV.z + .001]], true));
      const clipX = pts => { const out = []; let cur = []; for (const p of pts) { if (p[0] < head && p[0] > TV.x0) cur.push(p); else { if (cur.length > 1) out.push(...poly(cur)); cur = []; } } if (cur.length > 1) out.push(...poly(cur)); return out; };
      const vein = tvLines.vein.flatMap(clipX), haloL = tvLines.halo.flatMap(clipX), fol = tvLines.fol.flatMap(clipX);
      setLine(tvInk, vein); setLine(tvThin, [...haloL, ...fol]);
      // vein texture between the walls: short dark strokes (the bright/dark image of the fill)
      const tex = [];
      for (let i = 0; i < 40; i++) {
        const th = 2 * PI * (i + .5) / 40;
        const xa = wallX(-VW, th), xb = wallX(VW, th);
        for (let x = xa + .012; x < Math.min(xb - .008, head); x += .014 + .01 * ((i * 7 + x * 300) % 1)) tex.push(x, tvY(th), TV.z + .001, x + .007, tvY(th), TV.z + .001);
      }
      setLine(tvTex, tex);
      // spectrum: schematic continuum + K, U (Bi-214) and Th windows; U peak grows at the vein
      const U = clamp((gam(det) - .07) / .4, 0, 1);
      const ex = e => SP.x0 + .12 + (SP.x1 - SP.x0 - .2) * e / 2.85;
      const ey = c => SP.y0 + .08 + (SP.y1 - SP.y0 - .16) * c;
      const peak = (e, e0, w, h) => h * Math.exp(-(((e - e0) / w) ** 2));
      const spec = [], accP = [];
      for (let e = .1; e <= 2.8; e += .01) {
        const c = .55 * Math.exp(-e * 1.6) + .06 + peak(e, .609, .035, .1 + .25 * U) + peak(e, 1.12, .04, .04 + .1 * U) + peak(e, 1.46, .045, .17) + peak(e, 2.614, .05, .07);
        spec.push([ex(e), ey(c), SP.z + .001]);
      }
      setLine(spInk, poly(spec));
      const e0 = 1.764, h = .06 + .6 * U;
      for (let e = 1.66; e <= 1.87; e += .005) accP.push([ex(e), ey(.55 * Math.exp(-e * 1.6) + .06 + peak(e, e0, .042, h)), SP.z + .0015]);
      setLine(spAcc, poly(accP));
      setLine(spAx, [ex(0), ey(0), SP.z + .001, ex(2.85), ey(0), SP.z + .001, ex(0), ey(0), SP.z + .001, ex(0), ey(1), SP.z + .001,
        ex(e0), ey(0), SP.z + .001, ex(e0), ey(-.06), SP.z + .001, ex(2.85), ey(0), SP.z + .001, ex(2.8), ey(.03), SP.z + .001, ex(2.85), ey(0), SP.z + .001, ex(2.8), ey(-.03), SP.z + .001,
        ex(0), ey(1), SP.z + .001, ex(-.03), ey(.95), SP.z + .001, ex(0), ey(1), SP.z + .001, ex(.03), ey(.95), SP.z + .001]);
      // vein interval ringed: on the strip and around the crossing on the section
      const ringF = ease(.72, .95, t);
      const loop = [], loopS = [];
      for (let i = 0; i <= 80; i++) {
        const a = 2 * PI * i / 80 + .6;
        const s = .36 * Math.cos(a), u = .44 * Math.sin(a) * (1 + .04 * Math.sin(a * 3));
        loop.push(vp(s, u, .03 + .01 * Math.sin(a)));
        const xm = xAt(0, 0);
        loopS.push([xm + .36 * Math.cos(a) * 1.05, (TV.y0 + TV.y1) / 2 + (TV.y1 - TV.y0) * .58 * Math.sin(a), TV.z + .002]);
      }
      const r1 = partial(loop, ringF), r2 = partial(loopS, ringF);
      setLine(ringAcc, [...(r1.length > 1 ? poly(r1) : []), ...(r2.length > 1 ? poly(r2) : [])]);
      // logged width dimension
      const dw = [];
      if (t > .8) {
        const k = ease(.8, .9, t), u = .66;
        dw.push(...vp(-VW, u, ZO), ...vp(-VW + 2 * VW * k, u, ZO));
        for (const s of [-VW, VW]) dw.push(...vp(s, u - .07, ZO), ...vp(s, u + .07, ZO));
        if (k > .99) for (const [s, d] of [[-VW, 1], [VW, -1]]) dw.push(...vp(s, u, ZO), ...vp(s + d * .04, u + .018, ZO), ...vp(s, u, ZO), ...vp(s + d * .04, u - .018, ZO));
      }
      setLine(dimW, dw);
      // fission-neutron pulse rings at the PFN section when it is near the vein
      const pr = [];
      const near = Math.exp(-(((sOf(pfn, 0)) / .5) ** 2));
      if (near > .05) for (let k = 0; k < 3; k++) {
        const ph = ((time * .9 + k / 3) % 1), rad = .06 + .22 * ph; const pts = [];
        for (let i = 0; i <= 40; i++) { const a = 2 * PI * i / 40; pts.push([pfn + .2 * 0, rad * Math.cos(a), .0 + rad * Math.sin(a) + .001]); }
        if (1 - ph > .2) pr.push(...poly(pts));
      }
      setLine(pulse, pr);
    }

    // --- slip window
    if (stop === 'slip-window') {
      const ar = ease(0, .18, t);
      for (const a of arrows) {
        a.m.scale.setScalar(.001 + ar);
        const d = new THREE.Vector3(...a.dir).normalize();
        a.m.position.set(a.from[0] - d.x * (1 - ar) * .3, a.from[1] - d.y * (1 - ar) * .3, a.from[2] - d.z * (1 - ar) * .3);
      }
      const dipNow = (15 + 55 * ease(.12, .5, t)) * PI / 180; // trial plane sweeps to the vein's 70 deg
      const ang = PI - dipNow, end = [PC[0] + (PR + .1) * Math.cos(ang), PC[1] + (PR + .1) * Math.sin(ang), DZ];
      const st = [PC[0] - .1 * Math.cos(ang), PC[1] - .1 * Math.sin(ang), DZ];
      const inWin = dipNow > 50 * PI / 180;
      setLine(trialDash, inWin ? [] : [...st, ...end]);
      setLine(trialSolid, inWin ? [...st, ...end] : []);
      const lvl = tendency(dipNow) / tMax * .78;
      const bf = [];
      for (let y = BG.y0 + .012; y < BG.y0 + (BG.y1 - BG.y0) * lvl; y += .016) bf.push(BG.x - BG.w / 2, y, DZ, BG.x + BG.w / 2, y, DZ);
      setLine(barFill, bf);
      const cem = 1 - ease(.56, .8, t);
      const thY = BG.y0 + (BG.y1 - BG.y0) * (.62 + .34 * cem);
      setLine(thrCem, [BG.x - BG.w / 2 - .05, thY, DZ, BG.x + BG.w / 2 + .05, thY, DZ]);
      const fy = BG.y0 + (BG.y1 - BG.y0) * .62;
      setLine(thrFric, [BG.x - BG.w / 2 - .035, fy, DZ, BG.x + BG.w / 2 + .035, fy, DZ]);
      // cement bridges: stitches across the vein, removed as cohesion goes
      const sti = [];
      const nSt = Math.round(14 * cem);
      for (let i = 0; i < nSt; i++) {
        const u = -1.08 + i * (2.16 / 13);
        if (Math.abs(u * SD) < RB + .06) continue;
        for (let k = -2; k < 2; k++) sti.push(...vp(VW * k / 2, u + (k % 2 ? .03 : -.03), ZO), ...vp(VW * (k + 1) / 2, u + (k % 2 ? -.03 : .03), ZO));
      }
      setLine(stitches, sti);
      // shear sense once the cement is gone: hanging wall (right) down-dip, footwall up-dip
      const sa = [];
      const k = ease(.8, .95, t);
      if (k > 0) for (const [s, dirn] of [[VW + .07, -1], [-VW - .07, 1]]) for (const u0 of [.62, -.62]) {
        const a = vp(s, u0 - dirn * .2 * k, ZO), b = vp(s, u0 + dirn * .2 * k, ZO), hd = vp(s + (s > 0 ? .05 : -.05), u0 + dirn * .2 * k - dirn * .08, ZO);
        sa.push(...a, ...b, ...b, ...hd);
      }
      setLine(shearArr, sa);
    }

    // --- packers & sleeve
    if (idx >= 3) {
      const inf = stop === 'packers' ? ease(.08, .55, t) : 1;
      setPackers(inf);
      const op = stop === 'packers' ? ease(.62, .9, t) : 1;
      sleeve.position.x = .22 * op;
      const gr = [];
      for (const x of [-.06, 0, .06]) { const xx = x + .22 * op; const pts = []; for (let j = 0; j <= 40; j++) { const a = 2 * PI * j / 40; pts.push([xx, .0755 * Math.cos(a), .0755 * Math.sin(a)]); } gr.push(...poly(pts)); }
      setLine(sleeveGroove, gr);
    }
    // --- annulus fluid & vein patches
    annulus.visible = (stop === 'acid' && t > .22) || idx >= 5;
    annulus.material = stop === 'acid' ? M.acid : M.water;
    if (stop === 'acid') setPatches(acidR, M.acid);
    else if (stop === 'pressure') setPatches(1.4 * ease(.0, .75, t), M.water, true);
        else setPatches(0, M.acid);
    if (stop === 'acid') {
      const rp = [];
      for (let k = 0; k < 3; k++) {
        const f = clamp(t / .3 - k * .22, 0, 1); if (f <= 0 || f >= 1) continue;
        const rad = .09 + .55 * f; const pts = [];
        for (let i = 0; i <= 64; i++) { const a = 2 * PI * i / 64; pts.push([rad * Math.cos(a) * 1.0, rad * Math.sin(a), .004]); }
        rp.push(...poly(pts));
      }
      setLine(ripples, rp);
    }
    // --- pressure plot
    if (stop === 'pressure') {
      const z = PP.z + .001;
      setLine(ppAx, [ppX(0), ppY(4), z, ppX(1.03), ppY(4), z, ppX(0), ppY(4), z, ppX(0), ppY(11.3), z,
        ppX(1.03), ppY(4), z, ppX(1), ppY(4.15), z, ppX(1.03), ppY(4), z, ppX(1), ppY(3.85), z,
        ppX(0), ppY(11.3), z, ppX(-.014), ppY(11), z, ppX(0), ppY(11.3), z, ppX(.014), ppY(11), z]);
      setLine(ppS3, [ppX(0), ppY(10), z, ppX(1), ppY(10), z]);
      setLine(ppPore, [ppX(0), ppY(6), z, ppX(1), ppY(6), z]);
      const band = [];
      for (let f = .02; f < 1; f += .025) band.push(ppX(f), ppY(9.12), z, ppX(f + .02), ppY(9.88), z);
      setLine(ppBand, band);
      const st = partial(stairPts, ease(.05, .95, t));
      setLine(ppStair, st.length > 1 ? poly(st) : []);
      const p = st[st.length - 1];
      setLine(ppPen, p ? [p[0] - .02, p[1], z, p[0] + .02, p[1], z, p[0], p[1] - .02, z, p[0], p[1] + .02, z] : []);
    }
    // --- hydroshear
    if (stop === 'hydroshear') {
      const d = .17 * ease(.05, .45, t);
      bubState(d);
      const grow = .1 + .9 * ease(.22, .95, t);
      const out = [], fill = [];
      for (let i = 0; i <= 90; i++) {
        const phi = PI * i / 90, k = grow * patchR(phi);
        out.push(vp(.005, PRU * k * Math.cos(phi), -PRZ * k * Math.sin(phi)));
      }
      setLine(patchOut, poly(out));
      for (let u = -PRU * grow; u <= PRU * grow; u += .15) {
        const f = 1 - (u / (PRU * grow * 1.0)) ** 2; if (f <= 0) continue;
        fill.push(...vp(.004, u, -.01), ...vp(.004, u, -PRZ * grow * Math.sqrt(f) * .97));
      }
      setLine(patchFill, fill);
      // opened mid-plane on the section and the top face
      const reach = Math.min(PRU * grow, H / SD);
      const ma = [];
      for (const sg of [1, -1]) { const u0 = (RB + .003) / SD; if (reach > u0) ma.push(...vp(0, sg * u0, ZO + .0005), ...vp(0, sg * reach, ZO + .0005)); }
      if (PRU * grow > H / SD) {
        const f = 1 - ((H / SD) / (PRU * grow)) ** 2; const zz = Math.min(DEP, PRZ * grow * Math.sqrt(Math.max(f, 0)));
        ma.push(xAt(0, H), H + .004, 0, xAt(0, H), H + .004, -zz);
      }
      setLine(midAcc, ma);
      // microseismic events
      evts.forEach((e, i) => {
        const age = grow - e.e;
        let s = 0;
        if (age > 0) { const flash = Math.exp(-age * 14); s = e.sz * (1 + 1.6 * flash) * (.85 + .25 * Math.max(0, Math.sin(time * 3 + e.ph)) ** 8); }
        tmpS.set(s + 1e-5, s + 1e-5, s + 1e-5);
        tmpM.compose(tmpP.set(...e.P), evQ, tmpS); evMesh.setMatrixAt(i, tmpM);
      });
      evMesh.instanceMatrix.needsUpdate = true;
      // small slip arrows beside the detail spot on the section
      const k = ease(.05, .45, t), sa = [];
      if (k > 0) for (const [s, dirn] of [[.06, -1], [-.06, 1]]) {
        const u0 = .3, a = vp(s, u0, ZO), b = vp(s, u0 + dirn * .16 * k, ZO), hd = vp(s + (s > 0 ? .03 : -.03), u0 + dirn * .16 * k - dirn * .05, ZO);
        sa.push(...a, ...b, ...b, ...hd);
      }
      setLine(faceShear, sa);
    }
  }

  return { group: g, near: .02, far: 60, shots, anchors, update };
}
