// The Crabb world behind the waitlist: the same intro as the game (heartbeat,
// falling ember, the crab landing on its rock, the big reveal of the islands),
// then camera shots that follow the page as you scroll.
import * as THREE from 'three';
import { LEVELS } from './game.js';
import { makeSky, makeLights, makeIsland, makeRock, makeDust, makeEmber } from './world.js';
import { makeCrab } from './crab.js';
import { initAudio, setMuted, setVolume, setMusic, tickAudio, sfx } from './audio.js';
import { lerp, prog, eOut, eIO, eBack, rng } from './rng.js';

export const INTRO_END = 14.8;

export function createScene(canvas, { reducedMotion = false, hooks = {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x5a2448, 40, 150);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 900);
  const sky = makeSky();
  scene.add(sky);
  const lights = makeLights(scene);
  const dust = makeDust();
  scene.add(dust);

  // Colour worlds: the sky, fog, light and dust blend toward an island's palette.
  const C = (h) => new THREE.Color(h);
  const themeColors = (th) => ({ top: C(th.sky[0]), mid: C(th.sky[1]), hor: C(th.sky[2]), low: C(th.sky[3]), glow: C(th.glow), sun: C(th.sun), hemiS: C(th.hemi[0]), hemiG: C(th.hemi[1]), dust: C(th.dust) });
  const THEMES = LEVELS.map((l) => themeColors(l.theme));
  const themeNow = themeColors(LEVELS[0].theme);
  let themeGoal = THEMES[0];
  function blendTheme(k) {
    for (const key in themeNow) themeNow[key].lerp(themeGoal[key], k);
    const u = sky.material.uniforms;
    u.top.value.copy(themeNow.top); u.mid.value.copy(themeNow.mid); u.hor.value.copy(themeNow.hor); u.low.value.copy(themeNow.low); u.sunCol.value.copy(themeNow.glow);
    scene.fog.color.copy(themeNow.mid);
    lights.sun.color.copy(themeNow.sun);
    lights.hemi.color.copy(themeNow.hemiS); lights.hemi.groundColor.copy(themeNow.hemiG);
    dust.material.color.copy(themeNow.dust);
  }
  blendTheme(1);

  // Hub: the rock, the hero crab and five islands, plus floating debris.
  const hub = new THREE.Group();
  scene.add(hub);
  const rock = makeRock();
  hub.add(rock);
  const crab = makeCrab();
  hub.add(crab);
  const ember = makeEmber();
  scene.add(ember);

  const SPOTS = [
    { pos: new THREE.Vector3(-19, 1.2, -5), radius: 4.6, seed: 11, mesas: 8 },
    { pos: new THREE.Vector3(-10, 4.2, -17), radius: 5, seed: 23, mesas: 6, pools: 3 },
    { pos: new THREE.Vector3(19, 1.8, -6), radius: 4.8, seed: 31, mesas: 5, pools: 2 },
    { pos: new THREE.Vector3(10, 5, -18), radius: 5, seed: 41, mesas: 4, spire: true },
    { pos: new THREE.Vector3(0, 9, -30), radius: 5.6, seed: 53, mesas: 6, pools: 4, spire: true },
  ];
  const islands = LEVELS.map((lvl, i) => {
    const s = SPOTS[i];
    const isl = makeIsland({ seed: s.seed, radius: s.radius, mesas: s.mesas, pools: s.pools ?? 1, crystals: 5, accent: lvl.accent, spire: s.spire, pal: lvl.theme });
    isl.userData.home = s.pos.clone();
    hub.add(isl);
    return isl;
  });
  const debris = [];
  {
    const r = rng(5);
    for (let i = 0; i < 9; i++) {
      const a = r() * Math.PI * 2, d = 24 + r() * 26;
      const isl = makeIsland({ seed: 100 + i, radius: 1.2 + r() * 2.2, depth: 2 + r() * 3, mesas: 2 + Math.floor(r() * 3), pools: r() < 0.5 ? 1 : 0, crystals: 1 });
      isl.userData.home = new THREE.Vector3(Math.cos(a) * d, -4 + r() * 16, Math.sin(a) * d - 10);
      isl.userData.delay = r() * 1.2;
      hub.add(isl);
      debris.push(isl);
    }
  }

  // Camera shots. Each is a position, a point to look at and an island palette.
  const SHOTS = {
    gate: { pos: [0, 3.2, 7], look: [0, 3.4, 0], theme: 0 },
    hero: { pos: [0, 9.5, 31], look: [0, 3.2, -7], theme: 0, sway: 1 },
    join: { pos: [-4.6, 2.6, 6.8], look: [-1.6, 1.0, 0], theme: 0, sway: 0.3 },
    crabs: { pos: [0.9, 1.25, 4.1], look: [0, 0.62, 0], theme: 0, sway: 0.2 },
    plan: { pos: [0, 46, 16], look: [0, 0, -10], theme: 4, sway: 0.5 },
    final: { pos: [0, 9.5, 31], look: [0, 3.2, -7], theme: 0, sway: 1 },
  };
  islands.forEach((isl, i) => {
    const h = isl.userData.home;
    SHOTS['island' + i] = { pos: [h.x * 0.85, h.y + 5.5, h.z + 15], look: [h.x, h.y + 0.5, h.z], theme: i, sway: 0.4 };
  });

  const cam = { pos: new THREE.Vector3(...SHOTS.gate.pos), look: new THREE.Vector3(...SHOTS.gate.look) };
  const camGoal = { pos: cam.pos.clone(), look: cam.look.clone(), sway: 0 };
  camera.position.copy(cam.pos);

  // Intro state: the timeline runs on S.t and fires each cue once.
  const S = { mode: 'gate', t: 0, played: new Set(), shot: 'gate' };
  const cue = (name, at) => (S.t >= at && !S.played.has(name) ? (S.played.add(name), true) : false);

  function setHidden(hidden) {
    // Before the intro: islands sit far below, rock and crab are hidden.
    [...islands, ...debris].forEach((isl) => isl.position.copy(isl.userData.home).add(new THREE.Vector3(0, hidden ? -40 : 0, 0)));
    rock.visible = crab.visible = !hidden;
    rock.scale.setScalar(1);
    crab.scale.setScalar(1);
    ember.visible = hidden;
  }
  setHidden(true);

  function introFrame(dt) {
    const t = S.t;
    hooks.onIntroTime?.(t);
    const fall = eIO(prog(t, 7.6, 8.8));
    ember.visible = t < 8.9;
    ember.position.set(Math.sin(t * 0.7) * 0.15 * (1 - fall), lerp(3.4, 0.35, fall), 0);
    const pulse = 1 + Math.sin(t * 3) * 0.12;
    ember.userData.core.scale.setScalar(pulse);
    ember.userData.halo.scale.setScalar(pulse * (1.2 + Math.sin(t * 1.7) * 0.2));
    ember.rotation.y += dt * 0.8;
    ember.userData.light.intensity = 6 + Math.sin(t * 3) * 2;

    rock.visible = t > 8.6;
    rock.scale.setScalar(Math.max(0.001, eBack(prog(t, 8.6, 9.2))));
    crab.visible = t > 8.8;
    crab.scale.setScalar(Math.max(0.001, eBack(prog(t, 8.8, 9.6))));
    for (const hb of [0.35, 2.45, 4.55, 6.65]) if (cue('hb' + hb, hb)) sfx.heartbeat();
    if (cue('line1', 1.6)) sfx.ember();
    if (cue('line2', 4.8)) sfx.ember();
    if (cue('fall', 7.6)) sfx.fall();
    if (cue('land', 8.85)) sfx.land();
    if (cue('snap1', 9.9)) { crab.userData.snap(); sfx.snap(); }
    if (cue('snap2', 10.25)) { crab.userData.snap(); sfx.snap(); }
    if (cue('riser', 10.4)) sfx.riser();

    const close = eIO(prog(t, 7.8, 9.4));
    const reveal = eIO(prog(t, 10.6, 14.4));
    const p0 = new THREE.Vector3(0, 3.2, 7), l0 = new THREE.Vector3(0, 3.4, 0);
    const p1 = new THREE.Vector3(0.6, 1.1, 3.8), l1 = new THREE.Vector3(0, 0.55, 0);
    const p2 = new THREE.Vector3(...SHOTS.hero.pos), l2 = new THREE.Vector3(...SHOTS.hero.look);
    camGoal.pos.copy(p0).lerp(p1, close).lerp(p2, reveal);
    camGoal.look.copy(l0).lerp(l1, close).lerp(l2, reveal);

    islands.forEach((isl, i) => {
      const k = eOut(prog(t, 10.9 + i * 0.25, 13.4 + i * 0.25));
      isl.position.copy(isl.userData.home).add(new THREE.Vector3(0, -40 * (1 - k), 0));
    });
    debris.forEach((isl) => {
      const k = eOut(prog(t, 10.8 + isl.userData.delay, 14 + isl.userData.delay));
      isl.position.copy(isl.userData.home).add(new THREE.Vector3(0, -40 * (1 - k), 0));
    });

    if (cue('title', 12.6)) { sfx.title(); setMusic('menu'); hooks.onTitle?.(); }
    if (t >= INTRO_END) finishIntro();
  }

  function finishIntro() {
    if (S.mode === 'live') return;
    const wasIntro = S.mode === 'intro';
    S.mode = 'live';
    S.t = INTRO_END;
    setHidden(false);
    setMusic('menu');
    if (!wasIntro || !S.played.has('title')) hooks.onTitle?.();
    hooks.onIntroEnd?.();
    setShot(S.shot === 'gate' ? 'hero' : S.shot, true);
  }

  function setShot(name, force) {
    if (!SHOTS[name]) return;
    S.shot = name;
    if (S.mode !== 'live' && !force) return;
    const s = SHOTS[name];
    camGoal.pos.set(...s.pos);
    camGoal.look.set(...s.look);
    camGoal.sway = s.sway || 0;
    themeGoal = THEMES[s.theme];
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 62 : 45;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  // Main loop.
  const clock = new THREE.Clock();
  let time = 0, snapIn = 4;
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    time += dt;
    if (S.mode === 'intro') { S.t += dt; introFrame(dt); }

    if (S.mode === 'live') {
      // The crab idles on its rock and snaps now and then.
      crab.rotation.y = Math.sin(time * 0.35) * 0.5;
      if ((snapIn -= dt) <= 0) { crab.userData.snap(); snapIn = 3 + Math.random() * 4; }
      islands.forEach((isl, i) => { isl.position.y = isl.userData.home.y + Math.sin(time * 0.6 + i) * 0.35; isl.rotation.y += dt * 0.02; });
      debris.forEach((isl, i) => { isl.position.y = isl.userData.home.y + Math.sin(time * 0.5 + i * 1.7) * 0.5; });
    }
    crab.userData.update(dt);
    dust.userData.update?.(dt);
    blendTheme(S.mode === 'intro' ? 1 : 1 - Math.exp(-dt * 1.6));

    // Smooth camera with a gentle drift.
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * (S.mode === 'intro' ? 6 : 2.2));
    const sway = reducedMotion ? 0 : camGoal.sway;
    const target = camGoal.pos.clone().add(new THREE.Vector3(Math.sin(time * 0.17) * 1.2 * sway, Math.sin(time * 0.23) * 0.4 * sway, 0));
    cam.pos.lerp(target, k);
    cam.look.lerp(camGoal.look, k);
    camera.position.copy(cam.pos);
    camera.lookAt(cam.look);

    renderer.render(scene, camera);
    tickAudio();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  let soundOn = true;
  return {
    // Start the intro (call from a click so sound can play).
    playIntro() {
      if (S.mode !== 'gate') return;
      if (soundOn) initAudio();
      setMuted(!soundOn);
      setMusic('intro');
      if (reducedMotion) return finishIntro();
      S.mode = 'intro';
    },
    skipIntro: finishIntro,
    get mode() { return S.mode; },
    setShot,
    setClan(clan) {
      crab.userData.shellMat.color.set(clan.shell);
      crab.userData.darkMat.color.set(clan.dark);
      if (S.mode === 'live') { crab.userData.snap(); sfx.snap(); }
    },
    sound(on) {
      soundOn = on;
      if (on) initAudio();
      setMuted(!on);
    },
    setVolume,
    click: () => sfx.click(),
    swish: () => sfx.swish(),
    goal: () => sfx.goal(),
    // Test hook
    _seek(t) { S.mode = 'intro'; S.t = t; },
  };
}
