// micro: the scale dive. A millimetre-scale cutaway of the reopened vein channel.
// Units: 1 unit = 1 mm. Flow runs along +x. The lower wall is cut at z = 0 (front
// section face); the upper wall is cut further back at z = ZU so the channel floor,
// with its pitchblende, calcite and pyrite lining, is exposed to the camera.
// Molecule glyphs are symbolic (not to scale); one detail inset shows a uranyl
// dicarbonate complex as a ball-and-stick model with angstrom-true geometry.
import { Ink } from '../engine.js';

export default function build(ink, THREE) {
  const g = new THREE.Group();
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

  // ---------- deterministic randomness ----------
  function rngFrom(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rnd = rngFrom(20261218);
  const R = (a, b) => a + (b - a) * rnd();
  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  const fract = x => x - Math.floor(x);

  // ---------- field geometry ----------
  const X0 = -3.2, X1 = 3.2;      // field length along flow (mm)
  const ZB = -3.0;                // back of block
  const ZU = -1.35;               // front cut of the upper wall
  const YL = -1.15, YU = 1.05;     // bottom of lower wall, top of upper wall
  const AP = 0.22;                // mean mechanical aperture of the reopened channel (design class ~0.2 mm)

  // rough lower channel surface, matched upper surface offset by a small shear slip
  // value-noise fbm for natural roughness (deterministic)
  function hash2(i, j) { let h = (i * 374761393 + j * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vnoise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
  }
  function fbm(x, y, oct) { let s = 0, a = .5, f = 1; for (let o = 0; o < oct; o++) { s += a * vnoise(x * f + o * 17.3, y * f - o * 9.1); f *= 2.03; a *= .5; } return s; }
  // rough lower channel surface; anisotropic (stretched along slip = x) like a sheared fracture,
  // with faint slickenline grooves parallel to slip
  function surf(x, z) {
    return 0.09 * Math.sin(0.62 * x + 0.4) + 0.02 * Math.sin(1.7 * z + 0.5) +
      0.085 * fbm(x * 1.1, z * 2.2, 4) +
      0.004 * Math.sin(z * 55 + 3 * vnoise(x * 2, z * 4));
  }
  const SLIP = 0.16;
  const upper = (x, z) => surf(x - SLIP, z) + AP;

  // ---------- small geometry helpers ----------
  function mergeGeoms(list) {
    let nv = 0, ni = 0;
    for (const gg of list) { nv += gg.attributes.position.count; ni += gg.index ? gg.index.count : gg.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = new Uint32Array(ni);
    let ov = 0, oi = 0;
    for (const gg of list) {
      const p = gg.attributes.position, n = gg.attributes.normal;
      pos.set(p.array, ov * 3); nor.set(n.array, ov * 3);
      if (gg.index) { for (let i = 0; i < gg.index.count; i++) idx[oi + i] = gg.index.array[i] + ov; oi += gg.index.count; }
      else { for (let i = 0; i < p.count; i++) idx[oi + i] = i + ov; oi += p.count; }
      ov += p.count;
    }
    const m = new THREE.BufferGeometry();
    m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    m.setIndex(new THREE.BufferAttribute(idx, 1));
    return m;
  }
  // cylinder between two points
  function stick(a, b, r, seg = 10) {
    const d = new THREE.Vector3().subVectors(b, a), L = d.length();
    const c = new THREE.CylinderGeometry(r, r, L, seg, 1, true);
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.clone().normalize());
    c.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), q, V3(1, 1, 1)));
    return c;
  }
  function ball(p, r, w = 16, h = 12) { const s = new THREE.SphereGeometry(r, w, h); s.translate(p.x, p.y, p.z); return s; }

  // displaced box: one face follows fn(x,z)
  function wallBlock(x0, x1, y0, y1, z0, z1, which, fn, sx, sz) {
    const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0, sx, 1, sz);
    geo.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (which === 'top' && Math.abs(y - y1) < 1e-6) p.setY(i, fn(x, z));
      if (which === 'bottom' && Math.abs(y - y0) < 1e-6) p.setY(i, fn(x, z));
    }
    geo.computeVertexNormals();
    return geo;
  }

  // ---------- materials ----------
  const M = {
    rockTop: ink.mat({ pattern: 'stipple', tone: .02, shade: .3, scale: 1 }),
    rockSide: ink.mat({ pattern: 'stipple', tone: .16, shade: .5 }),
    floor: ink.mat({ pattern: 'stipple', tone: .05, shade: .75, scale: .9 }),
    roof: ink.mat({ pattern: 'stipple', tone: .35, shade: .4, fill: 'acc', fillMix: .55 }),
    face: ink.mat({ pattern: 'none', tone: 0, shade: 0 }),
    pitch: ink.mat({ fill: 'ink', tone: .2, shade: .4, rim: .4 }),
    pyrite: ink.mat({ pattern: 'engrave', tone: .32, shade: .55, angle: 0 }),
    calcite: ink.mat({ pattern: 'engrave', tone: .04, shade: .5, angle: 62 }),
    pyriteSec: ink.mat({ pattern: 'hatch', tone: .55, shade: 0, angle: 45 }),
    paper: ink.mat({ pattern: 'none', tone: 0, shade: 0 }),
    oBall: ink.mat({ pattern: 'hatch', tone: .0, shade: .7, angle: 135 }),
    cBall: ink.mat({ fill: 'ink', tone: .3, shade: .3 }),
    uBall: ink.mat({ fill: 'acc', tone: .0, shade: .5, angle: 135 }),
    uBallSmall: ink.mat({ fill: 'acc', pattern: 'flat', tone: 0, shade: .12 }),
    bond: ink.mat({ pattern: 'engrave', tone: .25, shade: .4, angle: 90 }),
    hBall: ink.mat({ pattern: 'none', tone: 0, shade: 0 }),
    rn: ink.mat({ pattern: 'flat', tone: .92, shade: 0 }),
    tracer: ink.mat({ pattern: 'hatch', tone: .78, shade: .25, angle: 20, side: THREE.DoubleSide }),
  };

  // ---------- rock blocks ----------
  // material order for BoxGeometry groups: +x, -x, +y, -y, +z, -z
  const lowerGeo = wallBlock(X0, X1, YL, 0, ZB, 0, 'top', surf, 220, 110);
  const lower = new THREE.Mesh(lowerGeo, [M.rockSide, M.rockSide, M.floor, M.rockSide, M.face, M.rockSide]);
  g.add(lower);
  const upperGeo = wallBlock(X0, X1, 0, YU, ZB, ZU, 'bottom', upper, 220, 50);
  const upperW = new THREE.Mesh(upperGeo, [M.rockSide, M.rockSide, M.rockTop, M.roof, M.face, M.rockSide]);
  g.add(upperW);

  // ---------- section-face mosaic (thin-section line art) ----------
  // Voronoi cells by half-plane clipping (small n, simple and deterministic)
  function clipPoly(poly, nx, ny, c) { // keep n.p <= c
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const da = nx * a[0] + ny * a[1] - c, db = nx * b[0] + ny * b[1] - c;
      if (da <= 0) out.push(a);
      if ((da <= 0) !== (db <= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    return out;
  }
  function voronoi(seeds, box) {
    return seeds.map((s, i) => {
      let poly = [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]];
      for (let j = 0; j < seeds.length && poly.length; j++) {
        if (j === i) continue;
        const o = seeds[j], nx = o[0] - s[0], ny = o[1] - s[1];
        if (nx * nx + ny * ny > 1.6) continue; // far seeds cannot bound this cell
        const c = (nx * (o[0] + s[0]) + ny * (o[1] + s[1])) / 2;
        poly = clipPoly(poly, nx, ny, c);
      }
      return poly;
    });
  }
  // clip a segment to a predicate by sampling, emit pairs (2D -> 3D via map)
  function clipSeg(a, b, inside, out, map, step = .008) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.max(1, Math.ceil(L / step));
    let start = null, last = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (inside(p[0], p[1])) { if (!start) start = p; last = p; }
      else if (start) { if (last !== start) out.push(...map(start), ...map(last)); start = null; }
    }
    if (start && last !== start) out.push(...map(start), ...map(last));
  }
  // parallel lines through a convex polygon
  function hatchPoly(poly, ang, sp, offs, inside, out, map, jitter = 0) {
    const dx = Math.cos(ang), dy = Math.sin(ang), nx = -dy, ny = dx;
    let mn = 1e9, mx = -1e9;
    for (const p of poly) { const d = p[0] * nx + p[1] * ny; mn = Math.min(mn, d); mx = Math.max(mx, d); }
    for (let d = Math.ceil((mn - offs) / sp) * sp + offs; d < mx; d += sp) {
      // intersect line {p.n = d} with polygon
      const pts = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const da = a[0] * nx + a[1] * ny - d, db = b[0] * nx + b[1] * ny - d;
        if ((da < 0) !== (db < 0)) { const t = da / (da - db); pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      }
      if (pts.length < 2) continue;
      let [p, q] = pts;
      if (jitter) { // twin lamellae / cleavage traces rarely run full length
        const t0 = rnd() * jitter, t1 = 1 - rnd() * jitter;
        const P = [p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0], Q = [p[0] + (q[0] - p[0]) * t1, p[1] + (q[1] - p[1]) * t1];
        p = P; q = Q;
      }
      clipSeg(p, q, inside, out, map);
    }
  }
  const shrink = (poly, k) => { // pull polygon toward its centroid (for inner offsets)
    let cx = 0, cy = 0; for (const p of poly) { cx += p[0]; cy += p[1]; } cx /= poly.length; cy /= poly.length;
    return poly.map(p => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k]);
  };

  const faceLines = { grain: [], fine: [], cleave: [], paper: [] };
  const faceFills = { pyr: [], pitch: [] };

  // ---- lower wall section at z = 0
  function buildFace(opts) {
    const { z, yA, yB, edge, side } = opts; // side: +1 channel above (lower wall), -1 channel below (upper wall)
    const map = p => [p[0], p[1], z + .004];
    const insideF = (x, y) => x > X0 + .002 && x < X1 - .002 && (side > 0 ? (y < edge(x) - .004 && y > yA + .002) : (y > edge(x) + .004 && y < yB - .002));
    const dist = (x, y) => side > 0 ? edge(x) - y : y - edge(x); // depth into wall from channel
    // seeds: coarse vein-fill crystals near the channel, finer host-rock grains away
    // foliation: grains elongated along a direction ~18 deg from the vein (gneiss host), vein crystals less so
    const th = opts.fol ?? .3, cs = Math.cos(th), sn = Math.sin(th), K = .58;
    const fwd = p => [(cs * p[0] + sn * p[1]) * K, -sn * p[0] + cs * p[1]];
    const inv = q => { const u = q[0] / K, v = q[1]; return [cs * u - sn * v, sn * u + cs * v]; };
    const seeds = [];
    let tries = 0;
    while (seeds.length < 420 && tries++ < 30000) {
      const x = R(X0, X1), y = R(yA, yB);
      const d = dist(x, y);
      if (d < -.05) continue;
      const vein = d < opts.vein;
      const minD = vein ? R(.2, .34) : R(.09, .2);
      const q = fwd([x, y]);
      if (seeds.some(s => Math.hypot(s.q[0] - q[0], s.q[1] - q[1]) < minD * (vein ? .8 : .62))) continue;
      seeds.push({ p: [x, y], q });
    }
    const boxQ = [[X0, yA], [X1, yA], [X1, yB], [X0, yB]].map(fwd);
    const cellsQ = seeds.map((s, i) => {
      let poly = boxQ;
      for (let j = 0; j < seeds.length && poly.length; j++) {
        if (j === i) continue;
        const o = seeds[j].q, nx = o[0] - s.q[0], ny = o[1] - s.q[1];
        if (nx * nx + ny * ny > 1.0) continue;
        poly = clipPoly(poly, nx, ny, (nx * (o[0] + s.q[0]) + ny * (o[1] + s.q[1])) / 2);
      }
      return poly;
    });
    const cells = cellsQ.map(poly => poly.map(inv));
    seeds.forEach((s, i) => { seeds[i] = s.p; });
    cells.forEach((poly, i) => {
      if (poly.length < 3) return;
      const [sx, sy] = seeds[i];
      const d = dist(sx, sy);
      // grain boundaries
      for (let k = 0; k < poly.length; k++) clipSeg(poly[k], poly[(k + 1) % poly.length], insideF, faceLines.grain, map);
      const inner = shrink(poly, .86);
      if (d < opts.vein) {
        // vein fill: calcite with two rhombohedral cleavage sets (~75 deg apart)
        const a = R(0, Math.PI);
        hatchPoly(inner, a, .07, R(0, .05), insideF, faceLines.cleave, map, .2);
        if (rnd() < .7) hatchPoly(shrink(poly, .7), a + 1.31, .1, R(0, .07), insideF, faceLines.fine, map, .35);
        opts.calciteAt?.push([sx, sy]);
      } else {
        const r = rnd();
        if (r < .38) { // feldspar: polysynthetic twin lamellae
          hatchPoly(inner, R(0, Math.PI), .028, R(0, .03), insideF, faceLines.fine, map, .05);
        } else if (r < .5) { // biotite: tight basal cleavage, dense
          hatchPoly(shrink(poly, .95), R(-.4, .4) + .3, .014, 0, insideF, faceLines.cleave, map, 0);
        } else if (r < .62) { // quartz with a couple of healed microfractures
          const a = R(0, Math.PI), c = [sx, sy];
          clipSeg([c[0] - Math.cos(a) * .3, c[1] - Math.sin(a) * .3], [c[0] + Math.cos(a) * .3, c[1] + Math.sin(a) * .3],
            (x, y) => insideF(x, y) && pointInConvex(inner, x, y), faceLines.fine, map);
        } // else plain quartz
      }
    });
    // vein selvage: a firmer wavy line between vein fill and host rock
    const sel = [];
    for (let x = X0; x <= X1 + 1e-6; x += .02) {
      const y = edge(x) - side * (opts.vein + .06 * Math.sin(3.1 * x + z) + .03 * Math.sin(9 * x));
      sel.push([x, y]);
    }
    for (let k = 0; k < sel.length - 1; k++) clipSeg(sel[k], sel[k + 1], insideF, faceLines.grain, map, .02);
    // the cut edge along the channel
    return { insideF, map };
  }
  function pointInConvex(poly, x, y) {
    let s = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const c = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
      if (c !== 0) { if (s === 0) s = Math.sign(c); else if (Math.sign(c) !== s) return false; }
    }
    return true;
  }

  const lowEdge = x => surf(x, 0);
  const upEdge = x => upper(x, ZU);
  const LF = buildFace({ z: 0, yA: YL, yB: .25, edge: lowEdge, side: 1, vein: .5 });
  const UF = buildFace({ z: ZU, yA: -.1, yB: YU, edge: upEdge, side: -1, vein: .45 });

  // ---- pitchblende in section: botryoidal spherules with colloform growth bands
  // (opaque, drawn solid ink; bands as paper-coloured lines)
  function botryoidSection(z, cx0, cx1, edge, side, n, rr, seedShift = 0) {
    const circles = [];
    for (let i = 0; i < n; i++) {
      const x = R(cx0, cx1), r = R(rr[0], rr[1]);
      const y = edge(x) - side * (r * R(.25, .75) + .02);
      circles.push([x, y, r]);
    }
    circles.sort((a, b) => b[2] - a[2]);
    const fills = [];
    const clampY = (x, y) => side > 0 ? Math.min(y, edge(x) - .003) : Math.max(y, edge(x) + .003);
    circles.forEach(([x, y, r], i) => {
      const seg = 72, pos = [x, clampY(x, y), z + .006], idx = [];
      for (let k = 0; k <= seg; k++) {
        const a = k / seg * Math.PI * 2, px = x + Math.cos(a) * r;
        pos.push(px, clampY(px, y + Math.sin(a) * r), z + .006 + i * 1e-5);
      }
      for (let k = 1; k <= seg; k++) idx.push(0, k, k + 1);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx); geo.computeVertexNormals();
      fills.push(geo);
      // growth bands: concentric, hidden where a later (smaller, on top) spherule covers them
      const later = circles.slice(i + 1);
      const ok = (px, py) => (side > 0 ? py < edge(px) - .006 : py > edge(px) + .006) &&
        !later.some(c => Math.hypot(px - c[0], py - c[1]) < c[2]);
      const map = p => [p[0], p[1], z + .009];
      for (let b = 1; b <= 4; b++) {
        const rb = r * (1 - b * .19 + .03 * Math.sin(b * 7 + i));
        if (rb < .012) break;
        const ring = [];
        for (let k = 0; k <= 60; k++) { const a = k / 60 * Math.PI * 2; ring.push([x + Math.cos(a) * rb, y + Math.sin(a) * rb]); }
        for (let k = 0; k < 60; k++) clipSeg(ring[k], ring[k + 1], ok, faceLines.paper, map, .006);
      }
      // shrinkage crack (syneresis) typical of colloform pitchblende
      if (r > .09) {
        const a = R(0, Math.PI * 2);
        clipSeg([x, y], [x + Math.cos(a) * r * .8, y + Math.sin(a) * r * .8], ok, faceLines.paper, map, .006);
      }
    });
    return { circles, fills };
  }
  const pbLow = botryoidSection(0, -0.85, 0.35, lowEdge, 1, 9, [.06, .17]);
  const pbUp = botryoidSection(ZU, 0.9, 1.9, upEdge, -1, 7, [.05, .14]);
  faceFills.pitch.push(...pbLow.fills, ...pbUp.fills);

  // ---- pyrite in section: euhedral squares (opaque, hatched mid-tone)
  function pyriteSection(z, list, edge, side) {
    for (const [x, d, s, a] of list) {
      const y = edge(x) - side * d;
      const c = Math.cos(a), sn = Math.sin(a);
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + (u * c - v * sn) * s, y + (u * sn + v * c) * s]);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(p => [p[0], p[1], z + .006]), 3));
      geo.setIndex([0, 1, 2, 0, 2, 3]); geo.computeVertexNormals();
      faceFills.pyr.push(geo);
      faceLines.grain.push(...Ink.poly(pts.map(p => [p[0], p[1], z + .009]), true));
    }
  }
  pyriteSection(0, [[1.25, .34, .07, .3], [1.5, .2, .045, .2], [-1.7, .3, .06, -.15], [2.35, .44, .05, .5]], lowEdge, 1);
  pyriteSection(ZU, [[-.6, .3, .06, .1], [-2.2, .22, .05, .4], [2.6, .25, .045, -.3]], upEdge, -1);

  const fillPitch = new THREE.Mesh(mergeGeoms(faceFills.pitch), ink.mat({ fill: 'ink', pattern: 'none', tone: 0, shade: 0 }));
  const fillPyr = new THREE.Mesh(mergeGeoms(faceFills.pyr), M.pyriteSec);
  g.add(fillPitch, fillPyr);
  ink.noOutline(fillPitch); ink.noOutline(fillPyr);

  // cut edges of both faces along the channel (firm line), plus block edges
  const edgeLines = [];
  for (let x = X0; x < X1 - 1e-6; x += .02) {
    edgeLines.push(x, lowEdge(x), .004, x + .02, lowEdge(x + .02), .004);
    edgeLines.push(x, upEdge(x), ZU + .004, x + .02, upEdge(x + .02), ZU + .004);
  }
  g.add(ink.lines(faceLines.grain, { width: .8 }));
  g.add(ink.lines(faceLines.cleave, { width: .45 }));
  g.add(ink.lines(faceLines.fine, { width: .4, opacity: .8 }));
  g.add(ink.lines(faceLines.paper, { width: .7, role: 'paper' }));
  g.add(ink.lines(edgeLines, { width: 1.6 }));

  // the open channel in section: the water-filled gap between the walls, drawn in accent
  function fluidBand(z, top, opacity) {
    const pos = [], idx = [];
    let n = 0;
    for (let x = X0; x <= X1 + 1e-6; x += .02) {
      pos.push(x, surf(x, z) + .003, z + .003, x, top(x) - .003, z + .003);
      if (n) idx.push(2 * n - 2, 2 * n, 2 * n - 1, 2 * n - 1, 2 * n, 2 * n + 1);
      n++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, ink.mat({ pattern: 'none', fill: 'acc', fillMix: .8, opacity, side: THREE.DoubleSide }));
    return ink.noOutline(m);
  }
  g.add(fluidBand(ZU, x => upper(x, ZU), 1));
  // water-in-section convention: short horizontal dashes in the band
  const wl = [];
  for (const f of [.3, .55, .78]) {
    const pts = [];
    for (let x = X0 + .02; x <= X1 - .02; x += .03) pts.push([x, surf(x, ZU) + (upper(x, ZU) - surf(x, ZU)) * f, ZU + .006]);
    wl.push(...Ink.poly(pts));
  }
  const bandFlow = ink.lines(wl, { width: .6, opacity: .75, dashed: true, dash: .05, gap: .11 });
  g.add(bandFlow);
  // phantom line: where the cut-away upper wall would meet the front plane (dash-dot convention)
  const phantom = [];
  for (let x = X0; x < X1 - 1e-6; x += .02) phantom.push(x, upper(x, 0), 0, x + .02, upper(x + .02, 0), 0);
  phantom.push(X0, upper(X0, 0), 0, X0, upper(X0, ZU), ZU, X1, upper(X1, 0), 0, X1, upper(X1, ZU), ZU);
  const phantomL = ink.lines(phantom, { width: .8, dashed: true, dash: .1, gap: .035, opacity: .7 });
  g.add(phantomL);

  // ---------- minerals lining the exposed channel floor (3D) ----------
  // pitchblende: botryoidal crust of overlapping spherules, mostly buried, caps exposed to the flow
  const PB = { cx: -.2, cz: -.62 };
  const pbSph = [];
  {
    let tries = 0;
    while (pbSph.length < 85 && tries++ < 8000) {
      const a = R(0, Math.PI * 2), d = Math.sqrt(rnd());
      const x = PB.cx + Math.cos(a) * d * .78, z = PB.cz + Math.sin(a) * d * .5;
      const r = (.05 + .11 * (1 - d * d)) * R(.75, 1.2);
      if (z > -r * .9 - .02 || z < ZU + .06) continue;
      if (pbSph.some(s => Math.hypot(s.x - x, s.z - z) < (s.r + r) * .42)) continue;
      // grapes near the middle of the crust stand higher: a mound of botryoids
      pbSph.push({ x, z, r, sink: .25 + .45 * d * d + R(-.08, .08), y0: 0 });
    }
  }
  const pbGeo = new THREE.SphereGeometry(1, 28, 18);
  const pbMesh = new THREE.InstancedMesh(pbGeo, M.pitch, pbSph.length);
  g.add(pbMesh);
  // glossy highlights: paper-coloured arcs on each spherule, facing the light (classic ink rendering of black spheres)
  const pbHi = [];
  {
    // highlight centre: halfway between the light and the typical view direction
    const H = V3(-.45, .8, .55).normalize().add(V3(.1, .75, .65).normalize()).normalize();
    const u = new THREE.Vector3().crossVectors(H, V3(0, 1, 0)).normalize(), w = new THREE.Vector3().crossVectors(u, H).normalize();
    const arc = (ang, a0, a1, n) => {
      const o = [];
      const pt = t => H.clone().multiplyScalar(Math.cos(ang)).addScaledVector(u, Math.cos(t) * Math.sin(ang)).addScaledVector(w, Math.sin(t) * Math.sin(ang)).multiplyScalar(1.015);
      for (let k = 0; k < n; k++) {
        const p0 = pt(a0 + (a1 - a0) * k / n), p1 = pt(a0 + (a1 - a0) * (k + 1) / n);
        o.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
      }
      return o;
    };
    // a small closed glint plus a longer reflected crescent on the opposite side
    const pts = [...arc(.22, Math.PI * .9, Math.PI * 1.9, 8), ...arc(.66, Math.PI * .7, Math.PI * 1.2, 12)];
    for (const s of pbSph) {
      const l = ink.lines(pts, { width: 1.5, role: 'paper' });
      g.add(l); pbHi.push(l);
    }
  }
  // colloform rings on the cap tops: small paper arcs drawn as lines on each cap (updated with dissolution)
  // calcite: rhombohedral crystals growing from the floor
  const calcite = [];
  [[1.05, -.45, .17, .6], [1.45, -.95, .13, 2.1], [-1.45, -.35, .14, 1.2], [-1.9, -1.0, .11, .3], [2.2, -.6, .16, 2.7], [.75, -1.15, .1, 1.7], [-2.6, -.6, .12, .9]]
    .forEach(([x, z, s, a]) => calcite.push({ x, z, s, a }));
  // rhombohedron: unit cube sheared along the body diagonal (simple: squash a cube along (1,1,1))
  function rhombGeo() {
    const geo = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    const d = V3(1, 1, 1).normalize();
    const p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = v.dot(d); v.addScaledVector(d, k * .55); // stretch along 3-fold axis -> acute rhomb
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  }
  const rg = rhombGeo();
  const calLines = [];
  for (const c of calcite) {
    const m = new THREE.Mesh(rg, M.calcite);
    const q = new THREE.Quaternion().setFromUnitVectors(V3(1, 1, 1).normalize(), V3(Math.sin(c.a) * .5, 1, Math.cos(c.a) * .4).normalize());
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), c.a));
    m.quaternion.copy(q);
    m.scale.setScalar(c.s);
    const y = surf(c.x, c.z);
    m.position.set(c.x, y + c.s * .3, c.z);
    g.add(m);
    c.mesh = m;
    // cleavage traces engraved on the three upper faces, parallel to rhomb edges
    m.updateMatrixWorld(true);
    const faces = [[0, 1, 2], [1, 2, 0], [2, 0, 1]];
    for (const [ax, u, w] of faces) {
      for (let k = 1; k < 4; k++) {
        const t = -.5 + k / 4;
        const a = [0, 0, 0], b = [0, 0, 0];
        a[ax] = .501; b[ax] = .501; a[u] = t; b[u] = t; a[w] = -.5; b[w] = .5;
        const A = V3(...a), B = V3(...b);
        // apply same stretch as geometry
        const d = V3(1, 1, 1).normalize();
        A.addScaledVector(d, A.dot(d) * .55); B.addScaledVector(d, B.dot(d) * .55);
        A.applyMatrix4(m.matrixWorld); B.applyMatrix4(m.matrixWorld);
        calLines.push(A.x, A.y, A.z, B.x, B.y, B.z);
      }
    }
  }
  g.add(ink.lines(calLines, { width: .5, opacity: .8 }));

  // pyrite: cubes with striations (alternate direction on adjacent faces)
  const pyr = [[.95, -.95, .085, .5], [1.75, -.3, .06, .2], [-1.05, -.95, .075, .9], [-2.3, -.3, .06, .1], [2.7, -1.05, .07, 1.1], [.35, -.18, .045, .4]];
  const pyLines = [];
  for (const [x, z, s, a] of pyr) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(2 * s, 2 * s, 2 * s), M.pyrite);
    m.rotation.set(R(-.25, .25), a, R(-.2, .2));
    m.position.set(x, surf(x, z) + s * .35, z);
    g.add(m);
    m.updateMatrixWorld(true);
    // striations: +x/-x faces run along y, +y/-y along z, +z/-z along x (pyritohedral pattern)
    const n = 5;
    const add = (A, B) => { A.applyMatrix4(m.matrixWorld); B.applyMatrix4(m.matrixWorld); pyLines.push(A.x, A.y, A.z, B.x, B.y, B.z); };
    for (let k = 1; k < n; k++) {
      const t = -s + 2 * s * k / n, e = s * 1.004;
      add(V3(e, -s * .92, t), V3(e, s * .92, t)); add(V3(-e, -s * .92, t), V3(-e, s * .92, t));
      add(V3(t, e, -s * .92), V3(t, e, s * .92));
      add(V3(-s * .92, t, e), V3(s * .92, t, e)); add(V3(-s * .92, t, -e), V3(s * .92, t, -e));
    }
  }
  g.add(ink.lines(pyLines, { width: .5 }));

  // ---------- flow: streamlines over the floor and into the slit ----------
  const pbLift = (x, z) => .085 * Math.exp(-(((x - PB.cx) / .8) ** 2 + ((z - PB.cz) / .5) ** 2));
  const flowY = (x, z, h) => surf(x, z) + h * (AP - .02) + pbLift(x, z) * (1 - h * .6) + .012;
  const flowZ = (x, z0) => z0 + .05 * Math.sin(1.3 * x + z0 * 3);
  const streams = [];
  const sl = [], slAcc = [];
  const zs = [-.12, -.3, -.48, -.66, -.84, -1.02, -1.2];
  for (const z0 of zs) for (const h of [.25, .7]) {
    const pts = [];
    for (let x = X0 + .02; x <= X1 - .02; x += .04) pts.push([x, flowY(x, flowZ(x, z0), h), flowZ(x, z0)]);
    streams.push({ z0, h, pts });
    sl.push(...Ink.poly(pts));
    // downstream of the pitchblende crust the water carries uranium (accent)
    if (Math.abs(z0 - PB.cz) < .45) {
      const p2 = pts.filter(p => p[0] > PB.cx + .1).map(p => [p[0], p[1] + .004, p[2]]);
      slAcc.push(...Ink.poly(p2));
    }
  }
  // streamlines entering the slit under the upper wall (seen through the gap)
  for (const z0 of [-1.45, -1.8]) for (const h of [.35, .7]) {
    const pts = []; for (let x = X0 + .5; x <= X1 - .5; x += .04) pts.push([x, flowY(x, z0, h), z0]);
    sl.push(...Ink.poly(pts));
  }
  const streamL = ink.lines(sl, { width: .7, dashed: true, dash: .07, gap: .06, opacity: .75 });
  const streamAcc = ink.lines(slAcc, { width: 1.6, role: 'acc', dashed: true, dash: .1, gap: .05 });
  g.add(streamL, streamAcc);

  // flow arrows (lines) at the upstream end
  const arrows = [];
  for (const z0 of [-.3, -.84]) {
    const x = X0 + .25, y = flowY(x, z0, .5) + .02;
    arrows.push(x, y, z0, x + .35, y, z0, x + .35, y, z0, x + .27, y + .04, z0, x + .35, y, z0, x + .27, y - .04, z0);
  }
  g.add(ink.lines(arrows, { width: 1.3 }));

  // ---------- glyph particles ----------
  const S_GLY = .018; // glyph unit (mm); glyphs are symbolic, molecules are ~1e-6 mm
  function o2Geo() {
    const a = V3(-.7, 0, 0), b = V3(.7, 0, 0);
    return mergeGeoms([ball(a, .62, 12, 9), ball(b, .62, 12, 9), stick(V3(-.6, .14, 0), V3(.6, .14, 0), .09, 6), stick(V3(-.6, -.14, 0), V3(.6, -.14, 0), .09, 6)]);
  }
  function hco3Geo() { // trigonal planar: C at centre, three O at 120 deg
    const parts = [ball(V3(0, 0, 0), .32, 10, 8)];
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI * 2 / 3 + Math.PI / 2, p = V3(Math.cos(a) * 1.05, Math.sin(a) * 1.05, 0);
      parts.push(ball(p, .45, 10, 8), stick(V3(0, 0, 0), p, .1, 6));
    }
    return mergeGeoms(parts);
  }
  // uranyl dicarbonate glyph: O=U=O axis with two carbonate triangles in the equatorial plane
  function uoGeo(withU) {
    if (withU) return ball(V3(0, 0, 0), .62, 14, 10);
    const parts = [ball(V3(0, 1.45, 0), .42, 10, 8), ball(V3(0, -1.45, 0), .42, 10, 8),
      stick(V3(.13, .5, 0), V3(.13, 1.2, 0), .08, 6), stick(V3(-.13, .5, 0), V3(-.13, 1.2, 0), .08, 6),
      stick(V3(.13, -.5, 0), V3(.13, -1.2, 0), .08, 6), stick(V3(-.13, -.5, 0), V3(-.13, -1.2, 0), .08, 6)];
    for (const phi of [Math.PI * .2, Math.PI]) {
      const c = V3(Math.cos(phi) * 1.7, 0, Math.sin(phi) * 1.7);
      for (let k = 0; k < 3; k++) {
        const a = phi + k * Math.PI * 2 / 3;
        const p = c.clone().add(V3(Math.cos(a) * .75, 0, Math.sin(a) * .75));
        parts.push(ball(p, .3, 8, 6), stick(c, p, .07, 5));
      }
      parts.push(ball(c, .2, 8, 6));
    }
    return mergeGeoms(parts);
  }
  function rnGeo() { // atom glyph: nucleus dot inside an orbital ring (faces the radon camera)
    const t = new THREE.TorusGeometry(1, .1, 6, 28); t.deleteAttribute('uv');
    return mergeGeoms([t, ball(V3(0, 0, 0), .34, 10, 8)]);
  }

  const NO2 = 46, NHC = 46, NUO = 26, NRN = 40;
  const o2M = new THREE.InstancedMesh(o2Geo(), M.oBall, NO2);
  const hcM = new THREE.InstancedMesh(hco3Geo(), M.oBall, NHC);
  const uoU = new THREE.InstancedMesh(uoGeo(true), M.uBallSmall, NUO);
  const uoR = new THREE.InstancedMesh(uoGeo(false), M.oBall, NUO);
  const rnM = new THREE.InstancedMesh(rnGeo(), M.rn, NRN);
  for (const m of [o2M, hcM, uoU, uoR, rnM]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; g.add(m); }

  const mkP = n => Array.from({ length: n }, () => ({
    z0: R(-1.25, -.06), h: R(.12, .9), ph: rnd(), v: R(.22, .34), rx: R(0, 6), ry: R(0, 6), rs: R(-1, 1), s: R(.85, 1.15),
  }));
  const pO2 = mkP(NO2), pHC = mkP(NHC);
  // uranyl glyphs are born on pitchblende caps on the downstream-facing side
  const capPts = pbSph.slice().sort((a, b) => b.r - a.r);
  const pUO = Array.from({ length: NUO }, (_, i) => ({ src: capPts[i % capPts.length], ph: rnd(), v: R(.2, .3), rx: R(0, 6), ry: R(0, 6), rs: R(-1, 1), lane: R(-.12, .12) }));
  // radon atoms emanate from the ore (pitchblende spherules and the section face crust)
  const pRN = Array.from({ length: NRN }, (_, i) => ({ src: pbSph[Math.floor(rnd() * pbSph.length)], ph: rnd(), v: R(.18, .3), lane: R(-.15, .15), wob: R(0, 6) }));

  const dummy = new THREE.Object3D();
  const rnFacing = new THREE.Quaternion();
  const SPAN = X1 - X0 - .1;
  function placeFlow(mesh, P, time, vis, scale) {
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      const x = X0 + .05 + fract(p.ph + time * p.v / SPAN) * SPAN;
      const z = flowZ(x, p.z0);
      dummy.position.set(x, flowY(x, z, p.h), z);
      dummy.rotation.set(p.rx + time * p.rs * .7, p.ry + time * p.rs, 0);
      const edgeFade = smooth(X0, X0 + .3, x) * (1 - smooth(X1 - .3, X1, x));
      const on = smooth(i / P.length - .15, i / P.length, vis);
      dummy.scale.setScalar(S_GLY * scale * p.s * on * edgeFade + 1e-6);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  // detached uranyl: rises off the cap, then is carried downstream
  function placeUranyl(time, vis) {
    const PER = 5.5;
    for (let i = 0; i < NUO; i++) {
      const p = pUO[i], s = p.src;
      const age = fract(time / PER + p.ph) * PER;
      const top = s.y0 + s.r * .55;
      const rise = (1 - Math.exp(-age * 1.6)) * (AP * .55);
      const x = s.x + .03 + age * p.v * smooth(0, 1.2, age);
      const z = s.z + p.lane * smooth(0, 2, age);
      const y = Math.max(top, surf(x, z)) + .015 + rise;
      dummy.position.set(x, y, z);
      dummy.rotation.set(p.rx + time * p.rs * .6, p.ry + time * p.rs * .8, 0);
      const born = smooth(0, .5, age) * (1 - smooth(PER - .8, PER, age)) * (1 - smooth(X1 - .3, X1, x));
      const on = smooth(i / NUO - .2, i / NUO, vis);
      dummy.scale.setScalar(S_GLY * 1.05 * born * on + 1e-6);
      dummy.updateMatrix();
      uoU.setMatrixAt(i, dummy.matrix); uoR.setMatrixAt(i, dummy.matrix);
    }
    uoU.instanceMatrix.needsUpdate = true; uoR.instanceMatrix.needsUpdate = true;
  }
  function placeRadon(time, vis) {
    const PER = 6;
    for (let i = 0; i < NRN; i++) {
      const p = pRN[i], s = p.src;
      const age = fract(time / PER + p.ph) * PER;
      const x = s.x + age * p.v * smooth(0, 1.5, age) + .03 * Math.sin(age * 3 + p.wob);
      const z = s.z + p.lane * age * .5 + .02 * Math.sin(age * 2.3 + p.wob);
      const y = Math.max(s.y0 + s.r * .5, surf(x, z)) + .01 + (1 - Math.exp(-age * 1.1)) * AP * .8 + .012 * Math.sin(age * 4 + p.wob);
      dummy.position.set(x, y, z);
      dummy.quaternion.copy(rnFacing);
      const born = smooth(0, .4, age) * (1 - smooth(PER - .7, PER, age)) * (1 - smooth(X1 - .3, X1, x));
      const on = smooth(i / NRN - .2, i / NRN, vis);
      dummy.scale.setScalar(S_GLY * .75 * born * on + 1e-6);
      dummy.updateMatrix();
      rnM.setMatrixAt(i, dummy.matrix);
    }
    rnM.instanceMatrix.needsUpdate = true;
  }

  // ---------- per-stage tracer ribbon (ink) ----------
  const TR = { z0: -.28, h: .6 };
  const trN = 240;
  const trPos = new Float32Array((trN + 1) * 2 * 3);
  const trIdx = [];
  for (let i = 0; i < trN; i++) { const a = i * 2; trIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const trGeo = new THREE.BufferGeometry();
  trGeo.setAttribute('position', new THREE.BufferAttribute(trPos, 3));
  trGeo.setIndex(trIdx);
  for (let i = 0; i <= trN; i++) {
    const x = X0 + .05 + (X1 - X0 - .1) * i / trN;
    const z = flowZ(x, TR.z0) + .06 * Math.sin(x * 2.2 + 1);
    const y = flowY(x, z, TR.h);
    const tw = x * 4.2; // ribbon twists as it is sheared in the channel
    const w = .04 + .012 * Math.sin(x * 5) + .02 * smooth(X0, X1, x);
    const dy = Math.cos(tw) * w * .45, dz = Math.sin(tw) * w;
    trPos.set([x, y + dy, z + dz, x, y - dy, z - dz], i * 6);
  }
  trGeo.computeVertexNormals();
  const tracer = new THREE.Mesh(trGeo, M.tracer);
  g.add(tracer);

  // ---------- scale bar (on the lower section face) ----------
  const sb = { x: -2.1, y: -.9, z: .012 };
  const sbBack = new THREE.Mesh(new THREE.PlaneGeometry(1.3, .3), M.paper);
  sbBack.position.set(sb.x + .5, sb.y + .04, .008);
  g.add(ink.noOutline(sbBack));
  const sbL = [], sbT = [];
  sbL.push(sb.x, sb.y, sb.z, sb.x + 1, sb.y, sb.z, sb.x, sb.y - .035, sb.z, sb.x + 1, sb.y - .035, sb.z);
  for (let k = 0; k <= 10; k++) {
    const x = sb.x + k / 10, hgt = k % 5 === 0 ? .09 : .045;
    sbL.push(x, sb.y, sb.z, x, sb.y + hgt, sb.z);
  }
  for (let k = 0; k < 10; k += 2) sbT.push(sb.x + k / 10, sb.y - .0175, sb.z, sb.x + (k + 1) / 10, sb.y - .0175, sb.z);
  // cartouche border around the bar
  sbL.push(...Ink.poly([[sb.x - .15, sb.y - .11, sb.z], [sb.x + 1.15, sb.y - .11, sb.z], [sb.x + 1.15, sb.y + .19, sb.z], [sb.x - .15, sb.y + .19, sb.z]], true));
  g.add(ink.lines(sbL, { width: 1 }), ink.lines(sbT, { width: 3.2 }));

  // ---------- detail inset: uranyl dicarbonate, ball-and-stick (angstrom geometry) ----------
  // U=O 1.78 A axial; bidentate carbonate O at 2.45 A from U in the equatorial plane; C-O 1.29 A;
  // fifth equatorial site held by a water molecule (pentagonal bipyramid).
  function uranylModel() {
    const grp = new THREE.Group();
    const A = insORad * .86 / 4.3; // mm per angstrom inside the inset
    const P = (x, y, z) => V3(x * A, y * A, z * A);
    const U = P(0, 0, 0);
    grp.add(new THREE.Mesh(ball(U, .62 * A, 40, 28), M.uBall));
    const oAx = [P(0, 1.78, 0), P(0, -1.78, 0)];
    const oG = [], cG = [], bG = [], hG = [];
    for (const o of oAx) {
      oG.push(ball(o, .42 * A, 28, 20));
      const dir = o.clone().normalize();
      const side = V3(1, 0, 0).multiplyScalar(.13 * A);
      bG.push(stick(dir.clone().multiplyScalar(.5 * A).add(side), o.clone().sub(dir.clone().multiplyScalar(.36 * A)).add(side), .07 * A, 10));
      bG.push(stick(dir.clone().multiplyScalar(.5 * A).sub(side), o.clone().sub(dir.clone().multiplyScalar(.36 * A)).sub(side), .07 * A, 10));
    }
    const eqDir = a => V3(Math.cos(a), 0, Math.sin(a));
    for (const phi of [36 * Math.PI / 180, Math.PI]) {
      const c = eqDir(phi).multiplyScalar(2.83 * A);
      cG.push(ball(c, .3 * A, 24, 16));
      const oD = c.clone().add(eqDir(phi).multiplyScalar(1.29 * A));
      const o1 = c.clone().add(eqDir(phi + Math.PI - Math.PI / 3).multiplyScalar(1.29 * A));
      const o2 = c.clone().add(eqDir(phi + Math.PI + Math.PI / 3).multiplyScalar(1.29 * A));
      for (const o of [oD, o1, o2]) { oG.push(ball(o, .36 * A, 24, 16)); bG.push(stick(c, o, .08 * A, 10)); }
      // second line on the distal C=O to show the delocalised double bond
      bG.push(stick(c.clone().add(V3(0, .14 * A, 0)), oD.clone().add(V3(0, .14 * A, 0)), .05 * A, 8));
      for (const o of [o1, o2]) bG.push(stick(U.clone().add(o.clone().sub(U).multiplyScalar(.25)), o.clone().multiplyScalar(.85), .045 * A, 8));
    }
    // water in the fifth equatorial site
    const wa = 288 * Math.PI / 180, ow = eqDir(wa).multiplyScalar(2.45 * A);
    oG.push(ball(ow, .36 * A, 24, 16));
    bG.push(stick(U.clone().add(ow.clone().multiplyScalar(.25)), ow.clone().multiplyScalar(.85), .045 * A, 8));
    for (const s of [-1, 1]) {
      const h = ow.clone().add(eqDir(wa + s * .9).multiplyScalar(.96 * A)).add(V3(0, .25 * A * s, 0));
      hG.push(ball(h, .2 * A, 16, 12)); bG.push(stick(ow, h, .05 * A, 8));
    }
    grp.add(new THREE.Mesh(mergeGeoms(oG), M.oBall));
    grp.add(new THREE.Mesh(mergeGeoms(cG), M.cBall));
    grp.add(new THREE.Mesh(mergeGeoms(bG), M.bond));
    grp.add(new THREE.Mesh(mergeGeoms(hG), M.hBall));
    return grp;
  }

  // ---------- shots ----------
  const shots = {
    'vein-wall': { pos: [.4, 1.7, 4.35], tgt: [0, -.14, -.7], fov: 34 },
    'oxidant': { pos: [.2, 1.3, 1.15], tgt: [-.08, -.02, -.62], fov: 36 },
    'radon': { pos: [1.05, 2.0, 1.95], tgt: [.62, -.02, -.66], fov: 36 },
  };
  // camera-facing frame helper for insets placed in a shot's view
  function shotFrame(sh) {
    const cam = new THREE.PerspectiveCamera(sh.fov, 1.6, .01, 50);
    cam.position.set(...sh.pos); cam.lookAt(...sh.tgt); cam.updateMatrixWorld(true);
    const right = V3(1, 0, 0).applyQuaternion(cam.quaternion), up = V3(0, 1, 0).applyQuaternion(cam.quaternion), fwd = V3(0, 0, -1).applyQuaternion(cam.quaternion);
    return { cam, right, up, fwd, at: (dist, sx, sy) => { // sx, sy in units of half-frame height at that distance
      const hh = Math.tan(sh.fov * Math.PI / 360) * dist;
      return V3(...sh.pos).addScaledVector(fwd, dist).addScaledVector(right, sx * hh).addScaledVector(up, sy * hh);
    } };
  }

  // inset discs: paper disc with ink rim, facing the shot camera
  function insetDisc(center, radius, frame) {
    const grp = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 96), M.paper);
    grp.add(disc);
    const rim = [], rim2 = [];
    for (let k = 0; k < 128; k++) {
      const a0 = k / 128 * Math.PI * 2, a1 = (k + 1) / 128 * Math.PI * 2;
      rim.push(Math.cos(a0) * radius, Math.sin(a0) * radius, .001, Math.cos(a1) * radius, Math.sin(a1) * radius, .001);
      const r2 = radius * 1.035;
      rim2.push(Math.cos(a0) * r2, Math.sin(a0) * r2, .001, Math.cos(a1) * r2, Math.sin(a1) * r2, .001);
    }
    grp.add(ink.lines(rim, { width: 1.6 }), ink.lines(rim2, { width: .6 }));
    grp.position.copy(center);
    grp.quaternion.copy(frame.cam.quaternion);
    return grp;
  }

  // oxidant detail: magnified complex beside the grain, linked to one glyph by leader lines
  const FO = shotFrame(shots.oxidant);
  const insO = { d: 1.3, sx: 1.08, sy: .4, r: .44, syP: .62 };
  const insOc = FO.at(insO.d, insO.sx, insO.sy);
  const insORad = insO.r * Math.tan(shots.oxidant.fov * Math.PI / 360) * insO.d;
  const detail = insetDisc(insOc, insORad, FO);
  const model = uranylModel();
  model.position.set(0, 0, insORad * .9);
  model.rotation.set(.62, .5, .1);
  detail.add(model);
  g.add(detail);
  // a fixed "featured" glyph sitting just off the crust, with a small marker ring and leader lines to the inset
  const feat = { x: PB.cx + .42, z: PB.cz + .22 };
  feat.y = surf(feat.x, feat.z) + .16;
  const featU = new THREE.Mesh(uoGeo(true), M.uBallSmall), featR = new THREE.Mesh(uoGeo(false), M.oBall);
  const featG = new THREE.Group(); featG.add(featU, featR); featG.position.set(feat.x, feat.y, feat.z); featG.scale.setScalar(S_GLY * 1.2);
  featG.rotation.set(.3, .5, .1);
  g.add(featG);
  // marker ring around the featured glyph + two leader lines to the inset (rebuilt when the inset moves)
  const featC = V3(feat.x, feat.y, feat.z);
  const leaderRing = (() => {
    const ring = [], rr = .055;
    for (let k = 0; k < 64; k++) {
      const a0 = k / 64 * Math.PI * 2, a1 = (k + 1) / 64 * Math.PI * 2;
      const p0 = featC.clone().addScaledVector(FO.right, Math.cos(a0) * rr).addScaledVector(FO.up, Math.sin(a0) * rr);
      const p1 = featC.clone().addScaledVector(FO.right, Math.cos(a1) * rr).addScaledVector(FO.up, Math.sin(a1) * rr);
      ring.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
    }
    return ink.lines(ring, { width: 1.1 });
  })();
  const leaderL = ink.lines([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], { width: .7 });
  function setLeaders(center, rad) {
    const camP = V3(...shots.oxidant.pos), rr = .055;
    const dF = featC.clone().sub(camP).dot(FO.fwd);
    const v = featC.clone().sub(camP), smallC = camP.clone().addScaledVector(v, insO.d / v.dot(FO.fwd));
    const smallR = rr * insO.d / dF;
    const dir = center.clone().sub(smallC).normalize();
    const perp = new THREE.Vector3().crossVectors(FO.fwd, dir).normalize();
    const L = [];
    for (const sg of [-1, 1]) {
      const a = smallC.clone().addScaledVector(perp, sg * smallR);
      const b = center.clone().addScaledVector(perp, sg * rad * 1.035);
      const aW = camP.clone().addScaledVector(a.clone().sub(camP), dF / insO.d);
      L.push(aW.x, aW.y, aW.z, b.x, b.y, b.z);
    }
    leaderL.geometry.setPositions(L);
  }
  const leaders = new THREE.Group(); leaders.add(leaderRing, leaderL);
  g.add(leaders);
  // insets adapt to the viewport: beside the subject on wide screens, above/below it on portrait phones
  function insetPose(sh, F, spec, aspect) {
    let { sx, sy, r } = spec;
    if (aspect < 1) { r = Math.min(r, aspect * .82); sx = spec.sxP ?? 0; sy = spec.syP; }
    else sx = Math.sign(sx) * Math.min(Math.abs(sx), aspect - r - .04);
    const center = F.at(spec.d, sx, sy);
    return { center, rad: r * Math.tan(sh.fov * Math.PI / 360) * spec.d, k: r / spec.r };
  }
  let lastAspect = -1;
  function layoutInsets() {
    const aspect = ink.camera?.aspect || 1.6;
    if (Math.abs(aspect - lastAspect) < 1e-3) return;
    lastAspect = aspect;
    const o = insetPose(shots.oxidant, FO, insO, aspect);
    detail.position.copy(o.center); detail.userData.k = o.k;
    setLeaders(o.center, o.rad);
    anchors.oxidant[2].p = [o.center.x, o.center.y, o.center.z].map((v, i) => v - FO.up.getComponent(i) * o.rad * 1.04);
    const r = insetPose(shots.radon, FR, insR, aspect);
    gauge.position.copy(r.center); gauge.userData.k = r.k;
    const [A0, A1] = gauge.userData.A, a = A0 + (A1 - A0) * .86;
    anchors.radon[2].p = (aspect < 1 ? V3(-gr * .8, -gr * .45, 0) : V3(Math.cos(a) * gr * .9, Math.sin(a) * gr * .9, 0)).multiplyScalar(r.k).applyQuaternion(gauge.quaternion).add(gauge.position).toArray();
  }

  rnFacing.copy(shotFrame(shots.radon).cam.quaternion);
  // radon gauge inset: a dial drawn in lines, needle reads a schematic relative scale
  const FR = shotFrame(shots.radon);
  const insR = { d: 1.8, sx: -1.12, sy: -.46, r: .36, syP: -.6 };
  const insRc = FR.at(insR.d, insR.sx, insR.sy);
  const insRRad = insR.r * Math.tan(shots.radon.fov * Math.PI / 360) * insR.d;
  const gauge = insetDisc(insRc, insRRad, FR);
  const gr = insRRad;
  {
    const L = [], Lf = [], A0 = Math.PI * 1.25, A1 = -Math.PI * .25; // 270 deg sweep
    const arc = (r, a0, a1, out, n = 90) => { for (let k = 0; k < n; k++) { const t0 = a0 + (a1 - a0) * k / n, t1 = a0 + (a1 - a0) * (k + 1) / n; out.push(Math.cos(t0) * r, Math.sin(t0) * r, .002, Math.cos(t1) * r, Math.sin(t1) * r, .002); } };
    arc(gr * .78, A0, A1, L);
    arc(gr * .62, A0 + (A1 - A0) * .72, A1, Lf, 30);
    // ticks: log-like schematic scale, majors every 4
    for (let k = 0; k <= 24; k++) {
      const a = A0 + (A1 - A0) * k / 24, maj = k % 4 === 0;
      const r0 = gr * (maj ? .66 : .71), r1 = gr * .78;
      (maj ? L : Lf).push(Math.cos(a) * r0, Math.sin(a) * r0, .002, Math.cos(a) * r1, Math.sin(a) * r1, .002);
    }
    // high band (ore contact) hatched
    for (let k = 0; k <= 12; k++) {
      const a = A0 + (A1 - A0) * (.72 + .28 * k / 12);
      Lf.push(Math.cos(a) * gr * .62, Math.sin(a) * gr * .62, .002, Math.cos(a) * gr * .66, Math.sin(a) * gr * .66, .002);
    }
    const tri = (v, out) => { const a = A0 + (A1 - A0) * v, r0 = gr * .84, r1 = gr * .95, da = .07;
      out.push(...Ink.poly([[Math.cos(a) * r0, Math.sin(a) * r0, .002], [Math.cos(a - da) * r1, Math.sin(a - da) * r1, .002], [Math.cos(a + da) * r1, Math.sin(a + da) * r1, .002]], true)); };
    tri(.1, L); tri(.86, L);
    gauge.add(ink.lines(L, { width: 1.1 }), ink.lines(Lf, { width: .6 }));
    // remove the duplicate centre ring drawn above at the hub (keep hub as filled disc)
    gauge.userData.A = [A0, A1];
  }
  const hub = new THREE.Mesh(new THREE.CircleGeometry(gr * .06, 32), ink.mat({ pattern: 'flat', tone: 1, shade: 0 }));
  hub.position.z = .004; gauge.add(ink.noOutline(hub));
  const needle = ink.lines([-gr * .12, 0, .003, gr * .7, 0, .003], { width: 1.8 });
  gauge.add(needle);
  g.add(gauge);

  // ---------- anchors ----------
  const big = pbSph.slice().sort((a, b) => b.r - a.r)[0];
  const anchors = {
    'vein-wall': [
      { t: 'pitchblende (UO2), U(IV)', p: [-.35, lowEdge(-.35) - .14, 0] },
      { t: 'carbonate', p: [1.05, surf(1.05, -.45) + .1, -.45] },
      { t: 'pyrite', p: [-1.05, surf(-1.05, -.95) + .07, -.95] },
      { t: 'open channel', p: [1.95, (upper(1.95, ZU) + surf(1.95, ZU)) / 2, ZU] },
      { t: 'scale bar 1 mm', p: [sb.x + 1, sb.y + .05, .01] },
    ],
    'oxidant': [
      { t: 'O2 ~1.6 g/L (design)', p: null, glyph: 'o2' },
      { t: 'bicarbonate/carbonate', p: null, glyph: 'hc' },
      { t: 'uranyl carbonate in solution', p: null },
      { t: 'pitchblende dissolving', p: [big.x, surf(big.x, big.z) + .02, big.z] },
    ],
    'radon': [
      { t: 'radon-222 from ore wall', p: [PB.cx + .1, surf(PB.cx + .1, PB.cz) + .12, PB.cz] },
      { t: 'per-stage tracer', p: null },
      { t: '~1,250x barren granite (model)', p: null },
    ],
  };
  // place the glyph-type labels on fixed, specially posed glyphs (one O2, one HCO3-) that do not move
  const fixedO2 = new THREE.Mesh(o2Geo(), M.oBall), fixedHC = new THREE.Mesh(hco3Geo(), M.oBall);
  const fxO = { x: -.95, z: -.3 }, fxH = { x: -.55, z: -1.12 };
  fixedO2.position.set(fxO.x, flowY(fxO.x, fxO.z, .55), fxO.z); fixedO2.scale.setScalar(S_GLY * 1.25); fixedO2.rotation.set(.3, .4, .2);
  fixedHC.position.set(fxH.x, flowY(fxH.x, fxH.z, .55), fxH.z); fixedHC.scale.setScalar(S_GLY * 1.25); fixedHC.rotation.set(1.1, .3, .2);
  g.add(fixedO2, fixedHC);
  anchors.oxidant[0].p = fixedO2.position.toArray();
  anchors.oxidant[1].p = fixedHC.position.toArray();
  {
    const x = .55, z = flowZ(x, TR.z0) + .06 * Math.sin(x * 2.2 + 1);
    anchors.radon[1].p = [x, flowY(x, z, TR.h), z];
  }
  for (const k in anchors) anchors[k] = anchors[k].map(a => ({ t: a.t, p: a.p }));
  layoutInsets();

  // ---------- update ----------
  function setPitch(dis) {
    // dis 0..1: how far the flow-exposed caps have receded
    for (let i = 0; i < pbSph.length; i++) {
      const s = pbSph[i];
      const exposure = smooth(-1.1, -.2, s.z) * .6 + .4;
      const k = 1 - .3 * dis * exposure;
      const y0 = surf(s.x, s.z) - s.r * s.sink - s.r * (1 - k) * .55;
      s.y0 = y0;
      dummy.position.set(s.x, y0, s.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(s.r * k, s.r * k * .92, s.r * k);
      dummy.updateMatrix();
      pbMesh.setMatrixAt(i, dummy.matrix);
      pbHi[i].position.copy(dummy.position); pbHi[i].scale.copy(dummy.scale);
    }
    pbMesh.instanceMatrix.needsUpdate = true;
  }
  setPitch(0);

  function update(stop, t, time) {
    const e = smooth(0, 1, t);
    const isV = stop === 'vein-wall', isO = stop === 'oxidant', isR = stop === 'radon';
    layoutInsets();
    // dissolution progress
    const dis = isO ? smooth(.05, .9, t) : isR ? 1 : 0;
    setPitch(dis);
    // flow
    streamL.material.dashOffset = -time * .28;
    bandFlow.material.dashOffset = -time * .28;
    streamAcc.material.dashOffset = -time * .28;
    streamL.material.opacity = isV ? .45 : .75;
    const accN = streamAcc.geometry.attributes?.instanceStart?.count ?? 0;
    streamAcc.visible = !isV;
    streamAcc.geometry.instanceCount = isO ? Math.floor(accN * smooth(.15, .95, t)) : accN;
    const glyphVis = isV ? 0 : isO ? smooth(0, .35, t) : 1;
    placeFlow(o2M, pO2, time, glyphVis, 1);
    placeFlow(hcM, pHC, time + 3.7, glyphVis, 1);
    placeUranyl(time, isO ? smooth(.1, .8, t) : isR ? 1 : 0);
    placeRadon(time, isR ? smooth(0, .5, t) : 0);
    for (const m of [o2M, hcM, uoU, uoR]) m.visible = !isV;
    rnM.visible = isR;
    fixedO2.visible = fixedHC.visible = isO;
    featG.visible = isO; detail.visible = isO; leaders.visible = isO;
    if (isO) {
      const k = smooth(.05, .35, t);
      detail.scale.setScalar((.001 + k) * detail.userData.k);
      leaders.visible = k > .02;
      featG.scale.setScalar(S_GLY * 1.2 * smooth(.15, .35, t) + 1e-6);
      model.rotation.set(.62, .5 + time * .25, .1);
    }
    // tracer: ribbon advances with t in radon
    tracer.visible = isR;
    if (isR) {
      const n = Math.floor(trN * smooth(.05, .85, t));
      trGeo.setDrawRange(0, n * 6);
    }
    // gauge
    gauge.visible = isR;
    if (isR) {
      const [A0, A1] = gauge.userData.A;
      const target = .86 + .015 * Math.sin(time * 5.3) + .01 * Math.sin(time * 8.1);
      const v = .04 + (target - .04) * smooth(.15, .8, t);
      needle.rotation.z = A0 + (A1 - A0) * v;
      gauge.scale.setScalar((.001 + smooth(.05, .3, t)) * gauge.userData.k);
    }
    phantomL.visible = true;
  }

  return { group: g, near: .01, far: 50, shots, anchors, update };
}
