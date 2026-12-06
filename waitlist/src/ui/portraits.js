// Renders crab portraits (transparent PNGs) with the same low-poly crab as the
// game, one per clan, so the cards and collectibles match the 3D world.
import * as THREE from 'three';
import { makeCrab } from '../scene/crab.js';

let r = null;
const cache = new Map();

function setup() {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(640, 640, false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffe0d0, 0x302040, 1.2));
  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(3, 5, 4);
  const rim = new THREE.DirectionalLight(0x9fd8ff, 1.6);
  rim.position.set(-4, 2, -3);
  scene.add(key, rim);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0.2, 1.55, 4.3);
  camera.lookAt(0, 0.55, 0);
  return { renderer, scene, camera, canvas };
}

function crown(color = 0xffc23d) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color, metalness: 0.7, roughness: 0.25, flatShading: true, emissive: 0x402000, emissiveIntensity: 0.4 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.12, 8, 1, true), m);
  g.add(band);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 4), m);
    spike.position.set(Math.cos(a) * 0.26, 0.15, Math.sin(a) * 0.26);
    g.add(spike);
  }
  g.position.set(0, 0.86, -0.05);
  g.rotation.z = 0.12;
  return g;
}

// Returns a data URL of a crab in the clan's colours.
export function crabPortrait(clan, { crowned = false, pose = 0 } = {}) {
  const k = `${clan.id}|${crowned}|${pose}`;
  if (cache.has(k)) return cache.get(k);
  try {
    r ||= setup();
    const crab = makeCrab();
    crab.userData.shellMat.color.set(clan.shell);
    crab.userData.darkMat.color.set(clan.dark);
    if (clan.id === 'ember') { crab.userData.darkMat.emissive = new THREE.Color(0xff4a12); crab.userData.darkMat.emissiveIntensity = 0.8; }
    if (clan.id === 'frost') { crab.userData.shellMat.roughness = 0.2; crab.userData.shellMat.metalness = 0.3; }
    if (crowned) crab.add(crown());
    // Claws up: a proud pose.
    crab.userData.claws.forEach(({ arm, upperJaw, side }) => { arm.rotation.z = side * -0.5; upperJaw.rotation.x = -0.5; });
    crab.rotation.y = pose;
    r.scene.add(crab);
    r.renderer.render(r.scene, r.camera);
    const url = r.canvas.toDataURL('image/png');
    r.scene.remove(crab);
    cache.set(k, url);
    return url;
  } catch {
    return null;
  }
}
