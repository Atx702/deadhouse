// Shared Three.js helpers. Game logic uses a left-handed layout (x right when facing +z);
// the scene's `root` group is mirrored on X so game coordinates can be used directly inside it.
import * as THREE from 'three';

export const toThree = (x, y, z, out = new THREE.Vector3()) => out.set(-x, y, z);
export const fromThree = (v) => [-v.x, v.y, v.z];

const lambertCache = new Map();
export function lambert(rgb, opts = {}) {
  const key = rgb.join(',') + JSON.stringify(opts);
  if (!opts.unique && lambertCache.has(key)) return lambertCache.get(key);
  const m = new THREE.MeshLambertMaterial({ color: rgbToColor(rgb), side: THREE.DoubleSide, ...stripUnique(opts) });
  if (!opts.unique) lambertCache.set(key, m);
  return m;
}
function stripUnique(o) { const c = { ...o }; delete c.unique; return c; }

export function rgbToColor(rgb) { return new THREE.Color(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255); }

const geoCache = new Map();
export function boxGeo(w, h, d) {
  const k = `b${w},${h},${d}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(w, h, d));
  return geoCache.get(k);
}
export function sphereGeo(r, seg = 10) {
  const k = `s${r},${seg}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2)));
  return geoCache.get(k);
}
export function cylGeo(rt, rb, h, seg = 8) {
  const k = `c${rt},${rb},${h},${seg}`;
  if (!geoCache.has(k)) geoCache.set(k, new THREE.CylinderGeometry(rt, rb, h, seg));
  return geoCache.get(k);
}

export function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}

// A limb: a pivot group at the joint with a capsule-ish cylinder hanging down by `len`.
export function limb(parent, x, y, z, len, rad, mat) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  parent.add(pivot);
  const m = mesh(cylGeo(rad, rad * 0.85, len, 6), mat, 0, -len / 2, 0, pivot);
  m.userData.limb = true;
  return pivot;
}

// Canvas-backed textures for glows, rings and labels.
const texCache = new Map();
export function glowTexture(rgb = [255, 255, 255]) {
  const k = 'g' + rgb.join(',');
  if (texCache.has(k)) return texCache.get(k);
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.35, `rgba(${rgb},0.5)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  texCache.set(k, t);
  return t;
}

export function glowSprite(rgb, size, opacity = 0.8) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(rgb), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity, fog: false }));
  s.scale.set(size, size, 1);
  return s;
}

export function ringTexture() {
  if (texCache.has('ring')) return texCache.get('ring');
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.translate(64, 64);
  x.strokeStyle = '#ff2a1e'; x.lineWidth = 7; x.shadowColor = '#ff2010'; x.shadowBlur = 10;
  x.beginPath(); x.arc(0, 0, 50, 0, Math.PI * 2); x.stroke();
  x.fillStyle = '#ff3c28';
  for (let i = 0; i < 4; i++) {
    x.rotate(Math.PI / 2);
    x.beginPath(); x.moveTo(24, 0); x.lineTo(42, -8); x.lineTo(42, 8); x.closePath(); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  texCache.set('ring', t);
  return t;
}

export function textSprite(text, color = '#fff', size = 0.4, bg = null) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.beginPath(); x.roundRect(4, 4, 504, 120, 30); x.fill(); }
  x.font = 'bold 64px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 8; x.strokeStyle = 'rgba(0,0,0,0.8)'; x.strokeText(text, 256, 66);
  x.fillStyle = color; x.fillText(text, 256, 66);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }));
  s.scale.set(size * 4, size, 1);
  return s;
}

// Per-model materials so hit flashes and fades don't leak into other enemies.
export function modelMaterials(colors) {
  const out = {};
  for (const [k, rgb] of Object.entries(colors)) {
    out[k] = new THREE.MeshLambertMaterial({ color: rgbToColor(rgb), side: THREE.DoubleSide, transparent: true });
    out[k].userData.base = rgbToColor(rgb);
  }
  return out;
}

export function setFlash(mats, k) {
  for (const m of Object.values(mats)) if (m.emissive) m.emissive.setRGB(k, k * 0.9, k * 0.8);
}
export function setOpacity(mats, a) {
  for (const m of Object.values(mats)) { m.opacity = a; m.depthWrite = a > 0.95; }
}
export function setGlow(mat, rgb, k) { mat.emissive.setRGB(rgb[0] / 255 * k, rgb[1] / 255 * k, rgb[2] / 255 * k); }

export function disposeGroup(g) {
  g.traverse((o) => {
    if (o.isSprite && o.material.map && !o.material.map.userData?.shared) o.material.dispose();
  });
}
