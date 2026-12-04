// One chapter in play: rail camera between stations, enemy waves, timer, boss, scoring.
import { clamp, rand, angLerp, lerp } from '../engine/math.js';
import { Camera } from '../engine/renderer3d.js';
import { Particles } from '../engine/particles.js';
import { buildLevel } from './geometry.js';
import { World } from './world.js';
import { Player } from './player.js';
import { Enemy } from './enemies.js';
import { Projectile, Breakable } from './objects.js';
import { tryFire, spawnDrop } from './combat.js';
import { HUD } from './hud.js';
import { Dialogue, Radio } from './dialogue.js';
import { SCENES, RADIO } from './story.js';
import { CHAPTERS } from './levels/index.js';
import { makeBoss } from './bosses/index.js';
import { renderSession } from './sessionRender.js';

const DEG = Math.PI / 180;

export class Session {
  constructor(app, chapterIndex, opt) {
    this.app = app;
    this.index = chapterIndex;
    this.chapter = CHAPTERS[chapterIndex];
    this.r = app.r; this.input = app.input; this.audio = app.audio;
    this.world = new World(buildLevel(this.chapter), this.chapter.palette);
    this.stations = this.chapter.stations.map((s) => {
      const room = this.world.rooms[s.room];
      return { ...s, wx: s.x, wz: room.z0 + s.z, yawR: s.yaw * DEG };
    });
    this.player = new Player(opt.upgrades || {}, opt.difficulty, opt.carry);
    this.diff = this.player.diff;
    this.cam = new Camera();
    this.particles = new Particles();
    this.hud = new HUD();
    this.radioBox = new Radio();
    this.enemies = []; this.projectiles = []; this.pickups = []; this.breakables = [];
    this.pending = [];
    this.boss = null;
    this.score = 0; this.combo = 0; this.comboT = 0;
    this.bonusSalvage = 0;
    this.timer = 0; this.playTime = 0; this.damageTaken = 0; this.continues = 0;
    this.timeScale = 1; this.slowT = 0;
    this.shakeAmt = 0;
    this.saidLow = false;
    this.si = 0;
    const s0 = this.stations[0];
    this.anchor = { x: s0.wx, z: s0.wz, yaw: s0.yawR };
    this.camPos = { x: s0.wx, z: s0.wz, yaw: s0.yawR };
    this.phase = 'intro';
    this.dialogue = new Dialogue(SCENES[this.chapter.intro], () => { this.dialogue = null; this.beginStation(0); });
    this.audio.setMusic('ambient', this.chapter.music);
    this.walk = 0;
    this.aim = this.input;     // screen point shots go through (VR: centre of the aim camera)
    this.headPos = null;       // VR head position, for projectiles to fly at
    this.fade = 0;             // comfort fade for VR rail moves
  }

  get inVR() { return !!(this.app.view && this.app.view.inVR); }

  get inCombat() { return this.phase === 'combat' || this.phase === 'boss'; }
  get showTimer() { return this.phase === 'combat'; }

  areaLabel() {
    if (this.boss) return this.boss.title;
    return `${this.chapter.name} · Area ${Math.min(this.si + 1, this.stations.length - 1)}`;
  }

  // ---- Station flow ---------------------------------------------------------
  beginStation(i) {
    this.si = i;
    const st = this.stations[i];
    this.anchor = { x: st.wx, z: st.wz, yaw: st.yawR };
    this.camPos = { ...this.anchor };
    if (st.boss) {
      this.boss = makeBoss(this.chapter.boss, this);
      this.boss.update(0, this);
      this.phase = 'bossIntro';
      this.audio.setMusic('ambient');
      this.dialogue = new Dialogue(SCENES[this.chapter.bossScene], () => {
        this.dialogue = null;
        this.phase = 'boss';
        this.audio.setMusic('boss');
        this.hud.banner(this.boss.name, [230, 70, 60], 2.2, this.boss.title);
        this.audio.play('roar');
      });
      return;
    }
    this.phase = 'combat';
    this.timer = st.time * this.diff.time;
    this.waveIdx = -1;
    this.waveT = 0;
    this.nextWave();
    for (const c of st.crates || []) { const [x, z] = this.stationLocal(...c.at); this.breakables.push(new Breakable('crate', x, z, c.drop)); }
    for (const d of st.drums || []) { const [x, z] = this.stationLocal(...d.at); this.breakables.push(new Breakable('drum', x, z)); }
    if (st.radio) this.radio(st.radio);
    this.hud.banner('ENGAGE', [240, 200, 120], 1.1);
    this.audio.play('engage');
    this.audio.setMusic('combat');
  }

  nextWave() {
    const st = this.stations[this.si];
    this.waveIdx++;
    this.waveT = 0;
    const w = st.waves[this.waveIdx];
    if (!w) return;
    for (const s of w.spawns) this.pending.push({ s, t: s.delay ?? 0 });
    if (w.radio) this.radio(w.radio);
  }

  spawnFrom(s) {
    const [x, z] = this.stationLocal(...s.at);
    const to = s.to ? this.stationLocal(...s.to) : [x, z];
    const mode = s.mode ?? (s.t === 'survivor' ? 'walk' : s.t === 'wraith' || s.t === 'cultist' ? 'fade' : 'rise');
    const ceil = this.world.rooms[this.world.roomAt(x, z)].h;
    const e = new Enemy(s.t, x, z, { tx: to[0], tz: to[1], mode, gold: s.gold, dropFrom: ceil - 0.3 });
    this.clampToRooms(e);
    this.addEnemy(e);
    if (mode === 'rise') this.particles.spawn('dust', x, 0.1, z, 6, { speed: 1 });
    if (mode === 'fade') this.particles.spawn('smoke', x, 1, z, 6, { speed: 0.6 });
  }

  hostilesAlive() { return this.enemies.filter((e) => e.alive && !e.def.civilian).length; }

  updateWaves(dt) {
    const st = this.stations[this.si];
    for (let i = this.pending.length - 1; i >= 0; i--) {
      this.pending[i].t -= dt;
      if (this.pending[i].t <= 0) { this.spawnFrom(this.pending[i].s); this.pending.splice(i, 1); }
    }
    this.waveT += dt;
    const w = st.waves[this.waveIdx];
    if (w && !this.pending.length) {
      const last = this.waveIdx >= st.waves.length - 1;
      if (!last && (this.hostilesAlive() <= (w.until ?? 0) || this.waveT > (w.after ?? 16))) this.nextWave();
      else if (last && this.hostilesAlive() === 0) this.clearStation();
    }
  }

  clearStation() {
    this.phase = 'cleared';
    this.clearT = 1.8;
    const bonus = Math.floor(this.timer) * 100;
    this.score += bonus * this.diff.score;
    this.hud.banner('AREA CLEAR', [140, 230, 160], 1.6, `Time bonus +${bonus}`);
    this.audio.play('clear');
    this.audio.setMusic('ambient');
    if (this.player.hp < this.player.maxHp && this.si % 2 === 1) { this.player.heal(1); this.hud.toast('VITALITY +1', [255, 120, 120]); }
  }

  startMove() {
    const from = this.stations[this.si], to = this.stations[this.si + 1];
    const pts = [[from.wx, from.wz]];
    for (let k = from.room; k < to.room; k++) {
      const d = this.world.rooms[k].exit;
      pts.push([d.x, d.z - 1.4], [d.x, d.z + 1.4]);
    }
    pts.push([to.wx, to.wz]);
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    this.rail = { pts, len, s: 0, target: this.si + 1 };
    this.phase = 'moving';
    for (const b of this.breakables) b.dead = true;
    if (to.room !== from.room) this.audio.play('door');
  }

  railPoint(s) {
    const { pts } = this.rail;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (s <= seg || i === pts.length - 1) {
        const k = seg > 0 ? clamp(s / seg, 0, 1) : 1;
        return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), dir: Math.atan2(b[0] - a[0], b[1] - a[1]) };
      }
      s -= seg;
    }
    return { x: pts[0][0], z: pts[0][1], dir: 0 };
  }

  updateMove(dt) {
    const R = this.rail;
    if (this.inVR) {
      // Comfort: fade out, jump to the next station, fade back in (no artificial walking).
      R.vt = (R.vt || 0) + dt;
      this.fade = Math.min(1, R.vt / 0.35);
      if (R.vt >= 0.45) {
        const end = this.stations[R.target];
        this.camPos = { x: end.wx, z: end.wz, yaw: end.yawR };
        this.beginStation(R.target);
      }
      return;
    }
    const v = Math.min(3.8, 1.2 + R.s * 2.5, 0.6 + (R.len - R.s) * 1.6);
    R.s = Math.min(R.len, R.s + v * dt);
    const p = this.railPoint(R.s);
    this.camPos.x = p.x; this.camPos.z = p.z;
    const target = R.len - R.s < 2.2 ? this.stations[R.target].yawR : p.dir;
    this.camPos.yaw = angLerp(this.camPos.yaw, target, Math.min(1, dt * 3.5));
    this.walk += dt * v * 2.2;
    if (R.s >= R.len && Math.abs(this.camPos.yaw - this.stations[R.target].yawR) < 0.05) this.beginStation(R.target);
  }

  // ---- Helpers used by entities ------------------------------------------------
  stationLocal(dx, dz) {
    const a = this.anchor, c = Math.cos(a.yaw), s = Math.sin(a.yaw);
    return [a.x + c * dx + s * dz, a.z - s * dx + c * dz];
  }

  clampToRooms(e) {
    const R = this.world.rooms;
    e.z = clamp(e.z, R[0].z0 + 0.6, R[R.length - 1].z1 - 0.6);
    const room = R[this.world.roomAt(e.x, e.z)];
    e.x = clamp(e.x, room.x0 + 0.6, room.x1 - 0.6);
  }

  addEnemy(e) { this.enemies.push(e); }
  spawnProjectile(o) { this.projectiles.push(new Projectile(this, o)); }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a * (this.app.settings.shake ? 1 : 0.2)); }
  splashScreen(kind) { this.hud.splash(kind); }
  radio(key) { if (RADIO[key]) this.radioBox.say(RADIO[key]); }

  addScore(n, x, y, z, label) {
    const pts = Math.round(n * this.diff.score);
    this.score += pts;
    this.hud.pop(label ? `${label} +${pts}` : `+${pts}`, x, y, z);
  }

  screenToWorld(sx, sy, depth) {
    const d = this.r.screenRay(sx, sy), c = this.r.cam;
    const fwd = [Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch)];
    const t = depth / Math.max(0.05, d[0] * fwd[0] + d[1] * fwd[1] + d[2] * fwd[2]);
    return [c.x + d[0] * t, c.y + d[1] * t, c.z + d[2] * t];
  }

  dangerPoints() {
    const out = [];
    for (const e of this.enemies) if (e.danger && e.alive) out.push([e.x, e.y + e.def.headY - e.popOffset(), e.z]);
    for (const p of this.projectiles) if (p.willHit && !p.dead) out.push([p.x, p.y, p.z]);
    if (this.boss) for (const d of this.boss.dangers) out.push(d);
    return out;
  }

  hurtPlayer(src, force = false) {
    if (!this.inCombat) return false;
    if (!this.player.hurt(1, force)) return false;
    this.damageTaken++;
    this.combo = 0;
    this.audio.play('hurt');
    this.shake(12);
    if (this.player.hp === 1 && !this.saidLow) { this.saidLow = true; this.radio('low_health'); }
    if (this.player.hp <= 0) this.die();
    return true;
  }

  onEnemyKilled(e, part, weapon) {
    const d = e.def;
    if (d.civilian) return;
    this.player.stats.kills++;
    this.comboT = 2.5;
    this.combo++;
    const mul = 1 + Math.min(this.combo - 1, 9) * 0.1;
    const base = d.score * (part === 'head' ? 1.5 : 1) * mul;
    this.addScore(Math.round(base / 10) * 10, e.x, e.y + d.headY + 0.3, e.z, part === 'head' ? 'HEADSHOT' : '');
    if (this.phase === 'combat') this.timer = Math.min(this.timer + 1.2, 60);
    if (e.gold) spawnDrop(this, e.x, e.z);
    this.audio.play('splat', { vol: 0.5 });
  }

  onCivilianShot(e) {
    this.score = Math.max(0, this.score - 1000);
    this.hud.banner('CIVILIAN HIT', [255, 80, 80], 1.2, '-1000 and -1 vitality');
    this.radio('civilian_hit');
    this.hurtPlayer('civilian', true);
  }

  onSurvivorEscaped() {
    this.addScore(1500, this.anchor.x, 2, this.anchor.z + 4, 'SURVIVOR RESCUED');
    this.radio('survivor_saved');
  }

  onBossDefeated(boss) {
    this.phase = 'bossDown';
    this.slowT = 3.4;
    this.timeScale = 0.3;
    this.score += 10000 * this.diff.score;
    this.hud.banner('DEFEATED', [255, 210, 120], 3, `${boss.name}  +${Math.round(10000 * this.diff.score)}`);
    for (const e of this.enemies) if (e.alive && !e.def.civilian) e.damage(this, 999, 'body', 'boss');
    this.projectiles.length = 0;
    this.audio.play('roar'); this.audio.play('explode');
    this.audio.setMusic('ambient');
  }

  die() {
    this.phase = 'dead';
    this.deadT = 0;
    this.audio.setMusic('none');
    this.app.onPlayerDied(this);
  }

  continueRun() {
    this.continues++;
    this.score = Math.floor(this.score / 2);
    this.player.hp = this.player.maxHp;
    this.player.invuln = 2;
    this.enemies = []; this.projectiles = []; this.pending = []; this.breakables = []; this.pickups = [];
    this.saidLow = false;
    this.hud.clearFx();
    if (this.boss) {
      this.boss = makeBoss(this.chapter.boss, this);
      this.phase = 'boss';
      this.audio.setMusic('boss');
    } else this.beginStation(this.si);
  }

  finishChapter() {
    this.phase = 'done';
    const s = this.player.stats;
    const acc = s.shots ? s.hits / s.shots : 0;
    this.app.onChapterComplete(this, {
      score: Math.round(this.score), kills: s.kills, heads: s.heads, accuracy: acc,
      time: this.playTime, damage: this.damageTaken, continues: this.continues,
      salvage: this.bonusSalvage,
    });
  }

  // ---- Frame update ------------------------------------------------------------------
  update(dt) {
    const inp = this.input, p = this.player;
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.timeScale = 1; }
    const sdt = dt * this.timeScale;
    if (this.phase !== 'intro' && this.phase !== 'dead') this.playTime += dt;

    // Weapon switching.
    if (this.inCombat || this.phase === 'cleared') {
      ['Digit1', 'Digit2', 'Digit3', 'Digit4'].forEach((k, i) => { if (inp.hit(k) && p.switchTo(['pistol', 'shotgun', 'smg', 'launcher'][i])) this.audio.play('reload'); });
      if (inp.hit('KeyQ') || inp.wheel < 0) { if (p.cycle(-1)) this.audio.play('reload'); }
      if (inp.hit('KeyE') || inp.wheel > 0) { if (p.cycle(1)) this.audio.play('reload'); }
    }
    const wasCovered = p.covered;
    if (p.update(sdt, inp.cover, this.inCombat)) this.audio.play('reload');
    if (p.covered !== wasCovered) this.audio.play('cover');

    switch (this.phase) {
      case 'intro':
      case 'bossIntro':
        if (this.dialogue) this.dialogue.update(dt, inp, this.audio);
        break;
      case 'combat':
        this.updateWaves(sdt);
        this.timer -= sdt;
        if (this.timer <= 0) {
          this.timer = 15 * this.diff.time;
          this.hud.banner('TIME OUT', [255, 80, 60], 1.2, '-1 vitality');
          this.hurtPlayer('time', true);
        }
        break;
      case 'cleared':
        this.clearT -= dt;
        if (this.clearT <= 0) this.startMove();
        break;
      case 'moving': this.updateMove(dt); break;
      case 'bossDown':
        if (this.boss.done && !this.dialogue) {
          this.phase = 'outro';
          this.timeScale = 1;
          this.dialogue = new Dialogue(SCENES[this.chapter.outro], () => { this.dialogue = null; this.finishChapter(); });
        }
        break;
      case 'outro': if (this.dialogue) this.dialogue.update(dt, inp, this.audio); break;
      default: break;
    }
    this.comboT -= sdt;
    if (this.comboT <= 0) this.combo = 0;

    this.updateCamera(dt);
    this.r = this.app.r;
    this.r.setCamera(this.cam);
    if (this.app.view) this.app.view.prepareAim(this);
    if (this.phase !== 'moving') this.fade = Math.max(0, this.fade - dt * 2.5);
    if (this.inCombat || this.phase === 'cleared') tryFire(this);

    if (this.boss && this.phase !== 'bossIntro') this.boss.update(sdt, this);
    for (const e of this.enemies) e.update(sdt, this);
    for (const pr of this.projectiles) pr.update(sdt, this);
    for (const pk of this.pickups) pk.update(sdt);
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.projectiles = this.projectiles.filter((x) => !x.dead);
    this.pickups = this.pickups.filter((x) => !x.dead);
    this.breakables = this.breakables.filter((x) => !x.dead);
    this.world.update(sdt, this.audio);
    this.particles.update(sdt);
    this.hud.update(dt);
    this.radioBox.update(dt);
  }

  updateCamera(dt) {
    const p = this.player, c = this.cam, t = this.world.time;
    const base = this.phase === 'moving' ? this.camPos : this.anchor;
    const ct = p.coverT;
    const rx = Math.cos(base.yaw), rz = -Math.sin(base.yaw);
    let yaw = base.yaw;
    if (this.phase === 'intro') yaw += Math.sin(t * 0.25) * 0.25;
    c.x = base.x + rx * 0.3 * ct;
    c.z = base.z + rz * 0.3 * ct;
    c.y = 1.62 - 0.95 * ct + (this.phase === 'moving' ? Math.abs(Math.sin(this.walk)) * 0.05 : Math.sin(t * 1.6) * 0.01);
    c.yaw = yaw + Math.sin(t * 0.7) * 0.004 + ct * 0.06;
    c.pitch = -0.02 + p.kick + ct * 0.05;
    c.roll = ct * -0.03;
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 30);
    if (this.shakeAmt > 0) {
      const k = this.shakeAmt * 0.003;
      c.yaw += rand(-k, k); c.pitch += rand(-k, k); c.roll += rand(-k, k) * 0.5;
    }
  }

  render(ctx) { renderSession(this, ctx); }
}
