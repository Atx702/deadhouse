// Particles, projectiles, pickups, breakables and danger rings for the 3D view.
// Everything here lives inside the mirrored `root` group, so it uses game coordinates.
import * as THREE from 'three';
import { mesh, boxGeo, sphereGeo, cylGeo, glowSprite, ringTexture, textSprite, lambert, glowTexture } from './util.js';

// ---- Particles: one shader-driven point cloud for normal blending, one additive ----------
const MAX = 1400;
const VERT = `
attribute float size;
attribute vec4 rgba;
varying vec4 vCol;
uniform float uScale;
void main() {
  vCol = rgba;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = max(1.5, size * uScale / max(0.05, -mv.z));
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `
varying vec4 vCol;
uniform float uSoft;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  float a = uSoft > 0.5 ? (1.0 - r * r) : 1.0 - smoothstep(0.75, 1.0, r);
  gl_FragColor = vec4(vCol.rgb, vCol.a * a);
}`;

function makeCloud(additive) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('rgba', new THREE.BufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('size', new THREE.BufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uScale: { value: 600 }, uSoft: { value: additive ? 1 : 0 } },
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

export class ParticleView {
  constructor(root) {
    this.normal = makeCloud(false); this.add = makeCloud(true);
    root.add(this.normal, this.add);
  }
  setScale(s) { this.normal.material.uniforms.uScale.value = s; this.add.material.uniforms.uScale.value = s; }
  sync(list) {
    let n = 0, a = 0;
    const N = this.normal.geometry.attributes, A = this.add.geometry.attributes;
    for (const p of list) {
      const glow = !!p.k.glow;
      const at = glow ? A : N;
      const i = glow ? a++ : n++;
      const t = p.life / p.max;
      let size = p.size * (p.k.shrink ? t : 1);
      const alpha = (p.k.alpha ?? 1) * Math.min(1, t * 2);
      at.position.array[i * 3] = p.x; at.position.array[i * 3 + 1] = p.y; at.position.array[i * 3 + 2] = p.z;
      const c = p.col;
      at.rgba.array[i * 4] = c[0] / 255; at.rgba.array[i * 4 + 1] = c[1] / 255; at.rgba.array[i * 4 + 2] = c[2] / 255; at.rgba.array[i * 4 + 3] = alpha;
      at.size.array[i] = size * (glow ? 2.2 : 1.2);
    }
    for (const [pts, count] of [[this.normal, n], [this.add, a]]) {
      const g = pts.geometry;
      g.setDrawRange(0, count);
      g.attributes.position.needsUpdate = true; g.attributes.rgba.needsUpdate = true; g.attributes.size.needsUpdate = true;
    }
  }
}

// ---- Projectiles --------------------------------------------------------------------
const basic = (hex, opts = {}) => new THREE.MeshBasicMaterial({ color: hex, ...opts });
export function buildProjectile(p) {
  const g = new THREE.Group();
  const c = p.def.col, r = p.def.rad;
  const hex = (c[0] << 16) | (c[1] << 8) | c[2];
  const spin = new THREE.Group(); g.add(spin);
  switch (p.kind) {
    case 'scythe': {
      const blade = mesh(new THREE.TorusGeometry(r, r * 0.12, 4, 14, 2.4), lambert([200, 200, 210]), 0, 0, 0, spin);
      blade.rotation.x = Math.PI / 2;
      const haft = mesh(cylGeo(0.03, 0.03, r * 2), lambert([90, 60, 35]), 0, 0, 0, spin); haft.rotation.z = Math.PI / 2;
      break;
    }
    case 'skull': {
      mesh(sphereGeo(r, 10), basic(0xe6dcbe), 0, 0, 0, spin);
      for (const s of [-1, 1]) mesh(sphereGeo(r * 0.25, 6), basic(0x200000), s * r * 0.4, r * 0.1, -r * 0.85, spin);
      g.add(glowSprite([170, 200, 255], r * 5, 0.5));
      break;
    }
    case 'spine': {
      const s = mesh(new THREE.ConeGeometry(r * 0.4, r * 3, 6), lambert([210, 170, 150]), 0, 0, 0, spin); s.rotation.x = -Math.PI / 2;
      break;
    }
    default:
      mesh(sphereGeo(r * 0.7, 10), basic(0xffffff), 0, 0, 0, spin);
      mesh(sphereGeo(r, 10), basic(hex, { transparent: true, opacity: 0.6 }), 0, 0, 0, spin);
      g.add(glowSprite(c, r * 6, 0.8));
  }
  return { group: g, spin };
}
export function updateProjectile(m, p, g, t) {
  m.group.position.set(p.x, p.y, p.z);
  if (p.def.spin) m.spin.rotation.y = t * 14;
  else {
    // Face the direction of travel so spines and skulls point at their target.
    const a = g.anchor;
    m.spin.rotation.y = Math.atan2(p.x1 - p.x0, p.z1 - p.z0);
    if (p.kind === 'skull') m.spin.rotation.y += Math.PI + Math.sin(t * 9) * 0.3;
    void a;
  }
}

// ---- Pickups ------------------------------------------------------------------------
export function buildPickup(pk) {
  const g = new THREE.Group();
  const c = pk.def.col;
  const core = mesh(boxGeo(0.22, 0.22, 0.22), basic((c[0] << 16) | (c[1] << 8) | c[2]), 0, 0, 0, g);
  g.add(glowSprite(c, 1.1, 0.7));
  const label = textSprite(pk.def.label, `rgb(${c})`, 0.22, 'rgba(0,0,0,0.6)');
  label.position.y = 0.38; g.add(label);
  return { group: g, core };
}
export function updatePickup(m, pk, t) {
  m.group.position.set(pk.x, pk.y + Math.sin(t * 3) * 0.06, pk.z);
  m.core.rotation.set(t * 1.3, t * 2, 0);
  m.group.visible = pk.life - pk.t > 2.5 || Math.floor(pk.t * 8) % 2 === 0;
}

// ---- Breakables -----------------------------------------------------------------------
export function buildBreakable(b) {
  const g = new THREE.Group();
  const B = b.box, w = B.x1 - B.x0, h = B.y1 - B.y0;
  if (b.kind === 'crate') {
    mesh(boxGeo(w, h, w), lambert([130, 100, 50]), 0, h / 2, 0, g);
    for (const y of [0.1, h - 0.1]) mesh(boxGeo(w + 0.02, 0.08, w + 0.02), lambert([90, 66, 34]), 0, y, 0, g);
    const x = mesh(boxGeo(w * 1.3, 0.07, 0.02), lambert([90, 66, 34]), 0, h / 2, -w / 2 - 0.01, g); x.rotation.z = 0.8;
  } else {
    mesh(cylGeo(w / 2, w / 2, h, 14), lambert([150, 30, 24]), 0, h / 2, 0, g);
    for (const y of [0.2, h / 2, h - 0.2]) mesh(cylGeo(w / 2 + 0.01, w / 2 + 0.01, 0.05, 14), lambert([70, 20, 16]), 0, y, 0, g);
    const warn = textSprite('!', '#ffd040', 0.3); warn.position.y = h + 0.25; g.add(warn);
  }
  g.position.set(b.x, 0, b.z);
  return { group: g };
}

// ---- Danger rings -----------------------------------------------------------------------
export class DangerRings {
  constructor(root) {
    this.pool = [];
    this.root = root;
    this.mat = new THREE.SpriteMaterial({ map: ringTexture(), transparent: true, depthTest: false, depthWrite: false, fog: false });
  }
  sync(points, t, eye) {
    for (let i = 0; i < Math.max(points.length, this.pool.length); i++) {
      let s = this.pool[i];
      if (!s && i < points.length) {
        s = new THREE.Sprite(this.mat.clone()); s.renderOrder = 900; this.root.add(s); this.pool.push(s);
      }
      if (i >= points.length) { s.visible = false; continue; }
      const p = points[i];
      s.visible = true;
      s.position.set(p[0], p[1], p[2]);
      const d = Math.hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]);
      const size = Math.max(0.35, d * 0.09) * (1 + Math.sin(t * 18) * 0.08);
      s.scale.set(size, size, 1);
      s.material.rotation = t * 3;
    }
  }
}

// ---- Muzzle flash -----------------------------------------------------------------------
export function buildMuzzle() {
  const g = new THREE.Group();
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture([255, 200, 120]), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
  flash.scale.set(0.35, 0.35, 1);
  const light = new THREE.PointLight(0xffb060, 0, 8, 1.5);
  g.add(flash, light);
  return { group: g, flash, light };
}
