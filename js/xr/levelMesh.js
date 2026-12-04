// Bakes a built level (rooms, decals, props) into vertex-colored meshes, plus the night sky.
import * as THREE from 'three';
import { seeded } from '../engine/math.js';
import { glowTexture } from './util.js';

function pushQuad(pos, col, v, c) {
  const idx = [0, 1, 2, 0, 2, 3];
  for (const i of idx) {
    pos.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]);
    col.push(c[0], c[1], c[2]);
  }
}

function bakeColor(world, rgb, L, ex) {
  return [Math.min(1, (rgb[0] / 255) * L[0] * ex), Math.min(1, (rgb[1] / 255) * L[1] * ex), Math.min(1, (rgb[2] / 255) * L[2] * ex)];
}

function makeMesh(pos, col, mat) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return new THREE.Mesh(g, mat);
}

export function buildLevelGroup(world) {
  const group = new THREE.Group();
  const ex = world.pal.exposure ?? 1.6;
  // Bake with every static light at its base intensity.
  const all = [];
  for (const r of world.rooms) for (const l of r.lights) { l.cur = l.base; all.push(l); }
  world.activeLights = all;
  const savedFlash = world.flash; world.flash = 0;
  const rooms = [];
  for (const room of world.rooms) {
    const pos = [], col = [], epos = [], ecol = [];
    for (const f of [...room.faces, ...room.decals]) {
      const [cx, cy, cz] = f.c, n = f.n;
      const L = world.light(cx + n[0] * 0.05, cy + n[1] * 0.05, cz + n[2] * 0.05, n[0], n[1], n[2]);
      if (f.emissive) {
        const e = f.emissive;
        const c = bakeColor(world, f.col, [L[0] * (1 - e) + e / ex * 1.3, L[1] * (1 - e) + e / ex * 1.3, L[2] * (1 - e) + e / ex * 1.3], ex);
        pushQuad(f.window ? epos : pos, f.window ? ecol : col, f.v, c);
      } else pushQuad(pos, col, f.v, bakeColor(world, f.col, L, ex));
    }
    for (const pr of room.props) {
      for (const b of pr.boxes) addBox(world, b, pos, col, ex);
    }
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const m = makeMesh(pos, col, mat);
    group.add(m);
    const entry = { room, mat };
    if (epos.length) {
      entry.winMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
      group.add(makeMesh(epos, ecol, entry.winMat));
    }
    rooms.push(entry);
  }
  world.flash = savedFlash;
  if (world.pal.sky) group.add(buildSky(world.pal));
  group.userData.rooms = rooms;
  return group;
}

export function addBox(world, b, pos, col, ex) {
  const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, cz = (b.z0 + b.z1) / 2;
  const faces = [
    [[1, 0, 0], [b.x1, b.y0, b.z0, b.x1, b.y0, b.z1, b.x1, b.y1, b.z1, b.x1, b.y1, b.z0]],
    [[-1, 0, 0], [b.x0, b.y0, b.z0, b.x0, b.y0, b.z1, b.x0, b.y1, b.z1, b.x0, b.y1, b.z0]],
    [[0, 1, 0], [b.x0, b.y1, b.z0, b.x1, b.y1, b.z0, b.x1, b.y1, b.z1, b.x0, b.y1, b.z1]],
    [[0, -1, 0], [b.x0, b.y0, b.z0, b.x1, b.y0, b.z0, b.x1, b.y0, b.z1, b.x0, b.y0, b.z1]],
    [[0, 0, 1], [b.x0, b.y0, b.z1, b.x1, b.y0, b.z1, b.x1, b.y1, b.z1, b.x0, b.y1, b.z1]],
    [[0, 0, -1], [b.x0, b.y0, b.z0, b.x1, b.y0, b.z0, b.x1, b.y1, b.z0, b.x0, b.y1, b.z0]],
  ];
  for (const [n, v] of faces) {
    const L = b.emissive ? [1.4 / ex * 1.4, 1.3 / ex * 1.4, 1.1 / ex * 1.4] : world.light(cx + n[0] * 0.5, cy + n[1] * 0.5, cz + n[2] * 0.5, n[0], n[1], n[2]);
    const k = n[1] > 0 ? 1.1 : n[1] < 0 ? 0.6 : n[0] !== 0 ? 0.85 : 1;
    pushQuad(pos, col, v, bakeColor(world, b.col, [L[0] * k, L[1] * k, L[2] * k], ex));
  }
}

// Night sky: gradient dome, moon, and a ring of tree silhouettes on the horizon.
function buildSky(pal) {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(160, 24, 12);
  const colors = [];
  const top = pal.sky[0].map((v) => v / 255), hor = pal.sky[1].map((v) => v / 255);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / 160;
    const k = Math.max(0, Math.min(1, y * 2.2));
    const c = y < 0 ? hor.map((v) => v * 0.35) : hor.map((v, j) => v + (top[j] - v) * k);
    colors.push(...c);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
  const dome = new THREE.Mesh(geo, skyMat);
  dome.renderOrder = -10;
  g.add(dome);
  g.userData.skyMat = skyMat;
  const moonDir = new THREE.Vector3(Math.sin(0.35), 0.55, Math.cos(0.35)).normalize().multiplyScalar(140);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(7, 24), new THREE.MeshBasicMaterial({ color: 0xdfe6f2, fog: false }));
  moon.position.copy(moonDir); moon.lookAt(0, 0, 0);
  g.add(moon);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture([170, 187, 221]), transparent: true, opacity: 0.25, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.copy(moonDir).multiplyScalar(0.98); halo.scale.set(50, 50, 1);
  g.add(halo);
  const rnd = seeded(99);
  const treeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...(pal.trees ?? [10, 12, 14]).map((v) => v / 255)), fog: false });
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2, d = 70 + rnd() * 30, h = 8 + rnd() * 16;
    const t = new THREE.Mesh(new THREE.ConeGeometry(2 + rnd() * 3, h, 5), treeMat);
    t.position.set(Math.sin(a) * d, h / 2 - 1, Math.cos(a) * d);
    g.add(t);
  }
  const ground = new THREE.Mesh(new THREE.CircleGeometry(150, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(...(pal.trees ?? [10, 12, 14]).map((v) => v / 255)), fog: false }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05;
  g.add(ground);
  g.userData.isSky = true;
  return g;
}
