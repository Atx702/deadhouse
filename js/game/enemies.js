// Enemy roster and behavior. Every attack is telegraphed: a hit during the wind-up cancels it.
import { rand, chance, clamp } from '../engine/math.js';
import { drawEnemy } from './enemyDraw.js';

export const TYPES = {
  rotter:   { hp: 3, speed: 0.95, range: 1.7, windup: 0.95, cd: [1.3, 2.1], melee: true, headY: 1.62, headR: 0.14, bw: 0.25, top: 1.5, bot: 0.05, score: 100 },
  crawler:  { hp: 2, speed: 2.7, range: 3.2, windup: 0.6, cd: [1.1, 1.7], melee: true, lunge: true, headY: 0.48, headR: 0.15, bw: 0.42, top: 0.55, bot: 0.02, score: 150 },
  spitter:  { hp: 4, speed: 0.8, ranged: true, windup: 1.0, cd: [2.2, 3.5], hit: 0.45, proj: 'acid', headY: 1.74, headR: 0.17, bw: 0.33, top: 1.55, bot: 0.05, score: 200 },
  brute:    { hp: 16, speed: 0.7, range: 2.1, windup: 1.15, cd: [1.7, 2.3], melee: true, armor: 0.35, headY: 2.22, headR: 0.17, bw: 0.56, top: 2.0, bot: 0.05, score: 500, headOnlyStagger: true },
  cultist:  { hp: 3, speed: 1.5, ranged: true, windup: 0.85, cd: [1.8, 2.9], hit: 0.42, proj: 'bolt', headY: 1.66, headR: 0.13, bw: 0.24, top: 1.5, bot: 0.05, score: 250, popper: true },
  wraith:   { hp: 3, speed: 1.3, ranged: true, scream: true, windup: 1.25, cd: [2.6, 3.6], hit: 1, headY: 0.42, headR: 0.2, bw: 0.32, top: 0.25, bot: -0.75, float: 1.4, score: 300 },
  survivor: { hp: 1, speed: 3.1, civilian: true, headY: 1.62, headR: 0.13, bw: 0.24, top: 1.5, bot: 0.05, score: 0 },
};

let nextId = 1;

export class Enemy {
  constructor(type, x, z, opt = {}) {
    this.id = nextId++;
    this.type = type;
    this.def = TYPES[type];
    this.hp = this.maxHp = this.def.hp * (opt.hpMul ?? 1);
    this.x = x; this.z = z;
    this.y = this.def.float ?? 0;
    this.tx = opt.tx ?? x; this.tz = opt.tz ?? z;
    this.mode = opt.mode ?? 'rise';
    this.gold = !!opt.gold;
    this.drop = opt.drop;
    this.state = 'spawn';
    this.t = 0;
    this.spawnDur = { rise: 0.9, drop: 0.6, walk: 0, burst: 0.4, fade: 0.8 }[this.mode] ?? 0.6;
    this.anim = Math.random() * 10;
    this.cd = rand(0.6, 1.6);
    this.windupT = 0;
    this.danger = false;
    this.flash = 0;
    this.lean = 0;
    this.headless = false;
    this.exposed = true;
    this.popT = rand(0.5, 1.5);
    this.visible = true;
    this.phaseT = rand(2, 3);
    this.lungeT = 0;
    this.groanIn = rand(1, 5);
    this.wob = rand(0, 6);
    this.dead = false;
    this.deathT = 0;
    this.spawnY = this.mode === 'drop' ? opt.dropFrom ?? 3.5 : 0;
  }

  get alive() { return this.state !== 'dying' && !this.dead; }

  distTo(g) { return Math.hypot(this.x - g.anchor.x, this.z - g.anchor.z); }

  update(dt, g) {
    const d = this.def;
    this.t += dt;
    this.anim += dt;
    this.flash = Math.max(0, this.flash - dt);
    if (this.state === 'dying') {
      this.deathT += dt;
      if (d.float) this.y = Math.max(0, this.y - dt * 1.5);
      if (this.deathT > 1.6) this.dead = true;
      return;
    }
    // Ambient voice.
    this.groanIn -= dt;
    if (this.groanIn <= 0 && !d.civilian) {
      this.groanIn = rand(3, 7);
      if (this.distTo(g) < 14) g.audio.play(this.type === 'wraith' ? 'screech' : 'groan', { vol: 0.35, len: this.type === 'brute' ? 1.6 : 1 });
    }
    switch (this.state) {
      case 'spawn': return this.updateSpawn(dt, g);
      case 'advance': return this.updateAdvance(dt, g);
      case 'ready': return this.updateReady(dt, g);
      case 'windup': return this.updateWindup(dt, g);
      case 'lunge': return this.updateLunge(dt, g);
      case 'recover': return this.updateRecover(dt, g);
      case 'stagger':
        this.stagT -= dt;
        if (this.stagT <= 0) this.state = d.melee && !d.ranged ? 'advance' : 'ready';
        return;
      default: return;
    }
  }

  updateSpawn(dt, g) {
    if (this.mode === 'drop') this.y = this.spawnY * (1 - clamp(this.t / this.spawnDur, 0, 1));
    if (this.mode === 'rise' && Math.random() < 0.3) g.particles.spawn('dust', this.x + rand(-0.3, 0.3), 0.1, this.z, 1, { speed: 0.6 });
    if (this.t >= this.spawnDur) {
      this.state = 'advance';
      this.y = this.def.float ?? 0;
      if (this.mode === 'drop') { g.particles.spawn('dust', this.x, 0.1, this.z, 8, { speed: 1.5 }); g.shake(2); }
    }
  }

  moveToward(tx, tz, speed, dt, g) {
    const dx = tx - this.x, dz = tz - this.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.05) return dist;
    const step = Math.min(dist, speed * dt);
    // Shamble sideways a little so crowds don't walk single-file.
    const sway = this.def.civilian ? 0 : Math.sin(this.anim * 1.7 + this.wob) * 0.35;
    this.x += (dx / dist) * step + (-dz / dist) * sway * dt;
    this.z += (dz / dist) * step + (dx / dist) * sway * dt;
    // Separation.
    for (const o of g.enemies) {
      if (o === this || !o.alive) continue;
      const ox = this.x - o.x, oz = this.z - o.z, od = Math.hypot(ox, oz);
      if (od > 0 && od < 0.65) { this.x += (ox / od) * (0.65 - od) * 0.5; this.z += (oz / od) * (0.65 - od) * 0.5; }
    }
    g.clampToRooms(this);
    return dist;
  }

  updateAdvance(dt, g) {
    const d = this.def;
    if (d.civilian) {
      const dist = this.moveToward(this.tx, this.tz, d.speed, dt, g);
      if (dist < 0.3) { this.dead = true; g.onSurvivorEscaped(this); }
      return;
    }
    if (d.melee) {
      const a = g.anchor;
      const gx = a.x + Math.sin(a.yaw) * 0.2, gz = a.z + Math.cos(a.yaw) * 0.2;
      const dist = this.distTo(g);
      const sp = d.speed * (this.type === 'brute' && dist < 6 ? 1.8 : 1);
      if (dist > d.range) this.moveToward(gx, gz, sp, dt, g);
      else { this.state = 'ready'; this.cd = rand(0.2, 0.6); }
    } else {
      const dist = this.moveToward(this.tx, this.tz, d.speed, dt, g);
      if (dist < 0.15) this.state = 'ready';
    }
  }

  updateReady(dt, g) {
    const d = this.def;
    if (d.melee && this.distTo(g) > d.range + 0.4) { this.state = 'advance'; return; }
    if (d.popper) {
      this.popT -= dt;
      if (this.popT <= 0) { this.exposed = !this.exposed; this.popT = this.exposed ? rand(1.6, 2.6) : rand(0.7, 1.4); if (this.exposed) this.cd = Math.min(this.cd, rand(0.2, 0.5)); }
      if (!this.exposed) return;
    }
    if (d.float) {
      this.phaseT -= dt;
      if (this.phaseT <= 0) { this.visible = !this.visible; this.phaseT = this.visible ? rand(2.2, 3.2) : rand(0.8, 1.3); }
      this.x += Math.sin(this.anim * 0.9 + this.wob) * dt * 0.8;
      this.y = d.float + Math.sin(this.anim * 2.1) * 0.18;
      if (!this.visible) return;
    }
    this.cd -= dt;
    if (this.cd <= 0) this.beginWindup(g);
  }

  beginWindup(g) {
    const d = this.def;
    this.state = 'windup';
    this.windupT = this.windupMax = d.windup * g.diff.windup;
    this.willHit = d.melee || chance((d.hit ?? 1) + g.diff.hitChance);
    this.danger = this.willHit;
    if (this.danger) g.audio.play('warn', { vol: 0.6 });
    if (this.type === 'spitter') g.audio.play('groan', { vol: 0.5, len: 0.6 });
  }

  updateWindup(dt, g) {
    const d = this.def;
    this.windupT -= dt;
    if (this.windupT > 0) return;
    this.danger = false;
    this.cd = rand(d.cd[0], d.cd[1]);
    if (d.lunge) { this.state = 'lunge'; this.lungeT = 0; this.lx = this.x; this.lz = this.z; g.audio.play('screech', { vol: 0.5 }); return; }
    if (d.melee) {
      this.state = 'ready';
      if (g.hurtPlayer(this.type)) g.particles.spawn('blood', g.cam.x, g.cam.y - 0.2, g.cam.z + 0.5, 4);
      g.audio.play('whoosh');
      return;
    }
    this.state = 'ready';
    if (d.scream) {
      g.audio.play('screech', { vol: 1 });
      g.shake(4);
      g.hurtPlayer('wraith');
      return;
    }
    const hy = this.y + d.headY - 0.1;
    g.spawnProjectile({ kind: d.proj, x: this.x, y: hy, z: this.z, willHit: this.willHit, dur: d.proj === 'bolt' ? 0.55 : 1.05, src: this.type });
    g.audio.play(d.proj === 'bolt' ? 'whoosh' : 'spit');
  }

  updateLunge(dt, g) {
    this.lungeT += dt;
    const k = clamp(this.lungeT / 0.32, 0, 1);
    const a = g.anchor;
    const ex = a.x + Math.sin(a.yaw) * 0.7, ez = a.z + Math.cos(a.yaw) * 0.7;
    this.x = this.lx + (ex - this.lx) * k;
    this.z = this.lz + (ez - this.lz) * k;
    this.y = Math.sin(k * Math.PI) * 0.9;
    if (k >= 1) {
      g.hurtPlayer('crawler');
      this.state = 'recover';
      this.recT = 0;
    }
  }

  updateRecover(dt, g) {
    this.recT += dt;
    const k = clamp(this.recT / 0.5, 0, 1);
    const a = g.anchor;
    const ex = a.x + Math.sin(a.yaw) * 0.7, ez = a.z + Math.cos(a.yaw) * 0.7;
    this.x = ex + (this.lx - ex) * k;
    this.z = ez + (this.lz - ez) * k;
    this.y = Math.sin(k * Math.PI) * 0.4;
    if (k >= 1) { this.y = 0; this.state = 'ready'; }
  }

  // Screen-space hit test. Returns {part, depth} or null.
  hitTest(r, sx, sy) {
    if (!this.alive || this.state === 'spawn' && this.t < this.spawnDur * 0.5) return null;
    const d = this.def;
    if (d.popper && this.popOffset() > 0) return null; // ducked behind the barricade
    const p = r.point(this.x, this.y + this.riseOffset(), this.z);
    if (!p) return null;
    const s = p.s;
    const lean = this.lean * s;
    const crouch = this.popOffset();
    if (!this.headless) {
      const hx = p.x + lean, hy = p.y - (d.headY - crouch) * s, hr = Math.max(5, d.headR * s * 1.15);
      if ((sx - hx) ** 2 + (sy - hy) ** 2 <= hr * hr) return { part: 'head', depth: p.z };
    }
    const top = p.y - (d.top - crouch) * s, bot = p.y - d.bot * s;
    if (sy >= top && sy <= bot && Math.abs(sx - p.x - lean * 0.5) <= Math.max(5, d.bw * s)) return { part: 'body', depth: p.z };
    return null;
  }

  riseOffset() {
    if (this.state === 'spawn' && this.mode === 'rise') return -1.8 * (1 - clamp(this.t / this.spawnDur, 0, 1));
    return 0;
  }

  popOffset() { return this.def.popper && !this.exposed && this.state !== 'windup' ? 0.85 : 0; }

  damage(g, amount, part, weapon) {
    const d = this.def;
    if (!this.alive) return false;
    if (d.float && !this.visible) { g.particles.spawn('ghost', this.x, this.y, this.z, 4); return false; }
    let dmg = amount;
    if (part === 'head') dmg *= g.player.headMul();
    else if (d.armor) { dmg *= d.armor; g.audio.play('armor', { vol: 0.6 }); }
    this.hp -= dmg;
    this.flash = 0.09;
    const hy = this.y + (part === 'head' ? d.headY : (d.top + d.bot) / 2);
    const blood = this.type === 'wraith' ? 'ghost' : this.type === 'spitter' ? 'acid' : 'blood';
    g.particles.spawn(blood, this.x, hy, this.z, part === 'head' ? 10 : 6, { speed: 1.8 });
    this.lean = (Math.random() - 0.5) * 0.15;
    if (this.hp <= 0) {
      if (part === 'head' && (dmg >= 2.4 || weapon === 'shotgun') && !d.float) {
        this.headless = true;
        g.particles.spawn('gib', this.x, this.y + d.headY, this.z, 8, { speed: 2.2 });
        g.particles.spawn(blood, this.x, this.y + d.headY, this.z, 18, { speed: 2.6 });
      }
      this.state = 'dying';
      this.danger = false;
      this.deathT = 0;
      g.onEnemyKilled(this, part, weapon);
      return true;
    }
    const interrupt = !d.headOnlyStagger || part === 'head' || dmg >= 3;
    if (interrupt && ['windup', 'ready', 'advance'].includes(this.state) && !d.civilian) {
      this.state = 'stagger';
      this.stagT = d.lunge ? 0.25 : 0.38;
      this.danger = false;
      if (d.popper) { this.exposed = false; this.popT = rand(0.5, 1); }
    }
    return false;
  }

  draw(ctx, r, world, time) { drawEnemy(ctx, r, world, this, time); }
}
