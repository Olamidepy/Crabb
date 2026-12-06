import * as THREE from "three";
import { COLORS } from "./game.js";

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.6, metalness: 0.05, ...extra });

// A low-poly crab. Facing +Z (eyes forward); it walks sideways along its local X axis.
export function makeCrab() {
  const crab = new THREE.Group();
  const body = new THREE.Group();
  crab.add(body);

  const shellMat = mat(COLORS.crab);
  const darkMat = mat(COLORS.crabDark);

  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.62, 9, 6), shellMat);
  shell.scale.set(1.25, 0.55, 0.95);
  shell.position.y = 0.42;
  shell.castShadow = true;
  body.add(shell);

  const ridge = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), darkMat);
  ridge.scale.set(1.6, 0.45, 1.1);
  ridge.position.set(0, 0.66, -0.05);
  ridge.castShadow = true;
  body.add(ridge);

  // Spikes along the shell rim.
  for (let i = 0; i < 6; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 4), darkMat);
    const a = -0.9 + (i / 5) * 1.8;
    spike.position.set(Math.sin(a) * 0.74, 0.5, Math.cos(a) * 0.5);
    spike.rotation.set(Math.PI / 2 - 0.4, 0, -a);
    body.add(spike);
  }

  // Eye stalks.
  const eyes = [];
  for (const side of [-1, 1]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.36, 5), darkMat);
    stalk.position.set(side * 0.2, 0.78, 0.36);
    stalk.rotation.z = side * -0.25;
    const eye = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 5), mat(0xffffff, { roughness: 0.3 }));
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 4), mat(0x111111, { roughness: 0.2 }));
    pupil.position.z = 0.06;
    eye.add(ball, pupil);
    eye.position.set(side * 0.25, 0.96, 0.38);
    body.add(stalk, eye);
    eyes.push(eye);
  }

  // Claws: an arm and a pincer whose top jaw opens.
  const claws = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.62, 0.42, 0.32);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.5, 5), shellMat);
    upper.rotation.z = side * 1.1;
    upper.rotation.x = -0.5;
    upper.position.set(side * 0.2, 0.08, 0.12);
    arm.add(upper);
    const hand = new THREE.Group();
    hand.position.set(side * 0.42, 0.2, 0.32);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 5), shellMat);
    palm.scale.set(0.9, 0.75, 1.15);
    palm.castShadow = true;
    const lower = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.36, 4), darkMat);
    lower.rotation.x = Math.PI / 2;
    lower.position.set(0, -0.05, 0.28);
    const upperJaw = new THREE.Group();
    upperJaw.position.set(0, 0.06, 0.12);
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 4), shellMat);
    jaw.rotation.x = Math.PI / 2;
    jaw.position.z = 0.17;
    upperJaw.add(jaw);
    hand.add(palm, lower, upperJaw);
    arm.add(hand);
    body.add(arm);
    claws.push({ arm, upperJaw, side });
  }

  // Legs: three per side, two segments each.
  const legs = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.55, 0.36, 0.12 - i * 0.24);
      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.07, 0.07), darkMat);
      thigh.position.x = side * 0.2;
      const knee = new THREE.Group();
      knee.position.x = side * 0.4;
      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.06), darkMat);
      shin.position.y = -0.18;
      knee.add(shin);
      knee.rotation.z = side * 0.35;
      hip.add(thigh, knee);
      hip.rotation.z = side * 0.25;
      body.add(hip);
      legs.push({ hip, side, phase: i * 2.1 + (side > 0 ? Math.PI : 0) });
    }
  }

  const state = { walk: 0, snap: 0, hurt: 0, t: 0, dizzy: 0 };
  crab.userData = { state, body, claws, legs, eyes, shellMat, darkMat };

  crab.userData.update = (dt) => {
    state.t += dt;
    const t = state.t;
    const walking = state.walk > 0;
    state.walk = Math.max(0, state.walk - dt);
    body.position.y = Math.sin(t * (walking ? 22 : 2.2)) * (walking ? 0.04 : 0.02);
    body.rotation.z = Math.sin(t * (walking ? 22 : 1.6)) * (walking ? 0.08 : 0.02);
    for (const leg of legs) {
      const s = walking ? Math.sin(t * 22 + leg.phase) : Math.sin(t * 2 + leg.phase) * 0.15;
      leg.hip.rotation.z = leg.side * (0.25 + s * 0.35);
      leg.hip.rotation.y = s * 0.25;
    }
    state.snap = Math.max(0, state.snap - dt * 3);
    for (const c of claws) {
      const open = 0.15 + Math.max(0, Math.sin(t * 3.1 + c.side)) * 0.2 + Math.sin(state.snap * Math.PI) * 0.7;
      c.upperJaw.rotation.x = -open;
      c.arm.rotation.y = c.side * (Math.sin(t * 1.7 + c.side) * 0.08) - c.side * state.snap * 0.3;
    }
    for (const [i, e] of eyes.entries()) {
      e.rotation.y = Math.sin(t * 0.9 + i) * 0.3 + (state.dizzy > 0 ? Math.sin(t * 18 + i * 2) * 0.8 : 0);
    }
    state.dizzy = Math.max(0, state.dizzy - dt);
    state.hurt = Math.max(0, state.hurt - dt);
    shellMat.emissive.setRGB(state.hurt > 0 && Math.floor(t * 16) % 2 ? 0.8 : 0, 0, 0);
  };
  crab.userData.snap = () => (state.snap = 1);
  return crab;
}

// A small vulture for the "danger from above" strike.
export function makeVulture() {
  const g = new THREE.Group();
  const m = mat(COLORS.vulture);
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.3, 5), m);
  body.rotation.x = Math.PI / 2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 4), mat(0xd9a3a3));
  head.position.z = 0.75;
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.25, 4), mat(0xffc23d));
  beak.rotation.x = Math.PI / 2;
  beak.position.z = 0.95;
  const wings = [];
  for (const side of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.6), m);
    w.geometry.translate(side * 0.75, 0, 0);
    w.castShadow = true;
    g.add(w);
    wings.push({ w, side });
  }
  g.add(body, head, beak);
  g.userData.flap = (t) => wings.forEach(({ w, side }) => (w.rotation.z = side * Math.sin(t * 14) * 0.6));
  return g;
}
