// section: the whole DFR system at true scale (metres), drawn as a geological cutaway.
// The section face is the plane z = 0, through the three wells. Earth behind it (z < 0)
// is a solid block showing strata; in front of it only a thin surface shelf remains,
// so the wells, the steep veins and the opened vein patches stand in the cut-away space.
// Wellheads sit in a row along x, 10 m apart; laterals run along +x across vein strike.
import { Ink } from '../engine.js';

export default function build(ink, THREE) {
  const g = new THREE.Group();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const ease = t => t * t * (3 - 2 * t);
  const clamp01 = t => Math.min(1, Math.max(0, t));
  const seg = (t, a, b) => clamp01((t - a) / (b - a));
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // ---------------- earth block ----------------
  const X0 = -260, X1 = 1380, ZB = -500, ZF = -90, YB = -900;
  const layers = [
    { top: 0, bot: -8, m: ink.mat({ pattern: 'stipple', tone: .3, shade: .1, scale: 1.3 }) },                 // soil
    { top: -8, bot: -90, m: ink.mat({ pattern: 'hatch', tone: .24, shade: .25, angle: 62 }) },     // weathered
    { top: -90, bot: -150, m: ink.mat({ pattern: 'engrave', tone: .18, shade: .1, angle: 0 }) },   // water-bearing
    { top: -150, bot: YB, m: ink.mat({ pattern: 'stipple', tone: .05, shade: .18, scale: 1.4 }) },               // gneiss
  ];
  for (const L of layers) {
    const h = L.top - L.bot;
    const b = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0, h, ZF - ZB), L.m);
    b.position.set((X0 + X1) / 2, (L.top + L.bot) / 2, (ZF + ZB) / 2);
    g.add(b);
  }
  // surface shelf in front of the face (the ground the pad stands on)
  // an island of ground carried forward over the wells, cut on three sides
  const shelfM = ink.mat({ pattern: 'stipple', tone: .3, shade: .1, scale: 1.3 });
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(150, 8, 102), shelfM);
  shelf.position.set(20, -4, -39);
  g.add(shelf);
  // light ground skin on every top surface
  const skinM = ink.mat({ pattern: 'stipple', tone: 0, shade: .12, scale: 1.5 });
  const skin1 = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0, .3, ZF - ZB), skinM); skin1.position.set((X0 + X1) / 2, .15, (ZF + ZB) / 2); g.add(skin1);
  const skin2 = new THREE.Mesh(new THREE.BoxGeometry(150, .3, 102), skinM); skin2.position.set(20, .15, -39); g.add(skin2);

  // foliation strokes on the section face (gneiss), gently wavy, dipping
  {
    const pts = [];
    for (let i = 0; i < 260; i++) {
      const x = X0 + 10 + rnd() * (X1 - X0 - 20), y = -170 - rnd() * 715;
      const len = 8 + rnd() * 26, a = -.25 + rnd() * .1;
      let px = x, py = y;
      for (let k = 1; k <= 4; k++) {
        const nx = x + Math.cos(a) * len * k / 4, ny = y + Math.sin(a) * len * k / 4 + Math.sin(k * 1.7 + x) * 1.2;
        pts.push(px, py, .3, nx, ny, .3); px = nx; py = ny;
      }
    }
    for (let i = 2; i < pts.length; i += 3) pts[i] = ZF + .3;
    g.add(ink.lines(pts, { width: .8, opacity: .8 }));
  }
  // groundwater flow dashes in the water-bearing zone (animated)
  const gw = [];
  for (let i = 0; i < 9; i++) { const y = -98 - i * 6; gw.push(X0 + 5, y, ZF + .35, X1 - 5, y, ZF + .35); }
  const gwLines = ink.lines(gw, { width: 1, dashed: true, dash: 14, gap: 10 });
  g.add(gwLines);

  // depth scale on the left edge of the face
  {
    const p = [X0 - 2, 0, ZF + .4, X0 - 2, YB, ZF + .4];
    for (let d = 0; d <= 900; d += 50) { const w = d % 100 ? 8 : 18; p.push(X0 - 2, -d, ZF + .4, X0 - 2 + w, -d, ZF + .4); }
    g.add(ink.lines(p, { width: 1.3 }));
  }

  // ---------------- veins ----------------
  // steep tabular veins striking along z, dipping ~70 deg; drawn wider than true (0.3-0.6 m)
  const veins = [];
  const vx = [300, 405, 520, 640, 760, 880, 1010, 1130, 1250];
  const vMat = ink.mat({ pattern: 'stipple', tone: .34, shade: .25, fill: 'acc', fillMix: .16, scale: 1.2 });
  const haloMat = ink.mat({ pattern: 'stipple', tone: .14, shade: .1, scale: 1.3 });
  vx.forEach((x, i) => {
    const dip = THREE.MathUtils.degToRad(66 + (i * 37 % 15));
    const len = 640, W = 4.5;
    const grp = new THREE.Group();
    const strike0 = -300 - (i % 4) * 40, strike1 = 80 + (i % 3) * 25;
    const sl = strike1 - strike0;
    const vein = new THREE.Mesh(new THREE.BoxGeometry(W, len, sl), vMat);
    const halo = new THREE.Mesh(new THREE.BoxGeometry(W * 2.2, len * .96, sl * .985), haloMat);
    vein.position.z = halo.position.z = (strike0 + strike1) / 2;
    grp.add(vein);
    // vein centre at the injector depth so x is where the injector crosses it
    grp.position.set(x, -600, 0);
    grp.rotation.z = Math.PI / 2 - dip;   // tilt from vertical
    // halo must not poke through the front of the strata block's top
    g.add(grp);
    veins.push({ x, dip, grp, sl, strike1 });
  });

  // ---------------- wells ----------------
  const wells = [
    { name: 'top', x0: -10, kop: 300, depth: 503 },
    { name: 'inj', x0: 0, kop: 320, depth: 600 },
    { name: 'bot', x0: 10, kop: 340, depth: 697 },
  ];
  const XEND = 1300, WZ = 0;
  for (const w of wells) {
    const r = w.depth - w.kop, pts = [];
    pts.push(V(w.x0, 2, WZ));
    for (let y = 0; y > -w.kop; y -= 40) pts.push(V(w.x0, y, WZ));
    for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI / 2; pts.push(V(w.x0 + r - r * Math.cos(a), -w.kop - r * Math.sin(a), WZ)); }
    for (let x = w.x0 + r + 40; x <= XEND; x += 40) pts.push(V(x, -w.depth, WZ));
    w.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    w.r = r;
    const rad = w.name === 'inj' ? 3.2 : 2.4;
    const tube = new THREE.Mesh(new THREE.TubeGeometry(w.curve, 400, rad, 14, false),
      ink.mat({ pattern: 'hatch', tone: w.name === 'inj' ? .3 : .08, shade: .5, angle: 30 }));
    g.add(tube);
    // casing strings, cut in half toward the viewer: conductor, surface, intermediate (drawn wider than true)
    const shells = [[2.7, 15], [2.05, 150], [1.45, 320]];
    const cem = ink.mat({ pattern: 'stipple', tone: .45, shade: .1, side: THREE.DoubleSide });
    const stl = ink.mat({ pattern: 'hatch', tone: .1, shade: .5, angle: -30, side: THREE.DoubleSide });
    shells.forEach(([k, h], j) => {
      const R = rad * k;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(R, R, h, 28, 1, true, Math.PI / 2, Math.PI), j === 1 ? stl : (j === 0 ? cem : stl));
      c.position.set(w.x0, -h / 2, WZ); g.add(c);
      const inner = j < 2 ? rad * shells[j + 1][0] : rad;
      const ring = new THREE.Mesh(new THREE.RingGeometry(inner, R, 28, 1, 0, Math.PI), j === 1 ? cem : ink.mat({ pattern: 'flat', tone: .85, shade: 0, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.rotation.z = Math.PI; ring.position.set(w.x0, 0, WZ); g.add(ring);
      const shoe = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.12, R, 3, 24, 1, false, Math.PI / 2, Math.PI), ink.mat({ pattern: 'flat', tone: .85, shade: 0, side: THREE.DoubleSide }));
      shoe.position.set(w.x0, -h, WZ); g.add(shoe);
    });
  }
  const inj = wells[1];

  // stage marks on the injector where it crosses veins (packer pairs), drawn as rings
  const stageRings = [];
  for (const v of veins) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.6, 1.1, 8, 24), ink.mat({ pattern: 'flat', tone: .9, shade: 0 }));
    ring.rotation.y = Math.PI / 2;
    ring.position.set(v.x, -600, WZ);
    g.add(ring); stageRings.push(ring);
  }

  // ---------------- opened vein patches + flow ----------------
  // an ellipse lying in each vein plane around the injector crossing (goal radius 100-200 m: unmeasured)
  const patches = [];
  const patchMat = ink.mat({ pattern: 'hatch', tone: .26, shade: .1, fill: 'acc', fillMix: .8, side: THREE.DoubleSide, angle: -30 });
  const flowGroup = new THREE.Group();
  g.add(flowGroup);
  veins.forEach((v, i) => {
    const p = new THREE.Mesh(new THREE.CircleGeometry(1, 64), patchMat);
    // vein plane frame: in group local coords the vein spans y (dip direction) and z (strike); normal = x
    p.rotation.y = Math.PI / 2;
    p.position.set(5.4, 0, 14);
    v.grp.add(p);
    const outline = ink.lines(Ink.poly(Array.from({ length: 65 }, (_, k) => { const a = k / 64 * Math.PI * 2; return [5.6, Math.sin(a), Math.cos(a)]; })), { width: 1.6, role: 'ink' });
    outline.position.z = 14;
    v.grp.add(outline);
    patches.push({ p, outline, k: .75 + (i * 53 % 40) / 100 });
    // flow arrows along dip: from injector (local y=0) to producers (top at +97 m along vertical, bottom -97)
    const s = 1 / Math.sin(v.dip);  // along-dip distance per vertical metre
    const pts = [];
    for (const zOff of [-40, 0, 40]) {
      for (const dir of [1, -1]) {
        const y1 = dir * 97 * s * .92;
        pts.push(6, dir * 8, WZ + zOff, 6, y1, WZ + zOff * .35);
        // arrow head
        pts.push(6, y1, WZ + zOff * .35, 6, y1 - dir * 12, WZ + zOff * .35 + 6);
        pts.push(6, y1, WZ + zOff * .35, 6, y1 - dir * 12, WZ + zOff * .35 - 6);
      }
    }
    const fl = ink.lines(pts, { width: 2.2, role: 'ink', dashed: true, dash: 10, gap: 7 });
    v.grp.add(fl);
    v.flow = fl;
  });

  // a parcel of pregnant fluid riding up the bottom producer (lift stop)
  const parcel = new THREE.Mesh(new THREE.SphereGeometry(5.5, 20, 14), ink.mat({ pattern: 'none', fill: 'acc', fillMix: 1 }));
  g.add(parcel);
  const bot = wells[2];
  const pump = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 22, 16), ink.mat({ pattern: 'engrave', tone: .5, angle: 90 }));
  pump.position.set(bot.x0, -bot.kop + 30, WZ); g.add(pump);

  // ---------------- surface: pad, rig, wellheads, plant ----------------
  const surf = new THREE.Group(); g.add(surf);
  const padM = ink.mat({ pattern: 'hatch', tone: .05, shade: .2, angle: 20 });
  const pad = new THREE.Mesh(new THREE.BoxGeometry(110, .6, 80), padM); pad.position.set(22, .3, -38); surf.add(pad);
  const steelM = ink.mat({ pattern: 'engrave', tone: .2, angle: 90 });
  const darkM = ink.mat({ pattern: 'hatch', tone: .5 });
  const whiteM = ink.mat({ pattern: 'hatch', tone: 0, shade: .45 });
  // wellheads: base flange, master valves, tee, cap
  for (const w of wells) {
    const wh = new THREE.Group(); wh.position.set(w.x0, .6, WZ);
    const parts = [[.55, .4, 0], [.25, 1.2, .8], [.42, .25, 1.5], [.25, 1, 2.1], [.42, .25, 2.7], [.2, .6, 3.1]];
    for (const [r, h, y] of parts) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), steelM); c.position.y = y + h / 2; wh.add(c); }
    for (const y of [1.2, 2.5]) { const hw = new THREE.Mesh(new THREE.TorusGeometry(.32, .04, 6, 20), darkM); hw.position.set(.5, y, 0); hw.rotation.y = Math.PI / 2; wh.add(hw); }
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, 2.2, 12), steelM); arm.rotation.z = Math.PI / 2; arm.position.set(-1.1, 2.6, 0); wh.add(arm);
    surf.add(wh);
  }
  // compact drilling rig over the injector: substructure + lattice mast (~35 m) + crown + doghouse
  {
    const rig = new THREE.Group(); rig.position.set(0, .6, WZ);
    const sub = new THREE.Mesh(new THREE.BoxGeometry(12, 5, 9), whiteM); sub.position.set(0, 7.5, -1); rig.add(sub);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(14, .5, 11), darkM); floor.position.set(0, 10.25, -1); rig.add(floor);
    // substructure legs
    for (const [x, z] of [[-5.5, -5], [5.5, -5], [-5.5, 3], [5.5, 3]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.8, 5, .8), steelM); l.position.set(x, 2.5, z - 1 + 1); rig.add(l); }
    // mast lattice
    const H = 35, base = 10.5, w0 = 3.4, w1 = 1.2, pts = [];
    const corner = (h, sx, sz) => { const w = w0 + (w1 - w0) * h / H; return [sx * w, base + h, sz * w - 1]; };
    const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const [a, b] = cs[i]; pts.push(...corner(0, a, b), ...corner(H, a, b)); }
    const n = 12;
    for (let k = 0; k <= n; k++) {
      const h = H * k / n, h2 = H * (k + 1) / n;
      for (let i = 0; i < 4; i++) {
        const [a, b] = cs[i], [c, d] = cs[(i + 1) % 4];
        pts.push(...corner(h, a, b), ...corner(h, c, d));
        if (k < n) pts.push(...corner(h, a, b), ...corner(h2, c, d));
      }
    }
    rig.add(ink.lines(pts, { width: 1.1 }));
    const crown = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.4, 3.6), whiteM); crown.position.set(0, base + H + .7, -1); rig.add(crown);
    const dh = new THREE.Mesh(new THREE.BoxGeometry(6, 3, 3.5), whiteM); dh.position.set(10, 12, -1); rig.add(dh);
    // V-door ramp + pipe rack
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2, .3, 16), steelM); ramp.position.set(0, 5.5, 13); ramp.rotation.x = .55; rig.add(ramp);
    for (let i = 0; i < 8; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 12, 8), steelM); p.rotation.z = Math.PI / 2; p.position.set(-6 + i * 0, 1 + Math.floor(i / 4) * .26, 20 + (i % 4) * .28); rig.add(p); }
    surf.add(rig);
  }
  // plant: two IX columns, oxygen unit, tanks, covered pond, shed
  {
    const pl = new THREE.Group(); pl.position.set(48, .6, -50);
    const col = (x, z) => {
      const c = new THREE.Group(); c.position.set(x, 0, z);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 6, 28), ink.mat({ pattern: 'engrave', tone: .14, angle: 90, shade: .6 }));
      body.position.y = 3.6; c.add(body);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(1.25, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), steelM); cap.scale.y = .5; cap.position.y = 6.6; c.add(cap);
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, .6, 20), darkM); skirt.position.y = .3; c.add(skirt);
      return c;
    };
    pl.add(col(-6, -8), col(-1.5, -8));
    const shed = new THREE.Mesh(new THREE.BoxGeometry(14, 5, 9), whiteM); shed.position.set(10, 2.5, -8); pl.add(shed);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.4, 14.2, 3, 1), darkM); roof.rotation.z = Math.PI / 2; roof.scale.set(1, 1, .5); roof.position.set(10, 6.3, -8); pl.add(roof);
    const o2 = new THREE.Mesh(new THREE.BoxGeometry(5, 2.6, 2.4), ink.mat({ pattern: 'hatch', tone: .3 })); o2.position.set(-4, 1.3, 2); pl.add(o2);
    for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 3.4, 24), ink.mat({ pattern: 'engrave', tone: .1, angle: 90 })); t.position.set(4 + i * 3.6, 1.7, 3); pl.add(t); }
    const pond = new THREE.Mesh(new THREE.BoxGeometry(16, .5, 10), ink.mat({ pattern: 'engrave', tone: .4, angle: 0, shade: 0 })); pond.position.set(4, .1, 14); pl.add(pond);
    const berm = new THREE.Mesh(new THREE.TorusGeometry(1, .08, 4, 4), steelM); berm.scale.set(12.5, 8.2, 8); berm.rotation.set(Math.PI / 2, 0, Math.PI / 4); berm.position.set(4, .35, 14); pl.add(berm);
    // pipe rack from plant to wellheads
    const pr = []; for (const zz of [-.3, .3]) pr.push(-58, 1.2, -19.5 + zz, -6, 1.2, -19.5 + zz, -6, 1.2, -19.5 + zz, -6, 1.2, -8 + zz);
    pl.add(ink.lines(pr, { width: 1.4 }));
    surf.add(pl);
  }
  // monitor-well ring (caps) around the pad
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2, R = 160;
    const x = 25 + Math.cos(a) * R, z = -230 + Math.sin(a) * 200;
    if (z > ZF - 4 && !(Math.abs(x - 20) < 70 && z < 25)) continue;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, 1.6, 10), steelM); c.position.set(x, .8, z); surf.add(c);
  }

  // stress glyph (gneiss stop): sigma1 vertical, sigma3 horizontal, beside the well at ~230 m
  const glyph = (() => {
    const c = [70, -235, 6], p = [];
    const arrow = (x0, y0, x1, y1) => { p.push(x0, y0, c[2], x1, y1, c[2]); const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L; p.push(x1, y1, c[2], x1 - ux * 6 - uy * 4, y1 - uy * 6 + ux * 4, c[2], x1, y1, c[2], x1 - ux * 6 + uy * 4, y1 - uy * 6 - ux * 4, c[2]); };
    const b = 16;
    p.push(c[0] - b, c[1] - b, c[2], c[0] + b, c[1] - b, c[2], c[0] + b, c[1] - b, c[2], c[0] + b, c[1] + b, c[2], c[0] + b, c[1] + b, c[2], c[0] - b, c[1] + b, c[2], c[0] - b, c[1] + b, c[2], c[0] - b, c[1] - b, c[2]);
    for (const dx of [-8, 0, 8]) { arrow(c[0] + dx, c[1] + b + 34, c[0] + dx, c[1] + b + 3); arrow(c[0] + dx, c[1] - b - 34, c[0] + dx, c[1] - b - 3); }
    arrow(c[0] - b - 22, c[1], c[0] - b - 3, c[1]); arrow(c[0] + b + 22, c[1], c[0] + b + 3, c[1]);
    const l = ink.lines(p, { width: 1.6 });
    g.add(l); return l;
  })();

  // ---------------- shots ----------------
  const shots = {
    surface:  { pos: [120, 62, 110], tgt: [22, 4, -30], fov: 36 },
    wellhead: { pos: [34, -4, 62], tgt: [0, -14, 0], fov: 30 },
    shallow:  { pos: [150, -60, 260], tgt: [10, -120, 0], fov: 38 },
    gneiss:   { pos: [190, -170, 250], tgt: [40, -240, 0], fov: 40 },
    build:    { pos: [420, -320, 620], tgt: [170, -470, 0], fov: 40 },
    stack:    { pos: [700, -360, 1350], tgt: [640, -600, 0], fov: 42 },
    veins:    { pos: [860, -500, 380], tgt: [660, -600, 0], fov: 30 },
    flow:     { pos: [1300, -330, 600], tgt: [720, -610, 0], fov: 38 },
    lift:     { pos: [300, -260, 520], tgt: [90, -430, 0], fov: 42 },
    system:   { pos: [1500, 260, 1300], tgt: [560, -420, -80], fov: 40 },
  };
  const anchors = {
    surface: [
      { t: 'drilling rig', p: [0, 40, WZ - 1] },
      { t: '3 wellheads, ~10 m apart', p: [10, 4, WZ] },
      { t: 'ion exchange columns', p: [44, 7, -58] },
      { t: 'oxygen unit', p: [44, 3, -48] },
      { t: 'covered pond', p: [52, 1, -36] },
    ],
    wellhead: [
      { t: 'conductor 508 mm (20 in)', p: [-8.6, -10, 0] },
      { t: 'surface casing 340 mm', p: [6.5, -30, -1] },
      { t: 'intermediate casing 244 mm', p: [4.6, -45, -1] },
      { t: 'cement, between strings', p: [-7.6, -5, -2] },
      { t: 'wellhead', p: [0, 4, 0] },
    ],
    shallow: [
      { t: 'shallow groundwater', p: [80, -118, .5] },
      { t: 'surface casing shoe ~150 m', p: [0, -152, WZ + 5] },
      { t: 'weathered zone', p: [110, -50, .5] },
      { t: 'gneiss', p: [100, -190, .5] },
    ],
    gneiss: [
      { t: 'gneiss, crystalline', p: [-30, -300, .5] },
      { t: 'σ1, vertical', p: [70, -180, 6] },
      { t: 'σ3, horizontal', p: [108, -235, 6] },
    ],
    build: [
      { t: 'kick-off ~300 m', p: [0, -320, WZ] },
      { t: 'build to horizontal', p: [inj.x0 + inj.r * .3, -320 - inj.r * .71, WZ] },
      { t: 'producer ~503 m', p: [260, -503, WZ] },
    ],
    stack: [
      { t: 'producer ~503 m', p: [1100, -503, WZ] },
      { t: 'injector ~600 m', p: [1100, -600, WZ] },
      { t: 'producer ~697 m', p: [1100, -697, WZ] },
      { t: 'steep veins, dip 65-80°', p: [880, -400, 0] },
      { t: 'lateral ~1 km', p: [500, -600, WZ] },
    ],
    veins: [
      { t: 'vein (drawn wider than true)', p: [660, -540, 40] },
      { t: 'one stage per picked vein', p: [640, -600, WZ] },
      { t: 'gneiss', p: [720, -560, -10] },
    ],
    flow: [
      { t: 'injector', p: [960, -600, WZ] },
      { t: 'producer above', p: [960, -503, WZ] },
      { t: 'producer below', p: [960, -697, WZ] },
      { t: 'opened patch (goal, unmeasured)', p: [668, -560, 60] },
    ],
    lift: [
      { t: 'producer pump', p: [bot.x0, -bot.kop + 30, WZ] },
      { t: 'pregnant solution rises', p: [bot.x0, -250, WZ] },
    ],
    system: [
      { t: '~600 m', p: [X0, -600, .5] },
      { t: 'monitor wells', p: [185, 1, 30] },
      { t: 'opened vein patches', p: [880, -540, 40] },
      { t: 'no tunnels, no pit', p: [600, 0, -200] },
    ],
  };

  // ---------------- animation ----------------
  const order = Object.keys(shots);
  const idx = id => order.indexOf(id);
  function update(stop, t, time) {
    const i = idx(stop);
    gwLines.material.dashOffset = -time * 8;
    glyph.visible = stop === 'gneiss';
    // stages appear once veins are introduced
    for (const r of stageRings) r.visible = i >= idx('veins');
    // opened patches: grow during 'flow', full afterwards (system); hidden before
    const grow = stop === 'flow' ? ease(seg(t, .05, .7)) : (i > idx('flow') ? 1 : 0);
    patches.forEach((P, k) => {
      const show = grow > 0 && (stop !== 'lift' || true);
      const R = 6 + grow * 110 * P.k;
      P.p.visible = P.outline.visible = show;
      P.p.scale.set(R, R * 1.25, 1);       // elongated down dip
      P.outline.scale.set(1, R * 1.25, R);
    });
    for (const v of veins) {
      v.flow.visible = grow > .25;
      v.flow.material.dashOffset = -time * 14;
    }
    // parcel up the bottom producer
    parcel.visible = stop === 'lift';
    if (parcel.visible) {
      const u = 1 - ease(seg(t, .02, .96)) * .97;   // curve param from lateral end back to surface
      const p = bot.curve.getPoint(Math.max(0.0, u * .62));
      parcel.position.copy(p);
    }
  }

  return { group: g, near: 1, far: 6000, shots, anchors, update };
}
