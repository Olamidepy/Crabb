import * as THREE from "three";
import { COLORS } from "./config.js";
import { rng } from "./rng.js";

const flat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, metalness: 0, ...extra });

// Jitter a geometry's vertices for a hand-chipped, low-poly look. Shared seams stay welded.
function chip(geo, amount, rand, keepTop = false) {
  const pos = geo.attributes.position;
  const seen = new Map();
  for (let i = 0; i < pos.count; i++) {
    const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
    let d = seen.get(key);
    if (!d) { d = [(rand() - 0.5) * amount, (rand() - 0.5) * amount, (rand() - 0.5) * amount]; seen.set(key, d); }
    const top = keepTop && pos.getY(i) > 0.49 * (geo.parameters?.height ?? 1);
    pos.setXYZ(i, pos.getX(i) + d[0], pos.getY(i) + (top ? 0 : d[1]), pos.getZ(i) + d[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

// ───────────────────────── sky ─────────────────────────
export function makeSky() {
  const geo = new THREE.SphereGeometry(400, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(COLORS.skyTop) },
      mid: { value: new THREE.Color(COLORS.skyMid) },
      hor: { value: new THREE.Color(COLORS.horizon) },
      low: { value: new THREE.Color(COLORS.ground) },
      sunDir: { value: new THREE.Vector3(-0.6, 0.12, -0.8).normalize() },
      sunCol: { value: new THREE.Color(0xff8c40) },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 top, mid, hor, low, sunDir, sunCol; varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 c = mix(hor, mid, smoothstep(0.0, 0.22, h));
        c = mix(c, top, smoothstep(0.18, 0.75, h));
        c = mix(c, low, smoothstep(0.0, -0.25, h));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        c += mix(sunCol, vec3(1.0), 0.35) * pow(s, 24.0) * 0.9 + sunCol * pow(s, 4.0) * 0.18;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(geo, mat);
  sky.renderOrder = -1;
  return sky;
}

export function makeLights(scene) {
  const hemi = new THREE.HemisphereLight(0xb08cff, 0x3a1a20, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffb070, 2.6);
  sun.position.set(-30, 26, -24);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 140 });
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x8f6bff, 0.9);
  rim.position.set(25, 10, 30);
  scene.add(rim);
  return { hemi, sun, rim };
}

// ───────────────────────── islands ─────────────────────────
// A floating chunk of badland: chipped basalt underside, stacked rust mesas on top,
// glowing toxic pools and crystals.
export function makeIsland({ seed = 1, radius = 5, depth = 6, mesas = 7, pools = 1, crystals = 3, accent = COLORS.toxic, spire = false, pal } = {}) {
  const r = rng(seed);
  const P = pal || { tiles: COLORS.rust, sand: COLORS.sand, basalt: COLORS.basalt, basaltDark: COLORS.basaltDark };
  const g = new THREE.Group();

  const under = chip(new THREE.ConeGeometry(radius, depth, 9, 3), radius * 0.18, r);
  under.rotateX(Math.PI);
  under.translate(0, -depth / 2, 0);
  const underMesh = new THREE.Mesh(under, flat(P.basalt));
  underMesh.castShadow = underMesh.receiveShadow = true;
  g.add(underMesh);

  const capGeo = chip(new THREE.CylinderGeometry(radius * 1.02, radius * 0.96, 0.8, 9, 1), radius * 0.08, r);
  capGeo.translate(0, -0.3, 0);
  const cap = new THREE.Mesh(capGeo, flat(P.sand));
  cap.castShadow = cap.receiveShadow = true;
  g.add(cap);

  // Stacked hex mesas: the "badlands" layers.
  for (let i = 0; i < mesas; i++) {
    const a = r() * Math.PI * 2, d = r() * radius * 0.62;
    const mr = 0.5 + r() * radius * 0.22;
    let y = 0.1;
    const layers = 1 + Math.floor(r() * (spire ? 5 : 3));
    for (let k = 0; k < layers; k++) {
      const h = 0.5 + r() * 1.3;
      const geo = chip(new THREE.CylinderGeometry(mr * (1 - k * 0.16), mr * (1.05 - k * 0.12), h, 6, 1), 0.12, r);
      geo.translate(0, h / 2, 0);
      const m = new THREE.Mesh(geo, flat(P.tiles[Math.floor(r() * P.tiles.length)]));
      m.position.set(Math.cos(a) * d, y, Math.sin(a) * d);
      m.rotation.y = r() * Math.PI;
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      y += h * 0.92;
    }
  }

  if (spire) {
    let y = 0;
    for (let k = 0; k < 6; k++) {
      const h = 1.6 + r();
      const geo = chip(new THREE.CylinderGeometry(1.4 - k * 0.2, 1.6 - k * 0.2, h, 5, 1), 0.2, r);
      geo.translate(0, h / 2, 0);
      const m = new THREE.Mesh(geo, flat(k % 2 ? P.basaltDark : P.basalt));
      m.position.y = y; m.rotation.y = k;
      m.castShadow = true;
      g.add(m);
      y += h * 0.95;
    }
  }

  for (let i = 0; i < pools; i++) {
    const a = r() * Math.PI * 2, d = radius * (0.2 + r() * 0.35);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.8 + r() * radius * 0.16, 7), flat(accent, { emissive: accent, emissiveIntensity: 1.1 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(Math.cos(a) * d, 0.12, Math.sin(a) * d);
    g.add(pool);
  }

  for (let i = 0; i < crystals; i++) {
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.25 + r() * 0.35, 0), flat(accent, { emissive: accent, emissiveIntensity: 0.9 }));
    const a = r() * Math.PI * 2, d = radius * (0.5 + r() * 0.4);
    c.position.set(Math.cos(a) * d, 0.3 + r() * 0.4, Math.sin(a) * d);
    c.scale.y = 1.8;
    c.rotation.z = (r() - 0.5) * 0.6;
    g.add(c);
  }

  // Hanging rocks under the island.
  for (let i = 0; i < 4; i++) {
    const rock = new THREE.Mesh(chip(new THREE.DodecahedronGeometry(0.4 + r() * 0.8, 0), 0.2, r), flat(P.basaltDark));
    rock.position.set((r() - 0.5) * radius * 1.6, -depth * (0.4 + r() * 0.7), (r() - 0.5) * radius * 1.6);
    g.add(rock);
  }
  return g;
}

export function makeRock(seed = 3) {
  const r = rng(seed);
  const geo = chip(new THREE.CylinderGeometry(1.5, 1.9, 1.4, 7, 1), 0.3, r, true);
  geo.translate(0, -0.7, 0);
  const m = new THREE.Mesh(geo, flat(0x6e4038));
  m.castShadow = m.receiveShadow = true;
  return m;
}

// ───────────────────────── atmosphere ─────────────────────────
export function makeDust(count = 1400, spread = 90) {
  const r = rng(77);
  const pos = new Float32Array(count * 3), speed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (r() - 0.5) * spread;
    pos[i * 3 + 1] = r() * 30 - 6;
    pos[i * 3 + 2] = (r() - 0.5) * spread;
    speed[i] = 0.3 + r() * 0.9;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: 0xffb27a, size: 0.09, transparent: true, opacity: 0.75, depthWrite: false });
  const points = new THREE.Points(geo, mat);
  points.userData.update = (dt) => {
    for (let i = 0; i < count; i++) {
      pos[i * 3] += speed[i] * dt * 0.8;
      pos[i * 3 + 1] += Math.sin(i + pos[i * 3] * 0.1) * dt * 0.08;
      if (pos[i * 3] > spread / 2) pos[i * 3] -= spread;
    }
    geo.attributes.position.needsUpdate = true;
  };
  return points;
}

// The toxic sea beneath the hex board: low-poly, gently heaving, lit from within.
export function makeSea(size = 160, seg = 60) {
  const geo = new THREE.PlaneGeometry(size, size, seg, seg).toNonIndexed();
  geo.rotateX(-Math.PI / 2);
  const base = geo.attributes.position.array.slice();
  const mat = flat(0x061510, { emissive: 0x3dff6e, emissiveIntensity: 0.022, roughness: 0.22, metalness: 0.55 });
  const sea = new THREE.Mesh(geo, mat);
  sea.receiveShadow = true;
  sea.userData.level = 0;
  sea.userData.update = (t) => {
    const p = geo.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const x = base[i], z = base[i + 2];
      p[i + 1] = Math.sin(x * 0.35 + t * 1.3) * 0.18 + Math.cos(z * 0.4 + t * 0.9) * 0.16 + sea.userData.level;
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
  };
  return sea;
}

export function makeEmber() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: 0xffd08a }));
  const halo = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), new THREE.MeshBasicMaterial({ color: 0xff7a3d, transparent: true, opacity: 0.35 }));
  const light = new THREE.PointLight(0xff8a4a, 6, 8, 2);
  g.add(core, halo, light);
  g.userData = { core, halo, light };
  return g;
}
