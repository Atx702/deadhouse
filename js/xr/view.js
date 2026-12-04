// The Three.js / WebXR presentation layer. Game logic is untouched by rendering: each frame
// the view mirrors the current screen's state (world, enemies, boss, effects) into a scene.
// Desktop: a WebGL canvas under the 2D overlay (HUD, menus, dialogue).
// VR: the overlay becomes a floating panel; controllers aim, fire and point at menus.
import * as THREE from 'three';
import { Renderer } from '../engine/renderer3d.js';
import { buildLevelGroup } from './levelMesh.js';
import { buildEnemyModel, updateEnemyModel } from './models.js';
import { buildBossModel } from './bossModels.js';
import { ParticleView, buildProjectile, updateProjectile, buildPickup, updatePickup, buildBreakable, DangerRings } from './fx.js';
import { HeldWeapon } from './weapon.js';
import { rgbToColor, lambert, boxGeo, mesh } from './util.js';

THREE.ColorManagement.enabled = false;

const COVER_COL = { stone: [92, 90, 84], hedge: [34, 56, 28], wood: [92, 64, 38], pew: [70, 44, 26], flesh: [110, 30, 38] };
const CINEMATIC = new Set(['intro', 'bossIntro', 'outro', 'done']);

export class View {
  constructor(app, glCanvas, uiCanvas) {
    this.app = app;
    this.uiCanvas = uiCanvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    r.xr.enabled = true;
    r.xr.setReferenceSpaceType('local-floor');
    r.xr.setFramebufferScaleFactor(1.0);

    this.scene = new THREE.Scene();
    this.root = new THREE.Group();
    this.root.scale.x = -1;               // game space is left-handed
    this.scene.add(this.root);
    this.rig = new THREE.Group();
    this.scene.add(this.rig);
    this.camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.05, 400);
    this.camera.rotation.order = 'YXZ';
    this.rig.add(this.camera);

    // Lights for the animated models (level geometry is baked).
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x404040, 1);
    this.scene.add(this.hemi);
    this.lightPool = [];
    for (let i = 0; i < 5; i++) { const l = new THREE.PointLight(0xffffff, 0, 8, 1.3); this.root.add(l); this.lightPool.push(l); }
    this.headLamp = new THREE.PointLight(0xffe8cc, 2.2, 9, 1.4);
    this.camera.add(this.headLamp);

    this.particles = new ParticleView(this.root);
    this.dangers = new DangerRings(this.root);
    this.weapon = new HeldWeapon();
    this.maps = { enemies: new Map(), projectiles: new Map(), pickups: new Map(), breakables: new Map(), walkers: new Map() };
    this.bossModel = null; this.bossRef = null;
    this.world = null; this.level = null;
    this.barricade = null; this.barricadeKey = '';

    // Aim camera for VR: a virtual software camera on the controller ray so the game's
    // screen-space hit tests work unchanged with the aim point at screen centre.
    this.aimR = new Renderer(null, 1280, 720);
    this.aimCam = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0, roll: 0 };

    // Fade + hurt spheres around the head.
    const sphere = (hex) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), new THREE.MeshBasicMaterial({ color: hex, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }));
      m.renderOrder = 3000; m.visible = false; this.camera.add(m); return m;
    };
    this.fadeSphere = sphere(0x000000);
    this.hurtSphere = sphere(0x8a0000);

    // VR UI panel showing the 2D overlay canvas.
    this.uiTex = new THREE.CanvasTexture(uiCanvas);
    this.uiTex.minFilter = THREE.LinearFilter; this.uiTex.generateMipmaps = false;
    this.panel = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.8), new THREE.MeshBasicMaterial({ map: this.uiTex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    this.panel.renderOrder = 2000;
    this.panel.visible = false;
    this.rig.add(this.panel);
    this.panelBack = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.9), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false, fog: false }));
    this.panelBack.renderOrder = 1999; this.panelBack.position.z = -0.01;
    this.panel.add(this.panelBack);

    this.setupXR();
    this.ray = new THREE.Raycaster();
    this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3(); this.tmpQ = new THREE.Quaternion();
    this.standMax = 1.55;
    this.headPos = [0, 1.6, 0];
    this.inVR = false;
  }

  // ---- WebXR setup -------------------------------------------------------------------------
  setupXR() {
    const r = this.renderer;
    this.hands = [0, 1].map((i) => {
      const ctrl = r.xr.getController(i);
      const grip = r.xr.getControllerGrip(i);
      this.rig.add(ctrl, grip);
      const pg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
      const pointer = new THREE.Line(pg, new THREE.LineBasicMaterial({ color: 0xe8dcc2, transparent: true, opacity: 0.7 }));
      pointer.visible = false;
      ctrl.add(pointer);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe0a0, depthTest: false }));
      dot.renderOrder = 2100; dot.visible = false; this.rig.add(dot);
      const hand = { i, ctrl, grip, pointer, dot, source: null, prev: [], stickX: 0, stickY: 0 };
      ctrl.addEventListener('connected', (e) => { hand.source = e.data; });
      ctrl.addEventListener('selectstart', () => this.app.audio.unlock()); // a trigger pull is a user gesture
      ctrl.addEventListener('disconnected', () => { hand.source = null; });
      return hand;
    });
    this.gunHand = 1;
    r.xr.addEventListener('sessionstart', () => {
      this.inVR = true;
      this.standMax = 1.4;
      document.body.classList.add('in-vr');
      this.app.audio.unlock();
    });
    r.xr.addEventListener('sessionend', () => {
      this.inVR = false;
      document.body.classList.remove('in-vr');
      this.app.input.vrCover = false;
      this.camera.position.set(0, 0, 0);
      this.camera.quaternion.identity();
    });
  }

  async enterVR() {
    if (!navigator.xr) return;
    const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
    await this.renderer.xr.setSession(s);
  }

  resize(w, h) {
    if (this.renderer.xr.isPresenting) return;
    this.renderer.setSize(w, h, false);
  }

  // ---- Per-frame input from XR controllers (runs before the screen updates) ------------------
  beginFrame() {
    if (!this.inVR) return;
    const inp = this.app.input;
    const session = this.activeSession();
    const interactive = this.panelInteractive(session);
    let triggerHeld = false, triggerPressed = false, grip = false;
    for (const h of this.hands) {
      const gp = h.source && h.source.gamepad;
      if (!gp) continue;
      const b = gp.buttons.map((x) => x.pressed);
      const was = (k) => !!h.prev[k];
      if (b[0]) { triggerHeld = true; if (!was(0)) { triggerPressed = true; this.gunHand = h.i; } }
      if (b[1]) grip = true;
      if (b[4] && !was(4)) { inp.pressed.add(interactive ? 'Enter' : 'KeyE'); }
      if (b[5] && !was(5)) inp.pressed.add('Escape');
      const ax = gp.axes[2] ?? 0, ay = gp.axes[3] ?? 0;
      if (Math.abs(ax) > 0.7 && Math.abs(h.stickX) <= 0.7) inp.pressed.add(ax > 0 ? 'KeyE' : 'KeyQ');
      if (interactive && Math.abs(ay) > 0.7 && Math.abs(h.stickY) <= 0.7) inp.pressed.add(ay > 0 ? 'ArrowDown' : 'ArrowUp');
      h.stickX = ax; h.stickY = ay;
      h.prev = b;
      if (h.source.handedness === 'right' && !this.gunHandChosen) { this.gunHand = h.i; this.gunHandChosen = true; }
    }
    inp.down = triggerHeld;
    if (triggerPressed) inp.clicked = true;
    // Duck to cover: head below the calibrated standing height, or hold a grip button.
    const headY = this.headPos[1];
    this.standMax = Math.max(this.standMax, headY);
    const ducked = headY < Math.max(0.9, this.standMax - 0.32);
    inp.vrCover = grip || ducked;
    // Laser pointer on the UI panel.
    for (const h of this.hands) { h.pointer.visible = false; h.dot.visible = false; }
    if (interactive && this.panel.visible) {
      const h = this.hands[this.gunHand];
      this.rayFrom(h.ctrl);
      const hit = this.ray.intersectObject(this.panel, false)[0];
      h.pointer.visible = true;
      h.pointer.scale.z = hit ? hit.distance : 3;
      if (hit && hit.uv) {
        inp.x = hit.uv.x * 1280; inp.y = (1 - hit.uv.y) * 720;
        h.dot.visible = true;
        h.dot.position.copy(this.rig.worldToLocal(hit.point.clone()));
      }
    }
  }

  rayFrom(obj) {
    obj.updateMatrixWorld(true);
    this.tmp.setFromMatrixPosition(obj.matrixWorld);
    this.tmpQ.setFromRotationMatrix(obj.matrixWorld);
    this.tmp2.set(0, 0, -1).applyQuaternion(this.tmpQ);
    this.ray.set(this.tmp, this.tmp2);
    return [this.tmp, this.tmp2];
  }

  activeSession() {
    const s = this.app.screen;
    return s && s.session ? s.session : null;
  }

  panelInteractive(session) {
    const scr = this.app.screen;
    if (!session) return true;
    return scr.paused || !!scr.over || !!session.dialogue || session.phase === 'done';
  }

  // Called by the session right before it fires, so aim is fresh for this frame.
  prepareAim(g) {
    if (!this.inVR) { g.r = this.app.r; g.aim = g.input; g.headPos = null; return; }
    const h = this.hands[this.gunHand];
    const [o, d] = this.rayFrom(h.ctrl);
    // Three -> game coordinates (mirror x).
    const c = this.aimCam;
    c.x = -o.x; c.y = o.y; c.z = o.z;
    const dx = -d.x, dy = d.y, dz = d.z;
    c.yaw = Math.atan2(dx, dz);
    c.pitch = Math.asin(Math.max(-1, Math.min(1, dy)));
    c.roll = 0;
    this.aimR.setCamera(c);
    g.r = this.aimR;
    g.aim = { x: 640, y: 360 };
    g.headPos = this.headPos;
  }

  // ---- Scene sync -----------------------------------------------------------------------------
  setWorld(world) {
    if (world === this.world) return;
    if (this.level) this.root.remove(this.level);
    this.clearEntities();
    this.world = world;
    this.level = buildLevelGroup(world);
    this.root.add(this.level);
    const p = world.pal;
    const fog = rgbToColor(p.fog);
    this.scene.fog = new THREE.Fog(fog, p.fogStart, p.fogEnd + 4);
    this.scene.background = fog;
    this.sky = this.level.children.find((c) => c.userData.isSky) || null;
    this.allLights = [];
    for (const rm of world.rooms) for (const l of rm.lights) this.allLights.push(l);
  }

  clearEntities() {
    for (const map of Object.values(this.maps)) {
      for (const m of map.values()) this.root.remove(m.group);
      map.clear();
    }
    if (this.bossModel) { this.root.remove(this.bossModel.group); this.bossModel = null; this.bossRef = null; }
    if (this.barricade) { this.root.remove(this.barricade); this.barricade = null; this.barricadeKey = ''; }
  }

  sync(map, list, build, update) {
    const seen = new Set();
    for (const o of list) {
      let m = map.get(o);
      if (!m) { m = build(o); map.set(o, m); this.root.add(m.group); }
      update(m, o);
      seen.add(o);
    }
    for (const [o, m] of map) {
      if (seen.has(o)) continue;
      this.root.remove(m.group);
      if (m.mats) for (const mat of Object.values(m.mats)) mat.dispose();
      map.delete(o);
    }
  }

  updateBarricade(g) {
    const st = g.stations[g.si];
    const key = `${g.si}:${g.anchor.x}:${g.anchor.z}`;
    if (key !== this.barricadeKey) {
      if (this.barricade) this.root.remove(this.barricade);
      const b = new THREE.Group();
      const col = COVER_COL[st.cover] || COVER_COL.wood;
      const h = this.inVR ? Math.max(0.9, Math.min(1.3, this.standMax - 0.5)) : 1.05;
      const mat = lambert(col);
      const dark = lambert(col.map((v) => v * 0.6));
      if (st.cover === 'hedge') {
        mesh(boxGeo(1.7, h, 0.5), mat, 0, h / 2, 0, b);
        for (let i = 0; i < 9; i++) mesh(new THREE.SphereGeometry(0.2 + (i % 3) * 0.05, 7, 5), i % 2 ? mat : dark, -0.8 + i * 0.2, h - 0.05 + (i % 2) * 0.06, -0.1 + (i % 3) * 0.08, b);
      } else if (st.cover === 'stone') {
        for (let row = 0; row < 3; row++) for (let k = 0; k < 4; k++) mesh(boxGeo(0.42, h / 3 - 0.02, 0.32), (row + k) % 2 ? mat : dark, -0.63 + k * 0.42 + (row % 2) * 0.1, h / 6 + (row * h) / 3, 0, b);
      } else {
        mesh(boxGeo(1.7, h, 0.12), mat, 0, h / 2, 0, b);
        for (let i = 0; i < 4; i++) mesh(boxGeo(1.72, 0.04, 0.14), dark, 0, 0.12 + (i * (h - 0.2)) / 3, 0, b);
        mesh(boxGeo(1.8, 0.08, 0.22), dark, 0, h, 0, b);
      }
      const fx = Math.sin(g.anchor.yaw), fz = Math.cos(g.anchor.yaw);
      b.position.set(g.anchor.x + fx * 0.8, 0, g.anchor.z + fz * 0.8);
      b.rotation.y = g.anchor.yaw;
      this.root.add(b);
      this.barricade = b; this.barricadeKey = key;
    }
    this.barricade.visible = !CINEMATIC.has(g.phase) && g.phase !== 'moving' && !(g.boss && g.phase === 'bossDown');
  }

  // ---- Lighting --------------------------------------------------------------------------------
  updateLighting(world, px, pz, playerMuzzle) {
    const pal = world.pal;
    const fl = world.flash * (pal.storm ? pal.flashAmt ?? 0.5 : 0);
    const a = pal.ambient, ex = pal.exposure ?? 1.6;
    this.hemi.color.setRGB((a[0] + fl) * ex * 1.6, (a[1] + fl) * ex * 1.6, (a[2] + fl * 1.2) * ex * 1.6);
    this.hemi.groundColor.setRGB(a[0] * ex * 0.6, a[1] * ex * 0.6, a[2] * ex * 0.6);
    // Nearest static + all dynamic lights drive the pool.
    const cands = [];
    for (const l of world.dynLights) cands.push({ l, d: -1 });
    for (const l of this.allLights) cands.push({ l, d: Math.hypot(l.x - px, l.z - pz) });
    cands.sort((p, q) => p.d - q.d);
    this.lightPool.forEach((pl, i) => {
      const c = cands[i];
      if (!c || c.d > 22) { pl.intensity = 0; return; }
      const l = c.l;
      pl.position.set(l.x, l.y, l.z);
      pl.color.setRGB(l.col[0], l.col[1], l.col[2]);
      pl.distance = l.r * 1.3;
      pl.intensity = (l.cur ?? l.base ?? l.i) * 7;
    });
    this.headLamp.intensity = 1.6 + (playerMuzzle > 0 ? 3 : 0);
    // Baked room shading: modulate by flicker, lightning and dynamic lights.
    const dyn = Math.min(0.5, world.dynLights.reduce((s, l) => s + (l.cur || 0), 0) * 0.06);
    for (const e of this.level.userData.rooms) {
      let sum = 0, n = 0;
      for (const l of e.room.lights) { sum += l.base > 0 ? (l.cur ?? l.base) / l.base : 1; n++; }
      const k = (n ? 0.78 + 0.22 * (sum / n) : 1) * (1 + fl * 1.3) + dyn;
      e.mat.color.setScalar(k);
      if (e.winMat) e.winMat.color.setScalar(1 + world.flash * 2.2);
    }
    if (this.sky) {
      this.sky.position.set(px, 0, pz);
      if (this.sky.userData.skyMat) this.sky.userData.skyMat.color.setScalar(1 + world.flash * 2);
    }
  }

  // ---- Render -------------------------------------------------------------------------------------
  render() {
    const scr = this.app.screen;
    const session = this.activeSession();
    const t = performance.now() / 1000;
    let rigX = 0, rigZ = 0, rigYaw = 0;
    if (session) {
      this.renderSession(session, t);
      const base = session.phase === 'moving' ? session.camPos : session.anchor;
      rigX = base.x; rigZ = base.z; rigYaw = base.yaw;
    } else {
      this.weapon.group.visible = false;
      this.dangers.sync([], t, this.headPos);
      for (const k of ['enemies', 'projectiles', 'pickups', 'breakables']) this.sync(this.maps[k], [], null, null);
      if (this.barricade) this.barricade.visible = false;
      if (this.bossModel) { this.root.remove(this.bossModel.group); this.bossModel = null; this.bossRef = null; }
      const bg = scr && scr.bg;
      if (bg) {
        this.setWorld(bg.world);
        const fakeG = { anchor: { x: bg.cam.x, z: bg.cam.z, yaw: 0 } };
        this.sync(this.maps.walkers, bg.walkers, (e) => buildEnemyModel(e), (m, e) => updateEnemyModel(m, e, fakeG, bg.t));
        this.particles.sync([]);
        if (!this.inVR) this.placeDesktopCamera(bg.cam);
        rigX = 0; rigZ = 1.5; rigYaw = 0;
        this.updateLighting(bg.world, bg.cam.x, bg.cam.z, 0);
      } else if (this.world) {
        this.sync(this.maps.walkers, [], null, null);
      }
    }
    if (!session || !scr.bg) { /* nothing */ }
    if (session && session.world !== this.world) this.setWorld(session.world);

    // VR rig + panel.
    if (this.inVR) {
      this.rig.position.set(-rigX, 0, rigZ);
      this.rig.rotation.set(0, Math.PI - rigYaw, 0);
      this.camera.updateMatrixWorld(true);
      const xrCam = this.renderer.xr.getCamera();
      xrCam.getWorldPosition(this.tmp);
      this.headPos = [-this.tmp.x, this.tmp.y, this.tmp.z];
      this.headY = this.tmp.y;
      // Head height relative to the rig floor.
      this.headPos[1] = this.tmp.y;
      const interactive = this.panelInteractive(session);
      this.panel.visible = true;
      this.panelBack.visible = interactive;
      if (interactive) { this.panel.position.set(0, 1.45, -2.0); this.panel.scale.setScalar(1); }
      else { this.panel.position.set(0, 1.55, -2.7); this.panel.scale.setScalar(1.25); }
      this.uiTex.needsUpdate = true;
      const proj = xrCam.cameras && xrCam.cameras[0] ? xrCam.cameras[0].projectionMatrix.elements[5] : 1;
      this.particles.setScale(800 * proj);
    } else {
      this.panel.visible = false;
      this.rig.position.set(0, 0, 0);
      this.rig.rotation.set(0, 0, 0);
      const size = this.renderer.getDrawingBufferSize(this.tmp2);
      this.particles.setScale(size.y * 0.5 * this.camera.projectionMatrix.elements[5]);
    }
    if (this.world) this.renderer.render(this.scene, this.camera);
    else { this.renderer.setClearColor(0x000000); this.renderer.clear(); }
  }

  placeDesktopCamera(c) {
    this.camera.position.set(-c.x, c.y, c.z);
    this.camera.rotation.set(c.pitch, Math.PI - c.yaw, -(c.roll || 0), 'YXZ');
    this.camera.updateMatrixWorld(true);
  }

  renderSession(g, t) {
    this.setWorld(g.world);
    this.sync(this.maps.walkers, [], null, null);
    if (!this.inVR) this.placeDesktopCamera(g.cam);
    this.sync(this.maps.enemies, g.enemies, (e) => buildEnemyModel(e), (m, e) => updateEnemyModel(m, e, g, t));
    this.sync(this.maps.projectiles, g.projectiles, (p) => buildProjectile(p), (m, p) => updateProjectile(m, p, g, t));
    this.sync(this.maps.pickups, g.pickups, (p) => buildPickup(p), (m, p) => updatePickup(m, p, t));
    this.sync(this.maps.breakables, g.breakables, (b) => buildBreakable(b), () => {});
    if (g.boss !== this.bossRef) {
      if (this.bossModel) this.root.remove(this.bossModel.group);
      this.bossModel = g.boss ? buildBossModel(g.boss) : null;
      this.bossRef = g.boss;
      if (this.bossModel) this.root.add(this.bossModel.group);
    }
    if (this.bossModel) this.bossModel.update(this.bossModel, g.boss, g, g.world.time);
    this.particles.sync(g.particles.list);
    this.updateBarricade(g);
    const base = g.phase === 'moving' ? g.camPos : g.anchor;
    this.updateLighting(g.world, base.x, base.z, g.player.muzzle);

    // Danger rings in VR (desktop draws them on the HUD).
    this.dangers.sync(this.inVR && g.inCombat ? g.dangerPoints() : [], t, this.headPos);

    // Held weapon.
    const showGun = !CINEMATIC.has(g.phase) && !(this.app.screen.over);
    const w = this.weapon;
    w.group.visible = showGun;
    if (this.inVR) {
      const h = this.hands[this.gunHand];
      if (w.group.parent !== h.ctrl) { h.ctrl.add(w.group); w.group.position.set(0, -0.03, 0.06); w.group.rotation.set(0, Math.PI, 0); }
      w.update(g.player, 0, g.inCombat && !g.player.covered, 25);
    } else {
      if (w.group.parent !== this.camera) { this.camera.add(w.group); }
      const lower = g.player.coverT + (g.phase === 'moving' ? 0.3 : 0);
      w.group.position.set(0.2, -0.17 - (g.phase === 'moving' ? Math.abs(Math.sin(g.walk * 2)) * 0.015 : 0), -0.36);
      // Point the barrel at the 3D spot under the mouse cursor.
      const ndc = new THREE.Vector2(g.input.x / 640 - 1, 1 - g.input.y / 360);
      this.ray.setFromCamera(ndc, this.camera);
      const target = this.ray.ray.at(18, this.tmp);
      w.group.lookAt(target);
      w.update(g.player, lower, false);
    }
    // Comfort fade (rail moves in VR) and hurt flash.
    const fade = g.fade || 0;
    this.fadeSphere.visible = fade > 0.01;
    this.fadeSphere.material.opacity = Math.min(1, fade);
    const hurt = this.inVR ? Math.max(g.player.hurtFlash / 0.6 * 0.45, g.player.hp <= 1 ? 0.12 + Math.sin(t * 6) * 0.05 : 0) : 0;
    this.hurtSphere.visible = hurt > 0.01;
    this.hurtSphere.material.opacity = hurt;
  }
}
