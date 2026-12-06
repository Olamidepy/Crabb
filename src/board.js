import * as THREE from "three";
import { COLORS } from "./config.js";
import { makeCrab, makeVulture } from "./crab.js";
import { rng, clamp, eOut } from "./rng.js";
import { makeSea } from "./world.js";

// Pointy-top hex grid in axial coordinates (q, r).
const SQ3 = Math.sqrt(3);
export const DIRS = { E: [1, 0], W: [-1, 0], NE: [1, -1], NW: [0, -1], SE: [0, 1], SW: [-1, 1] };
const key = (q, r) => `${q},${r}`;
const toWorld = (q, r, s = 1.04) => new THREE.Vector3(s * SQ3 * (q + r / 2), 0, s * 1.5 * r);

const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, ...extra });

const PREY = {
  beetle: { points: 10, color: 0x92ff5f, life: 7 },
  sunfly: { points: 50, color: 0xffc23d, life: 4.5 },
  net: { points: -30, color: 0xffc23d, life: 5 }, // looks golden: it's a trap
};

export function createBoard(level, hooks) {
  const group = new THREE.Group();
  const R = level.radius || 3; // board radius in hexes (3 → 37 tiles, 4 → 61)
  const th = level.theme;
  const holes = new Set((level.holes || []).map(([q, r]) => key(q, r)));
  const rand = rng(Date.now() & 0xffff);
  const tiles = new Map();
  const tileMeshes = [];

  const sea = makeSea(160, 60);
  sea.material.color.setHex(th.sea);
  sea.material.emissive.setHex(th.seaGlow);
  sea.material.emissiveIntensity = th.seaGlowI;
  sea.position.y = -1.2;
  group.add(sea);

  for (let q = -R; q <= R; q++) {
    for (let r = Math.max(-R, -q - R); r <= Math.min(R, -q + R); r++) {
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(-q - r));
      if (holes.has(key(q, r))) continue;
      const ice = ring > 0 && rand() < (level.ice || 0);
      const h = 0.7 + rand() * 0.25;
      const geo = new THREE.CylinderGeometry(0.98, 1.0, h, 6, 1);
      geo.translate(0, -h / 2, 0);
      const color = ice
        ? new THREE.Color(0xd8f6ff).lerp(new THREE.Color(0x9fe8ff), rand() * 0.4)
        : new THREE.Color(th.tiles[Math.floor(rand() * th.tiles.length)]).lerp(new THREE.Color(th.sand), ring === 0 ? 0.25 : rand() * 0.25);
      const m = new THREE.Mesh(geo, ice ? flat(color, { roughness: 0.1, metalness: 0.25, emissive: 0x8fe6ff, emissiveIntensity: 0.28 }) : flat(color));
      const pos = toWorld(q, r);
      m.position.copy(pos);
      m.position.y = (rand() - 0.5) * 0.12;
      m.castShadow = m.receiveShadow = true;
      m.userData = { q, r };
      group.add(m);
      tileMeshes.push(m);
      tiles.set(key(q, r), { q, r, ring, ice, mesh: m, baseY: m.position.y, baseColor: color.clone(), baseEmissive: m.material.emissive.clone(), state: "solid", timer: 0, toxic: 0, vent: null });
    }
  }

  const crab = makeCrab();
  crab.scale.setScalar(1.05);
  group.add(crab);
  const player = { q: 0, r: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), hop: 1, stun: 0, invuln: 0, facing: 1 };
  crab.position.copy(toWorld(0, 0));

  // One bird per vulture slot. The second one hunts where the crab is heading.
  const birds = [];
  for (let i = 0; i < (level.vultures || 1); i++) {
    const mesh = makeVulture();
    mesh.visible = false;
    group.add(mesh);
    const shadowMat = new THREE.MeshBasicMaterial({ color: 0x120814, transparent: true, opacity: 0, depthWrite: false });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 20), shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    group.add(shadow);
    birds.push({ i, mesh, shadow, shadowMat, strike: null, next: level.vultureEvery * (1 + i * 0.55), phase: i * Math.PI });
  }

  const game = {
    score: 0, shells: 3, time: level.seconds, over: false, t: 0,
    prey: [],
    nextPrey: 0.4, nextCrumble: level.crumbleEvery, nextTide: level.tideEvery || Infinity, tide: 0,
    nextVent: level.ventEvery || Infinity, goalHit: false,
  };

  const tileAt = (q, r) => tiles.get(key(q, r));
  const solid = (t) => t && (t.state === "solid" || t.state === "cracking");
  const freeTiles = () => [...tiles.values()].filter((t) => t.state === "solid" && !(t.q === player.q && t.r === player.r) && !game.prey.some((p) => p.q === t.q && p.r === t.r));

  function hurt(reason) {
    if (player.invuln > 0 || game.over) return;
    game.shells -= 1;
    player.invuln = 1.3;
    crab.userData.state.hurt = 1.2;
    hooks.onHurt?.(game.shells, reason);
    if (game.shells <= 0) return end("Out of shells");
    // Respawn on the nearest solid tile.
    const safe = [...tiles.values()].filter((t) => t.state === "solid" && t.toxic <= 0 && !t.vent && !t.ice).sort((a, b) => a.ring - b.ring)[0];
    if (safe) {
      player.q = safe.q; player.r = safe.r;
      player.hop = 1;
      crab.position.copy(toWorld(safe.q, safe.r)).setY(safe.mesh.position.y);
    }
  }

  function end(reason) {
    if (game.over) return;
    game.over = true;
    hooks.onEnd?.(game.score, reason);
  }

  function spawnPrey() {
    const free = freeTiles();
    if (!free.length) return;
    const t = free[Math.floor(rand() * free.length)];
    const roll = rand();
    const kind = roll < 0.14 ? "sunfly" : roll < 0.24 + level.vultureEvery ** -1 * 0.2 ? "net" : "beetle";
    const spec = PREY[kind];
    const g = new THREE.Group();
    const bodyMat = flat(spec.color, { emissive: spec.color, emissiveIntensity: kind === "beetle" ? 0.55 : 0.8 });
    const bodyMesh = new THREE.Mesh(kind === "beetle" ? new THREE.DodecahedronGeometry(0.22, 0) : new THREE.OctahedronGeometry(0.2, 0), bodyMat);
    g.add(bodyMesh);
    if (kind === "sunfly" || kind === "net") {
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.16), new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, opacity: 0.7, side: THREE.DoubleSide }));
        wing.position.x = s * 0.24;
        wing.userData.side = s;
        g.add(wing);
      }
    }
    if (kind === "net") {
      // The tell: a thin dark ring circling the bait.
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 4, 12), new THREE.MeshBasicMaterial({ color: 0x3a2a36 }));
      ring.rotation.x = Math.PI / 2.4;
      g.add(ring);
      g.userData.ring = ring;
    }
    g.position.copy(toWorld(t.q, t.r)).setY(0.55);
    g.scale.setScalar(0.01);
    group.add(g);
    game.prey.push({ kind, q: t.q, r: t.r, mesh: g, age: 0, life: spec.life });
  }

  function eatAt(q, r) {
    const i = game.prey.findIndex((p) => p.q === q && p.r === r);
    if (i < 0) return;
    const p = game.prey[i];
    game.prey.splice(i, 1);
    group.remove(p.mesh);
    crab.userData.snap();
    if (p.kind === "net") {
      player.stun = 1.6;
      crab.userData.state.dizzy = 1.6;
      game.score = Math.max(0, game.score + PREY.net.points);
      hooks.onCatch?.(p.kind, PREY.net.points, game.score);
    } else {
      game.score += PREY[p.kind].points;
      hooks.onCatch?.(p.kind, PREY[p.kind].points, game.score);
      if (!game.goalHit && game.score >= level.goal) { game.goalHit = true; hooks.onGoal?.(); }
    }
  }

  function crumble() {
    const options = [...tiles.values()].filter((t) => t.state === "solid");
    // Bias toward tiles near the crab so standing still is risky.
    options.sort((a, b) => dist(a) - dist(b));
    const pick = options[Math.floor(Math.pow(rand(), 1.8) * options.length)];
    if (pick) { pick.state = "cracking"; pick.timer = 1.5; hooks.onCrack?.(dist(pick)); }
  }
  const dist = (t) => (Math.abs(t.q - player.q) + Math.abs(t.r - player.r) + Math.abs(-t.q - t.r + player.q + player.r)) / 2;

  // Pressure builds over the round: 1 at the start, up to 1.8 at the buzzer.
  const heat = () => 1 + 0.8 * clamp(game.t / level.seconds);

  function vultureStrike(bird) {
    let q = player.q, r = player.r;
    if (bird.i > 0) {
      // Pincer: aim at a solid neighbour (or the crab if it is boxed in).
      const around = Object.values(DIRS).map(([dq, dr]) => tileAt(player.q + dq, player.r + dr)).filter(solid)
        .filter((t) => !birds.some((b) => b.strike && b.strike.q === t.q && b.strike.r === t.r));
      if (around.length && rand() < 0.75) { const t = around[Math.floor(rand() * around.length)]; q = t.q; r = t.r; }
    }
    bird.strike = { q, r, t: 0, warn: Math.max(0.7, (level.warn || 1.5) / Math.sqrt(heat())) };
    hooks.onWarn?.("vulture");
  }

  function tideRise() {
    game.tide = 6;
    for (const t of tiles.values()) if (t.ring === R && t.state !== "gone") t.toxic = 6;
    hooks.onWarn?.("tide");
  }

  // Try to move one hex. Returns true if the crab started a hop.
  function move(dir) {
    if (game.over || player.stun > 0 || player.hop < 1) return false;
    return hop(dir, false);
  }
  function hop(dir, slide) {
    const [dq, dr] = DIRS[dir];
    const t = tileAt(player.q + dq, player.r + dr);
    if (!solid(t)) return false;
    player.from.copy(crab.position);
    player.to.copy(toWorld(t.q, t.r)).setY(t.mesh.position.y);
    player.q = t.q; player.r = t.r;
    player.hop = 0;
    player.dir = dir;
    player.sliding = slide;
    const d = toWorld(dq, dr);
    crab.rotation.y = Math.atan2(d.x, d.z) - Math.PI / 2; // crabs walk sideways
    if (slide) hooks.onSlide?.(); else hooks.onHop?.();
    return true;
  }

  // Lava vents: a tile glows, then erupts in a column of fire.
  const flameGeo = new THREE.CylinderGeometry(0.25, 0.75, 1, 6, 1, true);
  flameGeo.translate(0, 0.5, 0);
  function ventStart() {
    const options = [...tiles.values()].filter((t) => t.state === "solid" && !t.vent).sort((a, b) => dist(a) - dist(b));
    const pick = options[Math.floor(Math.pow(rand(), 1.5) * options.length)];
    if (!pick) return;
    const flame = new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.position.copy(toWorld(pick.q, pick.r)).setY(0.02);
    flame.scale.set(1, 0.001, 1);
    group.add(flame);
    pick.vent = { t: 0, warn: Math.max(0.8, 1.3 / Math.sqrt(heat())), flame };
    hooks.onVent?.(dist(pick));
  }

  // Move toward a clicked tile if it is a neighbour.
  function moveTo(q, r) {
    for (const [name, [dq, dr]] of Object.entries(DIRS)) if (player.q + dq === q && player.r + dr === r) return move(name);
    return false;
  }

  function update(dt) {
    if (!game.over) {
      game.t += dt;
      game.time = Math.max(0, game.time - dt);
      if (game.time <= 0) end("Time's up");
    }
    sea.userData.level = game.tide > 0 ? 0.35 : 0;
    sea.userData.update(game.t);

    // Crab hop.
    if (player.hop < 1) {
      player.hop = Math.min(1, player.hop + dt / 0.2);
      const k = eOut(player.hop);
      crab.position.lerpVectors(player.from, player.to, k);
      crab.position.y += Math.sin(player.hop * Math.PI) * (player.sliding ? 0.04 : 0.45);
      crab.userData.state.walk = 0.12;
      if (player.hop >= 1) {
        eatAt(player.q, player.r);
        // Ice: keep sliding the same way until something stops you.
        const here = tileAt(player.q, player.r);
        if (here?.ice && !game.over && player.stun <= 0) hop(player.dir, true);
      }
    } else {
      const t = tileAt(player.q, player.r);
      if (t) crab.position.y = t.mesh.position.y;
    }
    player.stun = Math.max(0, player.stun - dt);
    player.invuln = Math.max(0, player.invuln - dt);
    crab.userData.update(dt);

    if (game.over) return;

    // Spawns and dangers.
    if ((game.nextPrey -= dt) <= 0) { spawnPrey(); game.nextPrey = level.preyEvery * (0.7 + rand() * 0.6); }
    if ((game.nextCrumble -= dt) <= 0) {
      crumble();
      if (rand() < (level.doubleCrumble || 0) * heat()) crumble();
      game.nextCrumble = (level.crumbleEvery / heat()) * (0.7 + rand() * 0.6);
    }
    if ((game.nextVent -= dt) <= 0) {
      for (let i = 0; i < (level.ventCount || 1); i++) ventStart();
      game.nextVent = (level.ventEvery / heat()) * (0.75 + rand() * 0.5);
    }
    for (const b of birds) {
      if ((b.next -= dt) <= 0 && !b.strike) { vultureStrike(b); b.next = (level.vultureEvery / heat()) * (0.8 + rand() * 0.5); }
    }
    if ((game.nextTide -= dt) <= 0) { tideRise(); game.nextTide = level.tideEvery; }
    game.tide = Math.max(0, game.tide - dt);

    // Tiles.
    for (const t of tiles.values()) {
      const m = t.mesh;
      if (t.state === "cracking") {
        t.timer -= dt;
        m.position.x = toWorld(t.q, t.r).x + Math.sin(game.t * 60) * 0.04;
        m.material.color.copy(t.baseColor).lerp(new THREE.Color(0xff3b1a), 1 - t.timer / 1.5);
        m.material.emissive.setRGB(0.5 * (1 - t.timer / 1.5), 0.08, 0);
        if (t.timer <= 0) {
          t.state = "falling"; t.timer = 0;
          hooks.onFall?.(dist(t));
          game.prey = game.prey.filter((p) => (p.q === t.q && p.r === t.r ? (group.remove(p.mesh), false) : true));
          if (player.q === t.q && player.r === t.r && player.hop >= 1) hurt("crumble");
        }
      } else if (t.state === "falling") {
        t.timer += dt;
        m.position.y = t.baseY - t.timer * t.timer * 9;
        m.rotation.z = t.timer * 1.4;
        if (t.timer > 1) { t.state = "gone"; m.visible = false; t.timer = 7; }
      } else if (t.state === "gone") {
        t.timer -= dt;
        if (t.timer <= 0) {
          t.state = "rising"; t.timer = 0; m.visible = true; m.rotation.z = 0;
          m.position.set(toWorld(t.q, t.r).x, t.baseY - 3, toWorld(t.q, t.r).z);
          m.material.color.copy(t.baseColor); m.material.emissive.copy(t.baseEmissive);
        }
      } else if (t.state === "rising") {
        t.timer += dt;
        m.position.y = t.baseY - 3 * (1 - eOut(clamp(t.timer / 0.8)));
        if (t.timer >= 0.8) { t.state = "solid"; m.position.y = t.baseY; }
      }
      // Lava vent: glow, then a fire column that burns whoever stands there.
      if (t.vent) {
        const v = t.vent;
        v.t += dt;
        if (v.t < v.warn) {
          const k = v.t / v.warn;
          m.material.emissive.setRGB(0.9 * k * (0.6 + 0.4 * Math.sin(game.t * 22)), 0.25 * k, 0);
          m.position.y = t.baseY + Math.sin(game.t * 50) * 0.03 * k;
        } else {
          if (!v.blown) { v.blown = true; hooks.onErupt?.(dist(t)); }
          const e = v.t - v.warn;
          const up = Math.min(1, e / 0.12), down = clamp((e - 0.55) / 0.35);
          v.flame.scale.set(1 - down * 0.6, Math.max(0.001, 4.2 * up * (1 - down)), 1 - down * 0.6);
          v.flame.material.color.setHSL(0.07 - down * 0.05, 1, 0.55 + Math.sin(game.t * 40) * 0.08);
          m.material.emissive.setRGB(1 - down, 0.3 * (1 - down), 0);
          if (e < 0.6 && player.q === t.q && player.r === t.r) hurt("lava");
          if (down >= 1 || t.state !== "solid" && t.state !== "cracking") {
            group.remove(v.flame); v.flame.material.dispose();
            t.vent = null; m.material.emissive.copy(t.baseEmissive); m.position.y = t.state === "solid" ? t.baseY : m.position.y;
          }
        }
      }
      // Toxic tide on the outer ring.
      if (t.toxic > 0) {
        t.toxic -= dt;
        const on = t.toxic > 0;
        if (on) m.material.emissive.setRGB(0.15, 0.6 + Math.sin(game.t * 8) * 0.2, 0.12);
        else m.material.emissive.copy(t.baseEmissive);
        if (t.state === "solid") m.position.y = t.baseY - (on ? 0.25 : 0);
        if (on && player.q === t.q && player.r === t.r && player.hop >= 1) hurt("tide");
      }
    }

    // Prey bob, wings, expiry.
    for (const p of [...game.prey]) {
      p.age += dt;
      const s = Math.min(1, p.age * 4) * (p.age > p.life - 0.4 ? Math.max(0, (p.life - p.age) / 0.4) : 1);
      p.mesh.scale.setScalar(Math.max(0.001, s));
      p.mesh.position.y = 0.55 + Math.sin(p.age * 4 + p.q) * 0.12;
      p.mesh.rotation.y += dt * (p.kind === "beetle" ? 1.2 : 3);
      p.mesh.children.forEach((c) => c.userData.side && (c.rotation.y = c.userData.side * Math.sin(p.age * 30) * 0.8));
      if (p.mesh.userData.ring) p.mesh.userData.ring.rotation.z += dt * 2;
      if (p.age >= p.life) { group.remove(p.mesh); game.prey.splice(game.prey.indexOf(p), 1); }
    }

    // Vultures: a growing shadow, then a dive.
    for (const b of birds) {
      const st = b.strike;
      if (!st) continue;
      const { mesh: vulture, shadow, shadowMat } = b;
      st.t += dt;
      const target = toWorld(st.q, st.r);
      shadow.position.set(target.x, 0.06 + b.i * 0.005, target.z);
      const warnK = clamp(st.t / st.warn);
      shadow.scale.setScalar(0.3 + warnK * 0.8);
      shadowMat.opacity = 0.15 + warnK * 0.5;
      vulture.visible = true;
      vulture.userData.flap(game.t + b.phase);
      if (st.t < st.warn) {
        const a = game.t * 1.6 + b.phase;
        vulture.position.set(target.x + Math.cos(a) * 3, 9 - warnK * 2, target.z + Math.sin(a) * 3);
        vulture.lookAt(target.x, 6, target.z);
      } else {
        if (!st.dove) { st.dove = true; hooks.onDive?.(); }
        const k = clamp((st.t - st.warn) / 0.3);
        const back = clamp((st.t - st.warn - 0.4) / 0.6);
        vulture.position.set(target.x, 7 - 6.4 * k + 9 * back, target.z);
        vulture.rotation.set(Math.PI / 2 * (1 - back), 0, 0);
        if (k >= 1 && !st.hit) {
          st.hit = true;
          hooks.onStrike?.();
          if (player.q === st.q && player.r === st.r) hurt("vulture");
        }
        if (back >= 1) { b.strike = null; vulture.visible = false; shadowMat.opacity = 0; }
      }
    }
  }

  return { group, crab, game, update, move, moveTo, tileMeshes, centerOf: (q, r) => toWorld(q, r), player, radius: R };
}
