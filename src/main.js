import * as THREE from "three";
import { GAME, COLORS, LEVELS, stars } from "./config.js";
import { makeSky, makeLights, makeIsland, makeRock, makeDust, makeEmber } from "./world.js";
import { makeCrab } from "./crab.js";
import { createBoard } from "./board.js";
import { initAudio, setMuted, setMusic, setIntensity, tickAudio, sfx } from "./audio.js";
import { clamp, lerp, prog, eOut, eIO, eBack, rng } from "./rng.js";

// ───────────────────────── renderer & scene ─────────────────────────
const canvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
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

// ───────────────────────── colour worlds ─────────────────────────
// Every island has its own palette; the sky, fog, light and dust blend toward it.
const C = (h) => new THREE.Color(h);
const themeColors = (th) => ({ top: C(th.sky[0]), mid: C(th.sky[1]), hor: C(th.sky[2]), low: C(th.sky[3]), glow: C(th.glow), sun: C(th.sun), hemiS: C(th.hemi[0]), hemiG: C(th.hemi[1]), dust: C(th.dust) });
const THEME_TARGETS = LEVELS.map((l) => themeColors(l.theme));
const themeNow = themeColors(LEVELS[0].theme);
let themeGoal = THEME_TARGETS[0];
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

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w < h ? 60 : 45; // portrait phones need a wider view
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();

// ───────────────────────── hub world ─────────────────────────
const hub = new THREE.Group();
scene.add(hub);

const rock = makeRock();
hub.add(rock);
const heroCrab = makeCrab();
hub.add(heroCrab);
const ember = makeEmber();
scene.add(ember);

// Five islands in an arc, climbing toward the final one at the back.
const ISLAND_SPOTS = [
  { pos: new THREE.Vector3(-19, 1.2, -5), radius: 4.6, seed: 11, mesas: 8 },
  { pos: new THREE.Vector3(-10, 4.2, -17), radius: 5, seed: 23, mesas: 6, pools: 3 },
  { pos: new THREE.Vector3(19, 1.8, -6), radius: 4.8, seed: 31, mesas: 5, pools: 2 },
  { pos: new THREE.Vector3(10, 5, -18), radius: 5, seed: 41, mesas: 4, spire: true },
  { pos: new THREE.Vector3(0, 9, -30), radius: 5.6, seed: 53, mesas: 6, pools: 4, spire: true },
];
const levelIslands = LEVELS.map((lvl, i) => {
  const s = ISLAND_SPOTS[i];
  const island = makeIsland({ seed: s.seed, radius: s.radius, mesas: s.mesas, pools: s.pools ?? 1, crystals: 5, accent: lvl.accent, spire: s.spire, pal: lvl.theme });
  island.userData.home = s.pos.clone();
  island.position.copy(s.pos).add(new THREE.Vector3(0, -40, 0));
  hub.add(island);
  return island;
});
const debris = [];
{
  const r = rng(5);
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, d = 24 + r() * 26;
    const island = makeIsland({ seed: 100 + i, radius: 1.2 + r() * 2.2, depth: 2 + r() * 3, mesas: 2 + Math.floor(r() * 3), pools: r() < 0.5 ? 1 : 0, crystals: 1 });
    island.userData.home = new THREE.Vector3(Math.cos(a) * d, -4 + r() * 16, Math.sin(a) * d - 10);
    island.position.copy(island.userData.home).add(new THREE.Vector3(0, -40, 0));
    island.userData.delay = r() * 1.2;
    hub.add(island);
    debris.push(island);
  }
}

// ───────────────────────── UI ─────────────────────────
const $ = (id) => document.getElementById(id);
const ui = {
  gate: $("gate"),
  intro: $("intro"), line1: $("line1"), line2: $("line2"),
  title: $("title"), wordmark: $("wordmark"), tagline: $("tagline"), start: $("start"),
  select: $("select"), levelName: $("level-name"), levelTag: $("level-tag"), levelMeta: $("level-meta"), dots: $("dots"), play: $("play"), levelNum: $("level-num"),
  hud: $("hud"), time: $("time"), score: $("score"), goal: $("goal"), shells: $("shells"), hudLevel: $("hud-level"), toast: $("toast"),
  results: $("results"), resultScore: $("result-score"), resultReason: $("result-reason"), resultBest: $("result-best"), resultStars: $("result-stars"), resultUnlock: $("result-unlock"), nextIsland: $("next-island"),
  skip: $("skip"), mute: $("mute"),
};
ui.line1.textContent = GAME.introLines[0];
ui.line2.textContent = GAME.introLines[1];
ui.wordmark.innerHTML = [...GAME.name].map((c, i) => `<span style="transition-delay:${i * 70}ms">${c}</span>`).join("");
ui.tagline.textContent = GAME.tagline;
ui.dots.innerHTML = LEVELS.map(() => "<i></i>").join("");

const show = (...els) => [ui.gate, ui.intro, ui.title, ui.select, ui.hud, ui.results].forEach((el) => (el.hidden = !els.includes(el)));

let toastTimer = 0;
function toast(text, color = "var(--ink)") {
  ui.toast.textContent = text;
  ui.toast.style.color = color;
  ui.toast.classList.add("on");
  toastTimer = 1.1;
}

const store = {
  get(k) { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } },
  set(k, v) { try { localStorage.setItem(k, String(v)); } catch { /* storage blocked */ } },
};
// Progress: beat an island's goal to unlock the next. Add ?all to the URL to open every island.
const OPEN_ALL = new URLSearchParams(location.search).has("all");
const best = (i) => store.get(`crabb-best-${LEVELS[i].id}`);
const unlocked = (i) => OPEN_ALL || i === 0 || best(i - 1) >= LEVELS[i - 1].goal;
const highest = () => { let i = 0; while (i + 1 < LEVELS.length && unlocked(i + 1)) i++; return i; };
const starText = (n) => "★".repeat(n) + "☆".repeat(3 - n);

// ───────────────────────── state machine ─────────────────────────
const S = { mode: "gate", t: 0, level: 0, board: null, camPos: new THREE.Vector3(), camLook: new THREE.Vector3(), introDone: false, titleShown: false, played: new Set() };
const camTarget = { pos: new THREE.Vector3(0, 3.2, 7), look: new THREE.Vector3(0, 3.4, 0) };
camera.position.copy(camTarget.pos);
S.camPos.copy(camTarget.pos);
S.camLook.copy(camTarget.look);

const INTRO_END = 14.8;
function cue(name, at) {
  if (S.t >= at && !S.played.has(name)) { S.played.add(name); return true; }
  return false;
}

function intro(dt) {
  const t = S.t;
  // Text cards.
  ui.line1.classList.toggle("on", t > 1.6 && t < 4.4);
  ui.line2.classList.toggle("on", t > 4.8 && t < 7.6);

  // Ember: hangs in the dusk, then falls onto the rock.
  const fall = eIO(prog(t, 7.6, 8.8));
  ember.visible = t < 8.9;
  ember.position.set(Math.sin(t * 0.7) * 0.15 * (1 - fall), lerp(3.4, 0.35, fall), 0);
  const pulse = 1 + Math.sin(t * 3) * 0.12;
  ember.userData.core.scale.setScalar(pulse);
  ember.userData.halo.scale.setScalar(pulse * (1.2 + Math.sin(t * 1.7) * 0.2));
  ember.rotation.y += dt * 0.8;
  ember.userData.light.intensity = 6 + Math.sin(t * 3) * 2;

  // Rock and crab arrive when the ember lands.
  const land = prog(t, 8.8, 9.6);
  rock.visible = t > 8.6;
  rock.scale.setScalar(Math.max(0.001, eBack(prog(t, 8.6, 9.2))));
  heroCrab.visible = t > 8.8;
  heroCrab.scale.setScalar(Math.max(0.001, eBack(land)));
  for (const hb of [0.35, 2.45, 4.55, 6.65]) if (cue(`hb${hb}`, hb)) sfx.heartbeat();
  if (cue("line1", 1.6)) sfx.ember();
  if (cue("line2", 4.8)) sfx.ember();
  if (cue("fall", 7.6)) sfx.fall();
  if (cue("land", 8.85)) sfx.land();
  if (cue("snap1", 9.9)) { heroCrab.userData.snap(); sfx.snap(); }
  if (cue("snap2", 10.25)) { heroCrab.userData.snap(); sfx.snap(); }

  // Camera: dusk → close-up on the crab → the big pull-back reveal.
  const close = eIO(prog(t, 7.8, 9.4));
  const reveal = eIO(prog(t, 10.6, 14.4));
  const p0 = new THREE.Vector3(0, 3.2, 7), l0 = new THREE.Vector3(0, 3.4, 0);
  const p1 = new THREE.Vector3(0.6, 1.1, 3.8), l1 = new THREE.Vector3(0, 0.55, 0);
  const p2 = new THREE.Vector3(0, 9.5, 31), l2 = new THREE.Vector3(0, 3.2, -7);
  camTarget.pos.copy(p0).lerp(p1, close).lerp(p2, reveal);
  camTarget.look.copy(l0).lerp(l1, close).lerp(l2, reveal);
  if (cue("riser", 10.4)) sfx.riser();

  // Islands rise from the depths during the reveal.
  levelIslands.forEach((isl, i) => {
    const k = eOut(prog(t, 10.9 + i * 0.25, 13.4 + i * 0.25));
    isl.position.copy(isl.userData.home).add(new THREE.Vector3(0, -40 * (1 - k), 0));
  });
  debris.forEach((isl) => {
    const k = eOut(prog(t, 10.8 + isl.userData.delay, 14 + isl.userData.delay));
    isl.position.copy(isl.userData.home).add(new THREE.Vector3(0, -40 * (1 - k), 0));
  });

  if (cue("title", 12.6)) {
    show(ui.title);
    sfx.title();
    setMusic("menu");
    requestAnimationFrame(() => { ui.wordmark.classList.add("on"); ui.title.classList.add("on"); });
  }
  if (t >= INTRO_END) finishIntro();
}

function finishIntro() {
  if (S.introDone) return;
  S.introDone = true;
  S.t = INTRO_END;
  ["land", "fall", "snap1", "snap2", "riser", "title", "line1", "line2"].forEach((n) => S.played.add(n));
  setMusic("menu");
  ember.visible = false;
  rock.visible = heroCrab.visible = true;
  rock.scale.setScalar(1);
  heroCrab.scale.setScalar(1);
  [...levelIslands, ...debris].forEach((isl) => isl.position.copy(isl.userData.home));
  camTarget.pos.set(0, 9.5, 31);
  camTarget.look.set(0, 3.2, -7);
  show(ui.title);
  ui.wordmark.classList.add("on");
  ui.title.classList.add("on");
  ui.skip.hidden = true;
  S.mode = "title";
}

function gotoSelect(i = S.level) {
  if (S.mode === "select" && i !== S.level) sfx.swish();
  S.mode = "select";
  setMusic("menu");
  S.level = (i + LEVELS.length) % LEVELS.length;
  const lvl = LEVELS[S.level];
  const open = unlocked(S.level);
  themeGoal = THEME_TARGETS[S.level];
  ui.levelNum.textContent = `Island ${S.level + 1} of ${LEVELS.length}`;
  ui.levelName.textContent = lvl.name;
  ui.levelName.style.color = "#" + new THREE.Color(lvl.accent).getHexString();
  ui.levelTag.textContent = open ? lvl.tagline : `Locked. Score ${LEVELS[S.level - 1].goal} on ${LEVELS[S.level - 1].name} to open it.`;
  const b = best(S.level);
  ui.levelMeta.innerHTML = open
    ? `<span class="stars">${starText(stars(lvl, b))}</span> Goal ${lvl.goal} · Best ${b}`
    : `<span class="stars">🔒</span>`;
  ui.play.textContent = open ? "Play" : "Locked";
  ui.play.disabled = !open;
  ui.select.classList.toggle("locked", !open);
  [...ui.dots.children].forEach((d, k) => { d.classList.toggle("on", k === S.level); d.classList.toggle("done", stars(LEVELS[k], best(k)) > 0); });
  const home = levelIslands[S.level].userData.home;
  camTarget.pos.copy(home).add(new THREE.Vector3(0, 5.5, 15));
  camTarget.look.copy(home).add(new THREE.Vector3(0, 0.5, 0));
  show(ui.select);
}

function startLevel() {
  if (!unlocked(S.level)) { sfx.locked(); return; }
  const lvl = LEVELS[S.level];
  themeGoal = THEME_TARGETS[S.level];
  if (S.board) scene.remove(S.board.group);
  hub.visible = false;
  S.board = createBoard(lvl, {
    onHop: () => sfx.hop(),
    onCatch: (kind, pts) => {
      if (kind === "net") { sfx.net(); toast(`Caught in a net! ${pts}`, "var(--danger)"); }
      else if (kind === "sunfly") { sfx.eat(); sfx.golden(); toast(`Sunfly! +${pts}`, "var(--gold)"); }
      else { sfx.eat(); toast(`+${pts}`, "var(--toxic)"); }
    },
    onWarn: (what) => {
      if (what === "vulture") { sfx.screech(); toast("Vulture! Move!", "var(--danger)"); }
      else { sfx.tide(); toast("Toxic tide rising!", "var(--toxic)"); }
    },
    onCrack: (d) => d <= 2 && sfx.crack(),
    onFall: (d) => d <= 3 && sfx.crumble(),
    onDive: () => sfx.dive(),
    onStrike: () => sfx.strike(),
    onSlide: () => sfx.slide(),
    onVent: (d) => d <= 3 && sfx.vent(),
    onErupt: (d) => d <= 4 && sfx.erupt(),
    onGoal: () => { sfx.goal(); toast(S.level < LEVELS.length - 1 ? "Goal! Next island unlocked" : "Goal reached!", "var(--gold)"); ui.goal.classList.add("hit"); },
    onHurt: (left, why) => { sfx.hurt(); toast({ vulture: "Snatched!", tide: "Burned by the tide!", lava: "Scorched!", crumble: "The ground gave way!" }[why] || "Ouch!", "var(--danger)"); renderShells(left); },
    onEnd: (score, reason) => setTimeout(() => results(score, reason), 900),
  });
  scene.add(S.board.group);
  scene.fog.near = 16; scene.fog.far = 70;
  S.camScale = S.board.radius / 3;
  camTarget.pos.set(0, 10 * S.camScale, 9.5 * S.camScale);
  camTarget.look.set(0, 0, 0.8);
  ui.hudLevel.textContent = lvl.name;
  ui.goal.textContent = `Goal ${lvl.goal}`;
  ui.goal.classList.remove("hit");
  renderShells(3);
  show(ui.hud);
  ui.mute.hidden = true;
  ui.skip.hidden = true;
  S.mode = "play";
  S.lastTick = 99;
  setIntensity(0);
  setMusic("play");
  sfx.start();
}

function renderShells(left) {
  ui.shells.innerHTML = [0, 1, 2].map((i) => `<i class="${i >= left ? "lost" : ""}" style="color:var(--rust)">◆</i>`).join("");
}

function results(score, reason) {
  if (S.mode !== "play") return;
  S.mode = "results";
  setMusic("results");
  sfx.over();
  const lvl = LEVELS[S.level];
  const key = `crabb-best-${lvl.id}`;
  const prev = store.get(key);
  const wasOpen = S.level + 1 < LEVELS.length && unlocked(S.level + 1);
  if (score > prev) store.set(key, score);
  const n = stars(lvl, score);
  ui.resultReason.textContent = reason;
  ui.resultScore.textContent = String(score);
  ui.resultStars.textContent = starText(n);
  ui.resultStars.className = "result-stars s" + n;
  ui.resultBest.textContent = score > prev ? "New best on this island!" : `Best on this island: ${prev}`;
  const next = S.level + 1 < LEVELS.length && unlocked(S.level + 1);
  ui.resultUnlock.hidden = false;
  if (next && !wasOpen) ui.resultUnlock.textContent = `New island unlocked: ${LEVELS[S.level + 1].name}!`;
  else if (n === 0) ui.resultUnlock.textContent = `Score ${lvl.goal} to earn a star${S.level + 1 < LEVELS.length ? " and open the next island" : ""}.`;
  else if (S.level === LEVELS.length - 1 && n > 0) ui.resultUnlock.textContent = "You conquered Ember Core. Go for 3 stars everywhere.";
  else ui.resultUnlock.hidden = true;
  ui.nextIsland.hidden = !next;
  if (next && !wasOpen) setTimeout(() => sfx.goal(), 700);
  show(ui.results);
}

function backToIslands() {
  if (S.board) { scene.remove(S.board.group); S.board = null; }
  hub.visible = true;
  scene.fog.near = 40; scene.fog.far = 150;
  ui.mute.hidden = false;
  gotoSelect(S.level);
}

// ───────────────────────── input ─────────────────────────
function enter() {
  if (S.mode !== "gate") return;
  initAudio();
  setMuted(ui.mute.getAttribute("aria-pressed") !== "true");
  setMusic("intro");
  S.mode = "intro";
  S.t = 0;
  S.played.clear();
  show(ui.intro);
  ui.skip.hidden = false;
}
$("enter").addEventListener("click", enter);
// Any first tap also unlocks sound (covers reduced-motion visitors who skip the gate).
window.addEventListener("pointerdown", () => initAudio(), { once: true });

ui.skip.addEventListener("click", () => { sfx.click(); finishIntro(); });
ui.mute.addEventListener("click", () => {
  initAudio();
  const next = ui.mute.getAttribute("aria-pressed") !== "true";
  ui.mute.setAttribute("aria-pressed", String(next));
  setMuted(!next);
  ui.mute.textContent = next ? "Sound: on" : "Sound: off";
});
ui.start.addEventListener("click", () => { sfx.click(); gotoSelect(highest()); });
$("prev").addEventListener("click", () => { sfx.click(); gotoSelect(S.level - 1); });
$("next").addEventListener("click", () => { sfx.click(); gotoSelect(S.level + 1); });
$("play").addEventListener("click", () => { sfx.click(); startLevel(); });
$("again").addEventListener("click", () => { sfx.click(); startLevel(); });
$("islands").addEventListener("click", () => { sfx.click(); backToIslands(); });
ui.nextIsland.addEventListener("click", () => { sfx.click(); S.level += 1; startLevel(); });
$("quit").addEventListener("click", () => { sfx.click(); backToIslands(); });
document.querySelectorAll("#pad button").forEach((b) => b.addEventListener("click", () => S.board?.move(b.dataset.dir)));

const KEYMAP = { q: "NW", w: "NE", a: "W", d: "E", z: "SW", x: "SE", arrowleft: "W", arrowright: "E" };
let lastSide = "E";
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (S.mode === "gate" && (k === "enter" || k === " ")) return enter();
  if (S.mode === "intro" && (k === "enter" || k === " " || k === "escape")) return finishIntro();
  if (S.mode === "title" && k === "enter") return gotoSelect(highest());
  if (S.mode === "select") {
    if (k === "arrowleft") return gotoSelect(S.level - 1);
    if (k === "arrowright") return gotoSelect(S.level + 1);
    if (k === "enter") return startLevel();
  }
  if (S.mode !== "play" || !S.board) return;
  let dir = KEYMAP[k];
  if (k === "arrowup") dir = lastSide === "W" ? "NW" : "NE";
  if (k === "arrowdown") dir = lastSide === "W" ? "SW" : "SE";
  if (dir) {
    e.preventDefault();
    if (dir.includes("W")) lastSide = "W"; else if (dir.includes("E")) lastSide = "E";
    S.board.move(dir);
  }
});

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
canvas.addEventListener("pointerdown", (e) => {
  if (S.mode !== "play" || !S.board) return;
  ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(S.board.tileMeshes.filter((m) => m.visible), false)[0];
  if (hit) S.board.moveTo(hit.object.userData.q, hit.object.userData.r);
});

// ───────────────────────── loop ─────────────────────────
const clock = new THREE.Clock();
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
if (reduced) finishIntro();

function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  S.t += dt;

  if (S.mode === "gate") { S.t = 0.2 + (S.t % 6); intro(dt); }
  if (S.mode === "intro") intro(dt);

  // Gentle idle life in the hub.
  if (hub.visible) {
    const time = clock.elapsedTime;
    [...levelIslands, ...debris].forEach((isl, i) => {
      if (S.mode !== "intro" && S.mode !== "gate") isl.position.y = isl.userData.home.y + Math.sin(time * 0.6 + i) * 0.35;
      isl.rotation.y = Math.sin(time * 0.15 + i) * 0.08 + (S.mode === "select" && levelIslands[S.level] === isl ? time * 0.15 : 0);
    });
    heroCrab.userData.update(dt);
    if (S.mode === "title") {
      // Slow drift around the scene behind the title.
      const a = time * 0.05;
      camTarget.pos.set(Math.sin(a) * 6, 9.5 + Math.sin(time * 0.3) * 0.6, 31 - Math.abs(Math.sin(a)) * 2);
    }
  }

  if (S.mode === "play" && S.board) {
    S.board.update(dt);
    const g = S.board.game;
    ui.time.textContent = String(Math.ceil(g.time));
    ui.time.style.color = g.time < 10 ? "var(--danger)" : "";
    ui.score.textContent = String(g.score).padStart(3, "0");
    setIntensity((20 - g.time) / 20);
    const secs = Math.ceil(g.time);
    if (secs <= 5 && secs >= 1 && secs !== S.lastTick && !g.over) sfx.tick(secs === 1);
    S.lastTick = secs;
    // Follow the crab a little so the board feels alive.
    const c = S.board.crab.position;
    camTarget.pos.set(c.x * 0.35, 10 * S.camScale, 9.5 * S.camScale + c.z * 0.35);
    camTarget.look.set(c.x * 0.5, 0, 0.8 + c.z * 0.5);
  }
  if (S.mode === "results" && S.board) S.board.update(dt);

  if (toastTimer > 0 && (toastTimer -= dt) <= 0) ui.toast.classList.remove("on");

  dust.userData.update(dt);
  blendTheme(S.mode === "intro" ? 1 : 1 - Math.exp(-dt * 2));

  // Smooth camera follow (the intro drives targets frame-exact, so snap there).
  const k = S.mode === "intro" ? 1 : 1 - Math.exp(-dt * 2.6);
  S.camPos.lerp(camTarget.pos, k);
  S.camLook.lerp(camTarget.look, k);
  camera.position.copy(S.camPos);
  camera.lookAt(S.camLook);

  renderer.render(scene, camera);
  tickAudio();
  requestAnimationFrame(frame);
}

show(ui.gate);
ui.skip.hidden = true;
rock.visible = heroCrab.visible = false;
requestAnimationFrame(frame);

// Test hooks for automated screenshots (harmless in production).
window.__crabb = { seek: (t) => { S.t = t; }, enter, finishIntro, gotoSelect, startLevel, state: S };
