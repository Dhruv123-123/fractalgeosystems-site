// Page controller: hero orbit, the guided descent (camera rail), labels, page sections.
import { Ink, THREE } from './engine.js';
import { STOPS } from './content.js';

(() => {
  const $ = id => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  const clamp01 = t => Math.min(1, Math.max(0, t));

  // ---------------- page sections (static content) ----------------
  const STEPS = [
    { stop: 'stack', title: 'Drill across the veins', body: 'Three horizontal wells, stacked about 97 m apart near 600 m depth, run at right angles to a set of steep uranium veins so each well crosses as many veins as it can.' },
    { stop: 'gamma-pick', title: 'Pick veins by their gamma signature', body: 'Spectral gamma, a prompt fission neutron log and an acoustic televiewer find each vein, confirm the uranium and measure its angle. Only veins that are wide enough, carry uranium and can slip get a stage.' },
    { stop: 'acid', title: 'Isolate and etch', body: 'Packers seal the well on both sides of one vein. A pressure pulse and dilute hydrochloric acid strip the carbonate cement that holds the vein shut. Acid dissolves calcite more than 10⁸ times faster than quartz or feldspar.' },
    { stop: 'hydroshear', title: 'Hydroshear the vein', body: 'Water goes in while pressure is held about 1 MPa below the level that would crack new rock. The vein slips on its own plane and props itself open, so flow stays inside the ore instead of cutting across it.' },
    { stop: 'oxidant', title: 'Leach in place', body: 'Water carrying dissolved oxygen and bicarbonate flows from the middle well along the opened veins to the wells above and below. Oxygen turns U(IV) into U(VI), which stays dissolved as uranyl carbonate.' },
    { stop: 'ion-exchange', title: 'Recover at the surface', body: 'Ion-exchange resin catches the uranium. The water is re-oxygenated and sent back down. The uranium is washed off the resin and precipitated as yellowcake, weighed in kilograms.' },
  ];
  $('steps').innerHTML = STEPS.map((s, i) => `
    <article class="step">
      <figure data-jump="${s.stop}" tabindex="0" role="button" aria-label="Open the descent at ${s.title}"><img data-still="${s.stop}" alt="Ink drawing: ${s.title}" loading="lazy"><em>Open in 3D</em></figure>
      <h3><small>${i + 1}</small>${s.title}</h3><p>${s.body}</p>
    </article>`).join('');

  const NUMS = [
    { v: '~600 m', l: 'Design depth of the injector, with producers about 97 m above and below', s: 'Our design proposal' },
    { v: '1 MPa', l: 'How far below the least principal stress (about 10 MPa at 600 m) the shear pressure is held', s: 'Our design proposal' },
    { v: '~1,000×', l: 'Rise in transmissivity when mapped shear zones in granite were hydrosheared at 480 m', s: 'Grimsel, Switzerland: Krietsch et al. 2020, Solid Earth' },
    { v: '>10⁸×', l: 'How much faster hydrochloric acid dissolves calcite than quartz or feldspar', s: 'Standard dissolution kinetics' },
    { v: '1.764 MeV', l: 'Gamma line of bismuth-214, used to read uranium in the well', s: 'Standard nuclear data' },
    { v: '~0.2 mm', l: 'Opening of a reopened vein, the design class we plan around', s: 'Our design proposal, not yet measured' },
    { v: '100–200 m', l: 'How far one stage should open a vein. The deciding unknown for the field test', s: 'Goal, unmeasured' },
    { v: '84.8%', l: 'Uranium share of yellowcake (U₃O₈) by mass', s: 'Stoichiometry' },
  ];
  $('nums').innerHTML = NUMS.map(n => `<div><b>${n.v}</b><span>${n.l}</span><small>${n.s}</small></div>`).join('');

  const STATUS = [
    { k: 'done', w: 'Done', t: 'DFR technical specification and simulation suite, including a hard review of our own model assumptions.' },
    { k: 'next', w: 'Next', t: 'Bench rig: flow through uranium vein core under confining pressure, etched against untreated.' },
    { k: 'next', w: 'Next', t: 'Bench leach on vein core: the uranium profile across the vein contact, and how much is already U(VI).' },
    { k: 'plan', w: 'Planned', t: 'Core and logs from a uranium vein system: spectral gamma and televiewer.' },
    { k: 'plan', w: 'Planned', t: 'First field test: one targeted vein stage against an ordinary control, with tracer.' },
    { k: 'plan', w: 'Planned', t: 'A full-size stage with a second hole, to measure how far one stage opens a vein.' },
  ];
  $('statusList').innerHTML = STATUS.map(s => `<li><span class="pill ${s.k}">${s.w}</span><span>${s.t}</span></li>`).join('');

  // stills: pre-rendered frames of the descent, light and dark
  const themeDark = () => {
    const a = document.documentElement.dataset.theme;
    return a ? a === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  };
  function setStills() {
    const d = themeDark() ? 'dark' : 'light';
    for (const im of document.querySelectorAll('img[data-still]')) im.src = `stills/${im.dataset.still}-${d}.webp`;
  }
  setStills();

  // ---------------- 3D ----------------
  const canvas = $('c');
  let ink;
  try { ink = new Ink(canvas); } catch (e) {
    $('loading').innerHTML = '<div>This browser could not start WebGL, so the 3D descent is off. The drawings below are frames from it.</div>';
    return;
  }
  const SETS = {};
  const setNames = [...new Set(STOPS.map(s => s.set))];
  const bar = document.querySelector('#loading .bar i');
  let loaded = 0;
  const loadSet = async n => {
    const m = await import(`./sets/${n}.js`);
    SETS[n] = m.default(ink, THREE);
    loaded++; bar.style.width = (loaded / setNames.length * 100) + '%';
  };

  const cam = ink.camera;
  const state = {
    mode: 'hero', i: 0, set: null, playing: !reduced, t0: 0, elapsed: 0,
    from: null, moveT: 1, reveal: 0, last: performance.now(), visible: true,
  };
  const DUR = 8.5, MOVE = 2.4;

  const pose = { pos: new THREE.Vector3(), tgt: new THREE.Vector3(), fov: 40 };
  const fromPose = { pos: new THREE.Vector3(), tgt: new THREE.Vector3(), fov: 40 };
  const tmp = new THREE.Vector3();

  function shotOf(stop) { return SETS[stop.set].shots[stop.id]; }
  function switchSet(name) {
    if (state.set === name) return false;
    state.set = name;
    ink.setScene(SETS[name].group);
    state.reveal = reduced ? 1 : 0;
    document.body.classList.toggle('micro', name === 'micro' && state.mode === 'tour');
    return true;
  }
  function clip(S, sh) {
    cam.near = sh.near ?? S.near ?? .1; cam.far = sh.far ?? S.far ?? 3000;
  }
  function placeAt(sh) {
    pose.pos.set(...sh.pos); pose.tgt.set(...sh.tgt); pose.fov = sh.fov || 40;
  }

  // ---------- labels ----------
  const labelsEl = $('labels');
  let labelEls = [];
  function buildLabels(stop) {
    labelsEl.innerHTML = '';
    let list = (stop && SETS[stop.set].anchors?.[stop.id]) || [];
    if (ink.w < 600) list = list.slice(0, 3);
    labelEls = list.map((a, k) => {
      const d = document.createElement('div');
      d.innerHTML = '<b></b><i></i><span></span>';
      d.querySelector('span').textContent = a.t;
      d.style.opacity = 0;
      labelsEl.appendChild(d);
      return { a, d, k };
    });
  }
  function drawLabels(show) {
    const w = ink.w, h = ink.h;
    for (const L of labelEls) {
      tmp.set(...L.a.p).project(cam);
      const on = show && tmp.z < 1 && Math.abs(tmp.x) < 1.02 && Math.abs(tmp.y) < 1.02;
      const x = (tmp.x + 1) / 2 * w, y = (1 - tmp.y) / 2 * h;
      L.d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      const flip = x > w * (w < 700 ? .5 : .68);
      const sp = L.d.querySelector('span'), ln = L.d.querySelector('i');
      sp.style.left = flip ? '' : '14px'; sp.style.right = flip ? '14px' : '';
      ln.style.transform = flip ? 'rotate(-145deg)' : 'rotate(-35deg)';
      const want = on ? 1 : 0;
      if (L.d.style.opacity != want) L.d.style.opacity = want;
      L.d.style.transitionDelay = on ? (L.k * .12) + 's' : '0s';
    }
  }

  // ---------- tour ----------
  const rail = $('tRail');
  rail.innerHTML = STOPS.map((s, i) => `<button role="tab" data-i="${i}" aria-label="${s.name}"><i></i><span>${s.name}</span></button>`).join('');
  const railBtns = [...rail.children];

  function go(i, instant = false) {
    i = (i + STOPS.length) % STOPS.length;
    const stop = STOPS[i], prev = STOPS[state.i];
    const S = SETS[stop.set];
    const sh = shotOf(stop);
    const changed = switchSet(stop.set);
    if (changed || instant || state.mode === 'hero') {
      placeAt(sh); state.moveT = 1;
    } else {
      fromPose.pos.copy(cam.position); fromPose.tgt.copy(pose.tgt); fromPose.fov = cam.fov;
      placeAt(sh); state.moveT = 0;
    }
    clip(S, sh);
    state.i = i; state.elapsed = 0;
    $('tName').textContent = stop.name; $('tDepth').textContent = stop.depth;
    const cap = $('tCap');
    cap.classList.add('fade');
    setTimeout(() => { cap.textContent = stop.caption; cap.classList.remove('fade'); }, changed ? 250 : 350);
    railBtns.forEach((b, k) => { b.classList.toggle('on', k === i); b.classList.toggle('done', k < i); b.setAttribute('aria-selected', k === i); b.querySelector('i').style.width = '0'; });
    buildLabels(stop);
  }

  function enterTour(i = 0) {
    state.mode = 'tour';
    document.body.classList.add('touring');
    state.playing = !reduced; setPlayIcon();
    go(i, true);
    try { history.replaceState(null, '', '#descent'); } catch (e) {}
    $('tNext').focus({ preventScroll: true });
  }
  function exitTour() {
    state.mode = 'hero';
    document.body.classList.remove('touring', 'micro');
    labelsEl.innerHTML = ''; labelEls = [];
    heroStart();
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    $('go').focus({ preventScroll: true });
  }
  function setPlayIcon() {
    $('tPlayIcon').setAttribute('d', state.playing ? 'M5.5 3v10M10.5 3v10' : 'M5 3l8 5-8 5z');
    $('tPlay').setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
  }
  $('go').onclick = () => enterTour(0);
  $('tEsc').onclick = exitTour;
  $('tPrev').onclick = () => go(state.i - 1);
  $('tNext').onclick = () => go(state.i + 1);
  $('tPlay').onclick = () => { state.playing = !state.playing; setPlayIcon(); };
  rail.onclick = e => { const b = e.target.closest('button'); if (b) go(+b.dataset.i); };
  addEventListener('keydown', e => {
    if (state.mode !== 'tour') return;
    if (e.key === 'Escape') exitTour();
    else if (e.key === 'ArrowRight') go(state.i + 1);
    else if (e.key === 'ArrowLeft') go(state.i - 1);
    else if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('tPlay').click(); }
  });
  // swipe on touch
  let sx = null;
  canvas.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
  canvas.addEventListener('touchend', e => {
    if (sx == null || state.mode !== 'tour') return;
    const dx = e.changedTouches[0].clientX - sx; sx = null;
    if (Math.abs(dx) > 50) go(state.i + (dx < 0 ? 1 : -1));
  });
  document.addEventListener('click', e => {
    const f = e.target.closest('[data-jump]');
    if (f) { const i = STOPS.findIndex(s => s.id === f.dataset.jump); if (i >= 0 && window.__allSets) enterTour(i); else if (i >= 0) location.hash = 'hero'; }
  });
  document.addEventListener('keydown', e => {
    const f = e.target.closest?.('[data-jump]');
    if (f && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); f.click(); }
  });

  // ---------- hero ----------
  const HERO = STOPS.find(s => s.id === 'system');
  function heroStart() {
    switchSet(HERO.set);
    const sh = shotOf(HERO);
    placeAt(sh); clip(SETS[HERO.set], sh); state.moveT = 1;
  }

  // ---------- frame loop ----------
  function fovFor(f) {
    const a = cam.aspect;
    if (a >= 1.25) return f;
    const h = 2 * Math.atan(Math.tan(f * Math.PI / 360) * 1.25 / a) * 180 / Math.PI;
    return Math.min(h, 78);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - state.last) / 1000); state.last = now;
    if (!state.visible && state.mode === 'hero') return;
    if (!SETS[state.set]) return;
    const time = now / 1000;
    const S = SETS[state.set];
    let stopId, t;
    if (state.mode === 'hero') {
      stopId = HERO.id; t = 1;
    } else {
      const stop = STOPS[state.i];
      stopId = stop.id;
      if (state.moveT < 1) state.moveT = Math.min(1, state.moveT + dt / MOVE);
      else if (state.playing) state.elapsed += dt;
      t = clamp01(state.elapsed / DUR);
      railBtns[state.i].querySelector('i').style.width = (t * 100) + '%';
      if (state.playing && state.elapsed > DUR + .3) {
        if (state.i < STOPS.length - 1) go(state.i + 1); else { state.playing = false; setPlayIcon(); }
      }
    }
    // camera: move, then slow drift around the target
    const m = ease(state.moveT);
    const pos = tmp.copy(fromPose.pos).lerp(pose.pos, m);
    const tgt = new THREE.Vector3().copy(fromPose.tgt).lerp(pose.tgt, m);
    if (m >= 1) { pos.copy(pose.pos); tgt.copy(pose.tgt); }
    const drift = reduced ? 0 : (state.mode === 'hero' ? Math.sin(time * .08) * .22 : Math.sin(time * .17) * .035);
    const off = pos.clone().sub(tgt);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), drift);
    cam.position.copy(tgt).add(off);
    cam.lookAt(tgt);
    cam.fov = fovFor(THREE.MathUtils.lerp(fromPose.fov, pose.fov, m));
    // in the hero, slide the drawing away from the title (right on wide screens, up on tall ones)
    if (state.mode === 'hero') {
      const w = ink.w, h = ink.h;
      if (w / h > 1.1) cam.setViewOffset(w, h, -w * .2, -h * .04, w, h);
      else cam.setViewOffset(w, h, 0, h * .2, w, h);
    } else if (cam.view) cam.clearViewOffset();
    cam.updateProjectionMatrix();
    S.update?.(stopId, t, time, dt);
    state.reveal = Math.min(1, state.reveal + dt / (reduced ? .01 : 1.6));
    ink.comp.uniforms.uReveal.value = state.reveal;
    ink.render(time);
    if (state.mode === 'tour') drawLabels(state.moveT >= 1 && state.reveal > .7);
  }

  addEventListener('resize', () => ink.resize());
  new ResizeObserver(() => ink.resize()).observe(canvas);
  const io = new IntersectionObserver(es => { state.visible = es[0].isIntersecting; }, { threshold: 0 });
  io.observe($('hero'));
  const themeMO = new MutationObserver(() => { ink.readPalette(); setStills(); });
  themeMO.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { ink.readPalette(); setStills(); });

  // load: hero set first so the page draws early, then the rest
  (async () => {
    try {
      await loadSet(HERO.set);
      heroStart();
      fromPose.pos.copy(pose.pos); fromPose.tgt.copy(pose.tgt); fromPose.fov = pose.fov;
      $('loading').classList.add('gone');
      requestAnimationFrame(frame);
      for (const n of setNames) if (!SETS[n]) await loadSet(n);
      window.__allSets = true;
      if (location.hash === '#descent') enterTour(0);
    } catch (e) {
      console.error(e);
      $('loading').innerHTML = '<div>The 3D descent could not load. The drawings below are frames from it.</div>';
    }
  })();
  window.__dfr = { go, enterTour, state, ink, SETS };
})();
