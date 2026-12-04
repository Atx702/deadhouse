// Held guns. Built in Three space with the grip at the origin and the barrel along +z,
// so desktop can lookAt() the aim point and VR can hang the gun off a controller grip.
import * as THREE from 'three';
import { buildMuzzle } from './fx.js';

const M = (hex) => new THREE.MeshLambertMaterial({ color: hex });
const MAT = { metal: M(0x3a3c42), dark: M(0x1c1d21), light: M(0x6a6d75), wood: M(0x6e4426), glove: M(0x3a2e24), olive: M(0x56603a), brass: M(0xb89a4a) };
const box = (g, w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o; };
const cyl = (g, r, len, x, y, z, m, seg = 10) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z + len / 2); g.add(o); return o; };

function pistol() {
  const g = new THREE.Group();
  box(g, 0.034, 0.11, 0.05, 0, -0.045, -0.005, MAT.dark).rotation.x = -0.25; // grip
  box(g, 0.036, 0.034, 0.2, 0, 0.03, 0.06, MAT.metal);                        // slide
  box(g, 0.03, 0.02, 0.15, 0, 0.003, 0.05, MAT.dark);                          // frame
  box(g, 0.008, 0.012, 0.01, 0, 0.052, 0.15, MAT.light);                       // front sight
  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 4, 10, Math.PI), MAT.dark);
  guard.rotation.y = Math.PI / 2; guard.position.set(0, -0.005, 0.03); g.add(guard);
  return { g, tip: new THREE.Vector3(0, 0.03, 0.17) };
}
function shotgun() {
  const g = new THREE.Group();
  box(g, 0.04, 0.12, 0.06, 0, -0.05, -0.01, MAT.wood).rotation.x = -0.35;
  box(g, 0.045, 0.06, 0.22, 0, 0.0, -0.17, MAT.wood);                          // stock
  box(g, 0.046, 0.06, 0.2, 0, 0.02, 0.07, MAT.metal);                          // receiver
  cyl(g, 0.013, 0.52, 0, 0.04, 0.15, MAT.dark);                                // barrel
  cyl(g, 0.011, 0.42, 0, 0.012, 0.15, MAT.metal);                              // magazine tube
  box(g, 0.05, 0.045, 0.14, 0, 0.012, 0.3, MAT.wood);                          // pump
  return { g, tip: new THREE.Vector3(0, 0.04, 0.68) };
}
function smg() {
  const g = new THREE.Group();
  box(g, 0.034, 0.1, 0.045, 0, -0.045, 0, MAT.dark).rotation.x = -0.2;
  box(g, 0.05, 0.065, 0.28, 0, 0.025, 0.08, MAT.metal);
  box(g, 0.03, 0.16, 0.035, 0, -0.07, 0.13, MAT.dark);                         // magazine
  cyl(g, 0.012, 0.1, 0, 0.03, 0.22, MAT.dark);
  box(g, 0.012, 0.02, 0.2, 0, 0.0, -0.13, MAT.light);                          // wire stock
  box(g, 0.012, 0.06, 0.012, 0, -0.02, -0.23, MAT.light);
  box(g, 0.02, 0.02, 0.07, 0, 0.068, 0.04, MAT.dark);                          // sight rail
  return { g, tip: new THREE.Vector3(0, 0.03, 0.32) };
}
function launcher() {
  const g = new THREE.Group();
  box(g, 0.04, 0.11, 0.05, 0, -0.05, 0, MAT.dark).rotation.x = -0.25;
  cyl(g, 0.045, 0.36, 0, 0.04, -0.05, MAT.olive, 14);                          // tube
  cyl(g, 0.05, 0.03, 0, 0.04, 0.3, MAT.dark, 14);                              // muzzle ring
  box(g, 0.04, 0.05, 0.1, 0, -0.03, 0.17, MAT.dark);                           // fore grip
  box(g, 0.02, 0.05, 0.05, 0, 0.1, 0.05, MAT.metal);                           // ladder sight
  box(g, 0.05, 0.06, 0.14, 0, 0.02, -0.16, MAT.olive);                         // stock
  return { g, tip: new THREE.Vector3(0, 0.04, 0.34) };
}

function glove() {
  const g = new THREE.Group();
  box(g, 0.05, 0.085, 0.09, 0.0, -0.06, -0.035, MAT.glove).rotation.x = -0.25;
  box(g, 0.055, 0.03, 0.06, 0.0, -0.11, -0.05, MAT.glove);
  for (let i = 0; i < 3; i++) box(g, 0.05, 0.018, 0.024, 0.004, -0.03 - i * 0.022, 0.025, MAT.glove);
  return g;
}

export class HeldWeapon {
  constructor() {
    this.group = new THREE.Group();     // positioned by the view (camera rig or controller)
    this.pivot = new THREE.Group();     // recoil / cover offsets
    this.group.add(this.pivot);
    this.models = { pistol: pistol(), shotgun: shotgun(), smg: smg(), launcher: launcher() };
    for (const m of Object.values(this.models)) { m.g.visible = false; this.pivot.add(m.g); }
    this.pivot.add(glove());
    this.muzzle = buildMuzzle();
    this.pivot.add(this.muzzle.group);
    this.current = null;
    // Laser sight for VR aiming.
    const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1)]);
    this.laser = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.45, depthWrite: false }));
    this.laser.visible = false;
    this.pivot.add(this.laser);
  }

  set(id) {
    if (id === this.current) return;
    for (const [k, m] of Object.entries(this.models)) m.g.visible = k === id;
    this.current = id;
    const tip = this.models[id].tip;
    this.muzzle.group.position.copy(tip);
    this.laser.position.copy(tip);
  }

  // kick: player.kick (radians-ish), muzzle: player.muzzle timer, lower: 0..1 cover amount.
  update(player, lower, showLaser, laserLen = 30) {
    this.set(player.current);
    const k = player.kick;
    this.pivot.position.set(0, -lower * 0.25, -k * 0.6);
    this.pivot.rotation.set(-k * 3 - lower * 0.9, 0, 0);
    const on = player.muzzle > 0;
    this.muzzle.flash.visible = on;
    this.muzzle.flash.material.rotation = Math.random() * 6;
    const s = player.current === 'shotgun' ? 0.5 : player.current === 'launcher' ? 0.45 : 0.3;
    this.muzzle.flash.scale.set(s, s, 1);
    this.muzzle.light.intensity = on ? 4 : 0;
    this.laser.visible = showLaser;
    this.laser.scale.z = laserLen;
  }
}
