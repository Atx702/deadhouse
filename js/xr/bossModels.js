// 3D boss models. Each boss group is rotated to the station yaw so local +x is the player's right
// and local -z faces the player, matching the billboard coordinates the boss logic uses.
import * as THREE from 'three';
import { clamp } from '../engine/math.js';
import { mesh, boxGeo, sphereGeo, cylGeo, modelMaterials, setFlash, setOpacity, glowSprite } from './util.js';

const UP = new THREE.Vector3(0, 1, 0);
// Cylinder spanning two local points; call again with new points to re-pose it.
function segment(parent, mat, r, a, b, existing) {
  const m = existing || mesh(cylGeo(r, r, 1, 6), mat, 0, 0, 0, parent);
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
  const dir = vb.clone().sub(va);
  const len = Math.max(0.01, dir.length());
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.scale.set(1, len, 1);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  return m;
}
const basic = (hex) => new THREE.MeshBasicMaterial({ color: hex, transparent: true });

// ---- Groundskeeper ---------------------------------------------------------------
function buildGroundskeeper() {
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  const mats = modelMaterials({ coat: [42, 46, 38], coat2: [30, 32, 28], sack: [150, 128, 92], hat: [36, 30, 24], boot: [24, 20, 18], wood: [90, 64, 40], blade: [190, 190, 200], frame: [50, 46, 40] });
  for (const s of [-1, 1]) mesh(boxGeo(0.26, 1.1, 0.3), mats.boot, s * 0.26, 0.55, 0, body);
  mesh(cylGeo(0.58, 0.66, 1.55, 7), mats.coat, 0, 1.12, 0, body);
  mesh(cylGeo(0.72, 0.6, 1.05, 7), mats.coat2, 0, 2.35, -0.04, body);
  const head = new THREE.Group(); head.position.set(0.08, 3.0, -0.05); body.add(head);
  mesh(sphereGeo(0.28, 12), mats.sack, 0, 0, 0, head);
  const eye = basic(0xffc060);
  for (const s of [-1, 1]) { mesh(sphereGeo(0.04, 6), eye, s * 0.085, -0.03, -0.25, head); const gl = glowSprite([255, 160, 60], 0.3, 0.9); gl.position.set(s * 0.085, -0.03, -0.27); head.add(gl); }
  mesh(cylGeo(0.62, 0.62, 0.04, 18), mats.hat, 0, 0.2, 0, head);
  mesh(cylGeo(0.24, 0.27, 0.32, 12), mats.hat, 0, 0.36, 0, head);
  // Lantern arm.
  segment(body, mats.coat2, 0.09, [-0.62, 2.72, 0], [-0.8, 2.05, -0.1]);
  segment(body, mats.coat2, 0.08, [-0.8, 2.05, -0.1], [-0.75, 1.78, -0.1]);
  const lantern = new THREE.Group(); lantern.position.set(-0.75, 1.55, -0.12); body.add(lantern);
  mesh(boxGeo(0.3, 0.36, 0.3), mats.frame, 0, 0, 0, lantern).material = new THREE.MeshLambertMaterial({ color: 0x302c26, transparent: true, opacity: 0.55 });
  const core = mesh(sphereGeo(0.11, 10), basic(0xffcf70), 0, 0, 0, lantern);
  const lglow = glowSprite([255, 150, 50], 1.6, 0.6); lantern.add(lglow);
  const light = new THREE.PointLight(0xff9a40, 3, 9, 1.6); lantern.add(light);
  const burn = glowSprite([255, 110, 30], 1.4, 0.5); burn.position.set(-0.75, 1.9, -0.1); body.add(burn); burn.visible = false;
  // Scythe arm on a shoulder pivot.
  const pivot = new THREE.Group(); pivot.position.set(0.62, 2.4, -0.05); body.add(pivot);
  segment(pivot, mats.coat2, 0.09, [0, 0, 0], [0.15, -0.6, -0.05]);
  const scythe = new THREE.Group(); pivot.add(scythe);
  segment(scythe, mats.wood, 0.035, [0.15, -0.75, -0.08], [0.35, 1.4, -0.08]);
  const blade = mesh(new THREE.TorusGeometry(0.75, 0.045, 4, 14, 2.1), mats.blade, -0.35, 1.0, -0.08, scythe);
  blade.rotation.z = 0.3;
  return { group, body, mats, parts: { lantern, core, lglow, light, burn, pivot, scythe } };
}

function updateGroundskeeper(m, b, g, t) {
  const p = m.parts, a = b.action;
  m.group.position.set(b.x, b.intro > 0 ? -b.intro * 1.3 : 0, b.z);
  m.group.rotation.y = g.anchor.yaw;
  setFlash(m.mats, b.flash > 0 ? 0.8 : 0);
  p.lantern.visible = b.lantern;
  p.burn.visible = !b.lantern;
  const w = b.windupFrac();
  const lw = 1 + (a && a.name === 'volley' ? w * 1.5 : 0) + Math.sin(t * 10) * 0.1;
  p.core.scale.setScalar(lw); p.lglow.scale.setScalar(1.6 * lw); p.light.intensity = b.lantern ? 2.5 * lw : 0;
  p.burn.material.opacity = 0.4 + Math.sin(t * 20) * 0.1;
  const raise = a && ((a.name === 'sweep' && a.stage === 'wind') || a.name === 'throwScythe') ? w : a && a.stage === 'strike' ? -0.6 : 0;
  p.pivot.rotation.z = raise * 1.4;
  p.scythe.visible = b.scythe;
  m.body.rotation.z = Math.sin(t * 4) * (a && a.stage === 'approach' ? 0.05 : 0.015);
  if (b.defeated) {
    const k = Math.min(1, b.deathT / 1.6);
    m.body.rotation.x = k * 1.3;
    setOpacity(m.mats, 1 - Math.max(0, b.deathT - 2.4) / 0.8);
  }
}

// ---- Matron ---------------------------------------------------------------------
const SACS = [[-0.42, 0.55], [0, 0.35], [0.42, 0.55]];
function buildMatron() {
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  const mats = modelMaterials({ skin: [196, 186, 172], dress: [120, 128, 118], cap: [236, 236, 230], red: [170, 30, 30], dark: [16, 8, 8], sac: [150, 210, 70], dead: [60, 80, 20] });
  const hang = new THREE.Group(), floor = new THREE.Group();
  body.add(hang, floor);
  const head = (parent, y, flip) => {
    const h = new THREE.Group(); h.position.y = y; if (flip) h.rotation.z = Math.PI; parent.add(h);
    mesh(sphereGeo(0.24, 12), mats.skin, 0, 0, 0, h);
    mesh(boxGeo(0.46, 0.18, 0.4), mats.cap, 0, 0.22, 0, h);
    mesh(boxGeo(0.1, 0.08, 0.02), mats.red, 0, 0.24, -0.21, h);
    for (const s of [-1, 1]) { mesh(sphereGeo(0.05, 6), mats.dark, s * 0.09, 0.02, -0.2, h); mesh(sphereGeo(0.02, 4), basic(0xff4030), s * 0.09, 0.02, -0.24, h); }
    const mouth = mesh(sphereGeo(0.08, 8), mats.dark, 0, -0.12, -0.18, h);
    return { h, mouth };
  };
  // Hanging pose.
  const hb = mesh(sphereGeo(0.5, 12), mats.dress, 0, 0.05, 0, hang); hb.scale.set(0.9, 1.1, 0.7);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const lx = s * (0.35 + i * 0.28);
    segment(hang, mats.skin, 0.035, [s * 0.2, 0.1, (i - 1) * 0.2], [lx, 0.6, (i - 1) * 0.3]);
    segment(hang, mats.skin, 0.03, [lx, 0.6, (i - 1) * 0.3], [lx + s * 0.3, 0.98, (i - 1) * 0.35]);
  }
  for (const s of [-1, 1]) segment(hang, mats.skin, 0.03, [s * 0.2, -0.55, 0], [s * 0.38, -1.3, -0.1]);
  const hHead = head(hang, -1.0, true);
  const sacs = SACS.map(([x, y]) => {
    const sm = mesh(sphereGeo(0.18, 10), mats.sac.clone(), x, -0.15 - y, -0.32, hang);
    const gl = glowSprite([150, 255, 60], 0.8, 0.4); gl.position.copy(sm.position); gl.position.z -= 0.05; hang.add(gl);
    return { sm, gl };
  });
  // Floor pose.
  const fb = mesh(sphereGeo(0.55, 12), mats.dress, 0, 0.95, 0, floor); fb.scale.set(1, 0.8, 1.2);
  const legs = [];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const a = segment(floor, mats.skin, 0.04, [0, 0, 0], [0, 1, 0]);
    const c = segment(floor, mats.skin, 0.035, [0, 0, 0], [0, 1, 0]);
    legs.push({ s, i, a, c });
  }
  const fHead = head(floor, 1.55, false);
  return { group, body, mats, parts: { hang, floor, sacs, legs, hHead, fHead } };
}

function updateMatron(m, b, g, t) {
  const p = m.parts;
  m.group.position.set(b.x, b.y, b.z);
  m.group.rotation.y = g.anchor.yaw;
  setFlash(m.mats, b.flash > 0 ? 0.8 : 0);
  p.hang.visible = !b.floorPhase;
  p.floor.visible = b.floorPhase;
  const w = b.windupFrac();
  b.sacs.forEach((s, i) => {
    const { sm, gl } = p.sacs[i];
    if (!s.alive) { sm.scale.setScalar(0.55); sm.material.color.setRGB(0.24, 0.31, 0.08); sm.material.emissive.setRGB(0, 0, 0); gl.visible = false; return; }
    const k = 1 + Math.sin(t * 5 + i) * 0.08 + s.pulse * 0.6;
    sm.scale.setScalar(k);
    sm.material.emissive.setRGB(0.25 + s.pulse, 0.45 + s.pulse, 0.08);
    gl.material.opacity = 0.35 + s.pulse;
  });
  for (const hd of [p.hHead, p.fHead]) hd.mouth.scale.set(1, 0.6 + w * 1.6, 1);
  const step = Math.sin(t * 9);
  for (const L of p.legs) {
    const lx = L.s * (0.5 + L.i * 0.3), lz = (L.i - 1) * 0.35, off = step * (L.i % 2 ? 1 : -1) * 0.08;
    segment(p.floor, null, 0, [L.s * 0.3, 0.95, lz * 0.5], [lx, 1.35 + off, lz], L.a);
    segment(p.floor, null, 0, [lx, 1.35 + off, lz], [lx + L.s * 0.25, 0, lz * 1.2], L.c);
  }
  if (b.defeated) {
    m.body.rotation.x = Math.min(1, b.deathT / 1.4) * 1.2;
    setOpacity(m.mats, 1 - Math.max(0, b.deathT - 2.4) / 0.8);
  }
}

// ---- Choir ------------------------------------------------------------------------
function buildChoir() {
  const group = new THREE.Group();
  const heads = [0, 1, 2].map(() => {
    const h = new THREE.Group(); group.add(h);
    const mats = modelMaterials({ mask: [226, 222, 212], ribbon: [110, 20, 30], hole: [5, 5, 5] });
    const face = mesh(sphereGeo(0.3, 14), mats.mask, 0, 0, 0, h); face.scale.set(1, 1.33, 0.55);
    for (const s of [-1, 1]) mesh(sphereGeo(0.07, 6), mats.hole, s * 0.11, 0.06, -0.15, h);
    const mouth = mesh(sphereGeo(0.08, 8), basic(0xffd890), 0, -0.19, -0.15, h);
    const mglow = glowSprite([255, 200, 120], 0.7, 0.6); mglow.position.set(0, -0.19, -0.2); h.add(mglow);
    const halo = mesh(new THREE.TorusGeometry(0.32, 0.02, 6, 24), basic(0xffdc8c), 0, 0.52, 0, h); halo.rotation.x = Math.PI / 2;
    const shield = mesh(sphereGeo(0.52, 14), new THREE.MeshBasicMaterial({ color: 0x96b4ff, transparent: true, opacity: 0.12, depthWrite: false }), 0, 0, 0, h);
    const ribbons = [];
    for (let k = -2; k <= 2; k++) { const r = mesh(boxGeo(0.04, 1.3, 0.01), mats.ribbon, k * 0.08, -0.95, 0.05, h); ribbons.push(r); }
    const sing = glowSprite([255, 220, 140], 1.8, 0.4); h.add(sing);
    return { h, mats, mouth, mglow, halo, shield, ribbons, sing };
  });
  const altar = glowSprite([140, 160, 255], 3, 0.15); group.add(altar);
  return { group, heads, altar, mats: {} };
}

function updateChoir(m, b, g, t) {
  const hymn = b.action && b.action.name === 'hymn' ? b.windupFrac() : 0;
  m.altar.position.set(b.x, 2.5, b.z);
  m.altar.scale.setScalar(3 + hymn * 4);
  m.altar.material.opacity = 0.15 + hymn * 0.4;
  b.heads.forEach((hd, i) => {
    const v = m.heads[i];
    v.h.visible = hd.alive || b.defeated;
    v.h.position.set(hd.wx, hd.wy - (b.defeated ? b.deathT * 0.6 : 0), hd.wz);
    v.h.rotation.y = g.anchor.yaw;
    const singing = i === b.singer;
    v.mouth.visible = singing || hymn > 0;
    v.mglow.visible = v.mouth.visible;
    v.mouth.scale.set(1, 0.6 + Math.abs(Math.sin(t * 6)) + hymn, 1);
    v.halo.visible = singing; v.sing.visible = singing;
    v.shield.visible = !singing && !b.defeated;
    v.ribbons.forEach((r, k) => { r.rotation.z = Math.sin(t * 3 + k + i) * 0.15; });
    const dmg = 1 - hd.hp / 26;
    v.mats.mask.color.setRGB(0.89 - dmg * 0.25, 0.87 - dmg * 0.3, 0.83 - dmg * 0.3);
    setFlash(v.mats, hd.hurt > 0 ? 0.9 : singing ? 0.15 : 0);
    if (b.defeated) setOpacity(v.mats, Math.max(0, 1 - b.deathT / 2.2));
  });
}

// ---- Augustin Vale / the Heart ----------------------------------------------------------
const EYES = [[-1.7, 3.5], [1.7, 3.5], [-2.1, 1.3], [2.1, 1.3]];
function buildVale() {
  const group = new THREE.Group();
  const man = new THREE.Group(); group.add(man);
  const mats = modelMaterials({ coat: [20, 18, 24], vest: [150, 20, 30], skin: [210, 200, 190], hair: [230, 230, 230], cane: [60, 30, 20], flesh: [130, 24, 36], vein: [70, 10, 30], artery: [90, 20, 30], sclera: [235, 225, 200], iris: [190, 16, 16], lid: [60, 12, 20], core: [230, 200, 190] });
  mesh(cylGeo(0.26, 0.31, 1.5, 8), mats.coat, 0, 0.75, 0, man);
  mesh(boxGeo(0.2, 0.3, 0.05), mats.vest, 0, 1.38, -0.25, man);
  mesh(sphereGeo(0.14, 12), mats.skin, 0, 1.72, 0, man);
  mesh(boxGeo(0.3, 0.12, 0.3), mats.hair, 0, 1.84, 0.02, man);
  for (const s of [-1, 1]) mesh(sphereGeo(0.02, 4), basic(0xc040ff), s * 0.05, 1.74, -0.13, man);
  segment(man, mats.coat, 0.05, [-0.24, 1.45, 0], [-0.32, 0.8, -0.05]);
  const caneArm = segment(man, mats.coat, 0.05, [0.24, 1.45, 0], [0.42, 1.0, -0.15]);
  const cane = segment(man, mats.cane, 0.02, [0.4, 0.05, -0.2], [0.4, 1.6, -0.2]);
  const orb = mesh(sphereGeo(0.07, 8), basic(0xf0c0ff), 0.4, 1.7, -0.2, man);
  const orbGlow = glowSprite([220, 60, 255], 0.8, 0.7); orb.add(orbGlow);
  const aura = glowSprite([160, 40, 220], 2.8, 0.15); aura.position.y = 1; man.add(aura);

  const heart = new THREE.Group(); group.add(heart);
  const halves = [-1, 1].map((s) => {
    const hg = new THREE.Group(); heart.add(hg);
    const geo = new THREE.SphereGeometry(1, 18, 14, s < 0 ? Math.PI : 0, Math.PI);
    const hm = mesh(geo, mats.flesh, 0, 2.4, 0, hg); hm.scale.set(2.1, 2.0, 1.2);
    for (let k = 0; k < 4; k++) segment(hg, mats.vein, 0.05, [s * 0.3, 0.8 + k * 0.6, -1.0], [s * 1.6, 1.0 + k * 0.7, -0.75]);
    return hg;
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    segment(heart, mats.artery, 0.13, [Math.cos(a) * 1.5, 2.4 + Math.sin(a) * 1.4, 0.2], [Math.cos(a) * 6, 2.4 + Math.sin(a) * 3.4, 1.2]);
  }
  const eyes = EYES.map(([x, y]) => {
    const eg = new THREE.Group(); eg.position.set(x, y, -1.05); heart.add(eg);
    const socket = mesh(sphereGeo(0.4, 10), mats.lid, 0, 0, 0, eg); socket.scale.set(1, 0.75, 0.4);
    const ball = mesh(sphereGeo(0.34, 12), mats.sclera, 0, 0, -0.05, eg); ball.scale.set(1, 0.75, 0.35);
    const iris = mesh(sphereGeo(0.13, 10), basic(0xc01010), 0, 0, -0.16, eg); iris.scale.z = 0.3;
    const pupil = mesh(sphereGeo(0.05, 8), basic(0x000000), 0, 0, -0.2, eg);
    const gl = glowSprite([255, 60, 40], 1.2, 0.3); gl.position.z = -0.2; eg.add(gl);
    return { eg, ball, iris, pupil, gl };
  });
  const coreG = new THREE.Group(); coreG.position.set(0, 2.4, -0.3); heart.add(coreG);
  mesh(sphereGeo(0.7, 16), mats.core, 0, 0, 0, coreG);
  for (const s of [-1, 1]) mesh(sphereGeo(0.08, 6), basic(0x220000), s * 0.22, 0.1, -0.64, coreG);
  const coreMouth = mesh(sphereGeo(0.16, 8), basic(0x300000), 0, -0.28, -0.6, coreG);
  const coreGlow = glowSprite([255, 120, 80], 3.2, 0.5); coreGlow.position.z = -0.2; coreG.add(coreGlow);
  const tendrils = [0, 1].map(() => {
    const segs = [];
    for (let i = 0; i < 12; i++) segs.push(mesh(sphereGeo(1, 8), mats.flesh, 0, 0, 0, group));
    return segs;
  });
  return { group, mats, parts: { man, orb, aura, caneArm, cane, heart, halves, eyes, coreG, coreMouth, coreGlow, tendrils } };
}

function updateVale(m, b, g, t) {
  const p = m.parts;
  setFlash(m.mats, b.flash > 0 ? 0.6 : 0);
  const isMan = b.stage === 'man';
  p.man.visible = isMan;
  p.heart.visible = !isMan;
  const w = b.windupFrac();
  if (isMan) {
    p.man.position.set(b.x, 0, b.z);
    p.man.rotation.y = g.anchor.yaw;
    p.orb.position.y = 1.7 + w * 0.5;
    p.aura.material.opacity = 0.15 + w * 0.3;
  }
  // The group itself stays at the origin; the heart sits at (hx, hz).
  p.heart.position.set(b.hx, 0, b.hz);
  p.heart.rotation.y = g.anchor.yaw;
  const rise = b.stage === 'rising' ? 1 - b.trans / 3 : 1;
  const beat = 1 + Math.pow(Math.max(0, Math.sin(t * (b.stage === 'core' ? 7 : 4.5))), 8) * 0.06;
  p.heart.position.y = -(1 - rise) * 4.5 - (b.defeated ? b.deathT * 0.5 : 0);
  const opening = b.stage === 'opening' ? 1 - b.trans / 2.2 : b.stage === 'core' ? 1 : 0;
  p.halves.forEach((hg, i) => { hg.position.x = (i ? 1 : -1) * opening * 0.9; hg.scale.setScalar(beat); });
  p.coreG.visible = opening > 0;
  p.coreG.scale.setScalar(Math.max(0.01, opening));
  p.coreMouth.scale.set(1, 0.7 + Math.abs(Math.sin(t * 5)) * 0.6, 1);
  b.eyes.forEach((e, i) => {
    const v = p.eyes[i];
    const show = b.stage === 'heart' || b.stage === 'rising';
    v.eg.visible = show;
    const o = e.alive ? e.open : 0;
    v.ball.visible = e.alive && o > 0.05; v.iris.visible = v.ball.visible; v.pupil.visible = v.ball.visible; v.gl.visible = v.ball.visible;
    v.ball.scale.set(1, 0.75 * Math.max(0.05, o), 0.35);
    v.iris.position.x = Math.sin(t * 2) * 0.05; v.pupil.position.x = v.iris.position.x;
    v.gl.material.opacity = 0.3 * o;
  });
  const showT = b.stage === 'heart' || b.stage === 'core';
  b.tendrils.forEach((td, k) => {
    const segs = p.tendrils[k];
    const ok = showT && td.base;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      s.visible = !!ok;
      if (!ok) continue;
      const u = i / (segs.length - 1);
      const [bx, by, bz] = td.base;
      const cx = (bx + td.tx) / 2, cy = Math.max(by, td.ty) + 1.5, cz = (bz + td.tz) / 2;
      const q = (a, c, d) => (1 - u) * (1 - u) * a + 2 * (1 - u) * u * c + u * u * d;
      s.position.set(q(bx, cx, td.tx), q(by, cy, td.ty) - (1 - rise) * 4, q(bz, cz, td.tz));
      s.scale.setScalar(0.32 * (1 - u * 0.5) * (i === segs.length - 1 ? 1.3 : 1));
    }
  });
  if (b.defeated) setOpacity(m.mats, Math.max(0, 1 - b.deathT / 3));
}

export function buildBossModel(boss) {
  const id = boss.constructor.name;
  const m = id === 'Groundskeeper' ? buildGroundskeeper() : id === 'Matron' ? buildMatron() : id === 'Choir' ? buildChoir() : buildVale();
  m.update = id === 'Groundskeeper' ? updateGroundskeeper : id === 'Matron' ? updateMatron : id === 'Choir' ? updateChoir : updateVale;
  return m;
}
