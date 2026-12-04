// 3D enemy models built from primitives, animated from the existing enemy AI state.
// Model space: y up, the creature faces -z (toward the player).
import * as THREE from 'three';
import { clamp } from '../engine/math.js';
import { mesh, limb, boxGeo, sphereGeo, cylGeo, modelMaterials, setFlash, setOpacity, setGlow, glowSprite, textSprite } from './util.js';

function base(colors) {
  const group = new THREE.Group();
  const body = new THREE.Group();   // falls over on death
  const fig = new THREE.Group();    // crouches / rises
  group.add(body); body.add(fig);
  const mats = modelMaterials(colors);
  return { group, body, fig, mats, parts: {} };
}

function eyesOn(parent, y, z, sep, r, rgb, mats) {
  mats.eye = mats.eye || new THREE.MeshBasicMaterial({ color: new THREE.Color(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255) });
  mesh(sphereGeo(r, 6), mats.eye, -sep, y, z, parent);
  mesh(sphereGeo(r, 6), mats.eye, sep, y, z, parent);
}

function humanoid(m, o) {
  const { fig, mats, parts } = m;
  parts.legL = limb(fig, -o.hipW, o.hip, 0, o.hip, o.legR, mats.pants);
  parts.legR = limb(fig, o.hipW, o.hip, 0, o.hip, o.legR, mats.pants);
  parts.torso = mesh(boxGeo(o.torsoW, o.torsoH, o.torsoD), mats.shirt, 0, o.hip + o.torsoH / 2, 0, fig);
  const sh = o.hip + o.torsoH - 0.06;
  parts.armL = limb(fig, -(o.torsoW / 2 + o.armR), sh, 0, o.armLen, o.armR, mats.skin);
  parts.armR = limb(fig, o.torsoW / 2 + o.armR, sh, 0, o.armLen, o.armR, mats.skin);
  parts.head = new THREE.Group();
  parts.head.position.y = o.headY;
  fig.add(parts.head);
  mesh(sphereGeo(o.headR, 12), mats.skin, 0, 0, 0, parts.head);
  parts.stump = mesh(sphereGeo(o.headR * 0.45, 6), mats.blood, 0, -o.headR * 0.7, 0, fig);
  parts.stump.position.y = o.headY - o.headR * 0.8;
  parts.stump.visible = false;
}

const BUILD = {
  rotter() {
    const m = base({ skin: [118, 130, 104], shirt: [92, 86, 74], pants: [46, 44, 52], blood: [110, 10, 12], dark: [30, 10, 10] });
    humanoid(m, { hip: 0.9, hipW: 0.1, legR: 0.07, torsoW: 0.44, torsoH: 0.58, torsoD: 0.24, armR: 0.05, armLen: 0.62, headY: 1.62, headR: 0.14 });
    mesh(boxGeo(0.2, 0.22, 0.02), m.mats.blood, 0.04, 1.15, -0.125, m.fig);
    mesh(boxGeo(0.12, 0.05, 0.05), m.mats.dark, 0, -0.07, -0.11, m.parts.head);
    eyesOn(m.parts.head, 0.02, -0.12, 0.05, 0.022, [255, 214, 120], m.mats);
    return m;
  },
  crawler() {
    const m = base({ skin: [140, 120, 112], pants: [140, 120, 112], blood: [110, 10, 12], dark: [40, 6, 8] });
    const { fig, mats, parts } = m;
    const torso = mesh(sphereGeo(0.3, 10), mats.skin, 0, 0.32, 0.05, fig);
    torso.scale.set(1.15, 0.5, 1.4);
    parts.legs = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const l = limb(fig, sx * 0.24, 0.34, sz * 0.25, 0.48, 0.035, mats.skin);
      l.rotation.z = sx * 0.95;
      parts.legs.push(l);
    }
    parts.head = new THREE.Group(); parts.head.position.set(0, 0.48, -0.38); fig.add(parts.head);
    mesh(sphereGeo(0.15, 10), mats.skin, 0, 0, 0, parts.head);
    mesh(boxGeo(0.14, 0.06, 0.06), mats.dark, 0, -0.06, -0.12, parts.head);
    eyesOn(parts.head, 0.03, -0.13, 0.055, 0.022, [255, 60, 40], mats);
    parts.stump = mesh(sphereGeo(0.07, 6), mats.blood, 0, 0.44, -0.34, fig); parts.stump.visible = false;
    return m;
  },
  spitter() {
    const m = base({ skin: [120, 128, 92], shirt: [120, 128, 92], pants: [50, 46, 40], blood: [110, 200, 40], dark: [30, 10, 10], sac: [120, 210, 40] });
    humanoid(m, { hip: 0.85, hipW: 0.12, legR: 0.08, torsoW: 0.5, torsoH: 0.62, torsoD: 0.4, armR: 0.045, armLen: 0.55, headY: 1.76, headR: 0.15 });
    m.parts.torso.geometry = sphereGeo(0.38, 12); m.parts.torso.scale.set(1, 1.05, 0.9); m.parts.torso.position.y = 1.18;
    m.parts.sac = mesh(sphereGeo(0.16, 12), m.mats.sac, 0, 1.5, -0.2, m.fig);
    m.parts.glow = glowSprite([150, 255, 60], 0.8, 0.5); m.parts.glow.position.set(0, 1.5, -0.25); m.fig.add(m.parts.glow);
    eyesOn(m.parts.head, 0.02, -0.13, 0.05, 0.022, [255, 214, 120], m.mats);
    return m;
  },
  brute() {
    const m = base({ skin: [132, 120, 104], shirt: [132, 120, 104], pants: [40, 36, 34], iron: [70, 70, 76], blood: [110, 10, 12] });
    humanoid(m, { hip: 1.1, hipW: 0.22, legR: 0.13, torsoW: 1.1, torsoH: 0.92, torsoD: 0.55, armR: 0.11, armLen: 1.0, headY: 2.2, headR: 0.17 });
    mesh(boxGeo(0.8, 0.62, 0.06), m.mats.iron, 0, 1.55, -0.3, m.fig);
    mesh(boxGeo(0.36, 0.18, 0.36), m.mats.iron, 0, 0.08, 0, m.parts.head);
    const visor = new THREE.MeshBasicMaterial({ color: 0xff5a28 });
    mesh(boxGeo(0.22, 0.03, 0.02), visor, 0, 0.02, -0.19, m.parts.head);
    for (const a of [m.parts.armL, m.parts.armR]) mesh(sphereGeo(0.15, 8), m.mats.skin, 0, -1.02, 0, a);
    return m;
  },
  cultist() {
    const m = base({ robe: [92, 16, 22], dark: [30, 8, 10], wood: [84, 60, 38], plank: [60, 42, 26], skin: [92, 16, 22], pants: [92, 16, 22] });
    const { fig, mats, parts } = m;
    mesh(cylGeo(0.16, 0.34, 1.48, 8), mats.robe, 0, 0.74, 0, fig);
    mesh(cylGeo(0.0, 0.2, 0.42, 8), mats.robe, 0, 1.72, 0.02, fig);
    parts.head = new THREE.Group(); parts.head.position.y = 1.62; fig.add(parts.head);
    mesh(sphereGeo(0.12, 10), mats.dark, 0, 0, -0.04, parts.head);
    eyesOn(parts.head, 0, -0.15, 0.045, 0.018, [255, 200, 140], mats);
    parts.bow = new THREE.Group(); parts.bow.position.set(0, 1.25, -0.35); fig.add(parts.bow);
    mesh(boxGeo(0.62, 0.035, 0.05), mats.wood, 0, 0, 0, parts.bow);
    mesh(boxGeo(0.05, 0.05, 0.4), mats.wood, 0, 0, 0.15, parts.bow);
    for (const s of [-1, 1]) { const a = limb(fig, s * 0.2, 1.42, 0, 0.42, 0.045, mats.robe); a.rotation.x = 1.1; a.rotation.z = -s * 0.25; }
    const bar = new THREE.Group(); bar.position.z = -0.55; m.group.add(bar);
    mesh(boxGeo(1.1, 0.95, 0.1), mats.wood, 0, 0.475, 0, bar);
    for (const y of [0.3, 0.62]) mesh(boxGeo(1.12, 0.05, 0.12), mats.plank, 0, y, 0, bar);
    const brace = mesh(boxGeo(1.25, 0.08, 0.12), mats.plank, 0, 0.48, -0.02, bar); brace.rotation.z = 0.65;
    parts.barricade = bar;
    parts.stump = mesh(sphereGeo(0.06, 6), mats.dark, 0, 1.55, 0, fig); parts.stump.visible = false;
    return m;
  },
  wraith() {
    const m = base({ body: [90, 110, 150], pale: [200, 210, 225], arm: [150, 170, 210], hole: [5, 5, 5] });
    const { fig, mats, parts } = m;
    for (const k of ['body', 'arm', 'pale']) setGlow(mats[k], [80, 110, 170], 0.5);
    mesh(cylGeo(0.3, 0.03, 1.1, 8), mats.body, 0, -0.25, 0, fig);
    parts.head = new THREE.Group(); parts.head.position.y = 0.42; fig.add(parts.head);
    mesh(sphereGeo(0.19, 12), mats.pale, 0, 0, 0, parts.head);
    for (const s of [-1, 1]) mesh(sphereGeo(0.05, 6), mats.hole, s * 0.07, 0.03, -0.16, parts.head);
    parts.mouth = mesh(sphereGeo(0.05, 6), mats.hole, 0, -0.1, -0.16, parts.head);
    parts.armL = limb(fig, -0.24, 0.22, 0, 0.6, 0.035, mats.arm);
    parts.armR = limb(fig, 0.24, 0.22, 0, 0.6, 0.035, mats.arm);
    parts.glow = glowSprite([120, 160, 255], 1.6, 0.35); fig.add(parts.glow);
    return m;
  },
  survivor() {
    const m = base({ skin: [196, 156, 124], shirt: [205, 205, 200], pants: [40, 46, 70], blood: [110, 10, 12], hair: [60, 40, 26] });
    humanoid(m, { hip: 0.9, hipW: 0.09, legR: 0.065, torsoW: 0.42, torsoH: 0.6, torsoD: 0.24, armR: 0.045, armLen: 0.6, headY: 1.62, headR: 0.13 });
    mesh(sphereGeo(0.135, 10), m.mats.hair, 0, 0.04, 0.02, m.parts.head).scale.set(1, 0.8, 1);
    m.parts.label = textSprite("DON'T SHOOT", '#7fd4ff', 0.22);
    m.parts.label.position.y = 2.1;
    m.group.add(m.parts.label);
    return m;
  },
};

export function buildEnemyModel(e) {
  const m = BUILD[e.type]();
  if (e.gold) { m.gold = glowSprite([255, 200, 60], 2.4, 0.5); m.gold.position.y = 1; m.group.add(m.gold); }
  m.group.traverse((o) => { o.userData.enemy = e; });
  return m;
}

// Per-frame pose update.
export function updateEnemyModel(m, e, g, t) {
  const d = e.def, p = m.parts;
  const a = g.anchor;
  m.group.position.set(e.x, e.y + e.riseOffset(), e.z);
  let fx = a.x - e.x, fz = a.z - e.z;
  if (d.civilian) { fx = e.tx - e.x; fz = e.tz - e.z; }
  m.group.rotation.y = Math.atan2(-fx, -fz);
  const walking = e.state === 'advance';
  const wind = e.state === 'windup' ? 1 - e.windupT / e.windupMax : 0;
  const swing = walking ? Math.sin(e.anim * (d.civilian ? 11 : e.type === 'brute' ? 3.6 : 5.5)) : Math.sin(e.anim * 1.3) * 0.1;
  setFlash(m.mats, e.flash > 0 ? 0.9 : 0);
  if (p.legL) { p.legL.rotation.x = swing * (d.civilian ? 0.8 : 0.45); p.legR.rotation.x = -swing * (d.civilian ? 0.8 : 0.45); }
  switch (e.type) {
    case 'rotter': case 'spitter': case 'brute': {
      const reach = e.type === 'spitter' ? 0.4 : 1.25;
      p.armL.rotation.x = reach + wind * 1.3 + swing * 0.1;
      p.armR.rotation.x = reach + wind * 1.3 - swing * 0.1;
      p.armL.rotation.z = -0.15; p.armR.rotation.z = 0.15;
      m.fig.rotation.z = Math.sin(e.anim * 2.7) * 0.05 + e.lean;
      if (p.sac) {
        const s = 1 + wind * 0.8 + Math.sin(t * 6) * 0.05;
        p.sac.scale.setScalar(s);
        setGlow(p.sac.material, [120, 220, 40], 0.4 + wind * 1.2);
        p.glow.material.opacity = 0.3 + wind * 0.6;
      }
      break;
    }
    case 'crawler': {
      const sp = Math.sin(e.anim * 14) * (walking ? 1 : 0.2);
      p.legs.forEach((l, i) => { l.rotation.x = sp * (i % 2 ? 0.4 : -0.4); });
      m.fig.position.y = wind * 0.12;
      m.fig.rotation.x = -wind * 0.25;
      break;
    }
    case 'cultist': {
      m.fig.position.y = -e.popOffset();
      p.bow.position.y = 1.25 + wind * 0.3;
      break;
    }
    case 'wraith': {
      const vis = e.visible || e.state === 'windup' ? 0.85 : 0.12 + Math.random() * 0.08;
      setOpacity(m.mats, vis);
      p.glow.material.opacity = vis * 0.4;
      p.armL.rotation.x = 0.4 + wind * 1.5; p.armR.rotation.x = 0.4 + wind * 1.5;
      p.armL.rotation.z = -0.5; p.armR.rotation.z = 0.5;
      p.mouth.scale.set(1, 1 + wind * 2.5, 1);
      m.fig.rotation.z = Math.sin(t * 2) * 0.08;
      break;
    }
    case 'survivor': {
      p.armL.rotation.x = 2.6; p.armR.rotation.x = 2.6;
      p.armL.rotation.z = -0.3; p.armR.rotation.z = 0.3;
      break;
    }
    default: break;
  }
  if (p.head && e.headless) { p.head.visible = false; if (p.stump) p.stump.visible = true; }
  if (m.gold) m.gold.visible = e.state !== 'dying';
  // Death: fall backward, then fade.
  if (e.state === 'dying') {
    const k = clamp(e.deathT / 0.55, 0, 1);
    if (e.type === 'wraith') { setOpacity(m.mats, 1 - k); m.fig.scale.setScalar(1 + k * 0.6); }
    else {
      m.body.rotation.x = k * k * 1.45;
      if (e.deathT > 1.0) setOpacity(m.mats, clamp(1 - (e.deathT - 1.0) / 0.6, 0, 1));
    }
    if (p.label) p.label.visible = false;
  } else if (e.type !== 'wraith' && m.mats.skin && m.mats.skin.opacity !== 1) setOpacity(m.mats, 1);
}
