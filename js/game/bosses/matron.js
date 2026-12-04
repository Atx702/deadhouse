// Chapter 2 boss: the Matron. Ceiling crawler with three brood sacs; drops to the floor when they burst.
import { rand, chance, pick, clamp } from '../../engine/math.js';
import { Boss, glow, poly, stroke, disc } from './base.js';
import { Enemy } from '../enemies.js';

const SACS = [[-0.42, 0.55], [0, 0.35], [0.42, 0.55]]; // local offsets relative to abdomen

export class Matron extends Boss {
  constructor(g, ceiling) {
    super(g, 'THE MATRON', 'Keeper of the Nursery', 110);
    this.ceil = ceiling;
    [this.x, this.z] = this.local(g, 0, 9);
    this.y = ceiling - 1.0;
    this.sacs = SACS.map(() => ({ hp: 12, alive: true, pulse: 0 }));
    this.goal = [this.x, this.z];
    this.floorPhase = false;
    this.height = 2;
    this.size = 1.2;
  }

  get hanging() { return !this.floorPhase; }

  think(dt, g) {
    const a = this.action;
    for (const s of this.sacs) s.pulse = Math.max(0, s.pulse - dt);
    if (this.dropping) {
      this.dropT += dt;
      this.y = Math.max(0, this.ceil - 1.0 - this.dropT * this.dropT * 9);
      if (this.y <= 0) {
        this.dropping = false;
        g.shake(10); g.audio.play('explode', { vol: 0.5 }); g.audio.play('roar');
        g.particles.spawn('dust', this.x, 0.2, this.z, 20, { speed: 2.5 });
        this.idleT = 1.2;
      }
      return;
    }
    if (!a) {
      const sp = this.floorPhase ? 1.6 : 2.4;
      if (this.moveToward(this.goal[0], this.goal[1], sp, dt)) {
        this.goal = this.floorPhase ? this.local(g, rand(-3, 3), rand(6.5, 9)) : this.local(g, rand(-3.5, 3.5), rand(7.5, 10.5));
      }
      this.idleT -= dt;
      if (this.idleT <= 0) this.choose(g);
      return;
    }
    a.t = (a.t ?? 0) + dt;
    this[a.name](dt, g, a);
  }

  choose(g) {
    const w = g.diff.windup;
    this.stagDmg = 0;
    if (!this.floorPhase) {
      const live = this.sacs.filter((s) => s.alive).length;
      const n = pick(live > 0 ? ['rain', 'rain', 'brood'] : ['rain']);
      if (n === 'rain') this.action = { name: 'rain', wind: 0.9 * w, windMax: 0.9 * w, shots: rand(3, 5) | 0, gap: 0 };
      else this.action = { name: 'brood', wind: 1.4, windMax: 1.4 };
    } else {
      const n = pick(['lunge', 'lunge', 'shriek', 'spines']);
      if (n === 'lunge') this.action = { name: 'lunge', stage: 'approach', wind: 1.0 * w, windMax: 1.0 * w };
      if (n === 'shriek') this.action = { name: 'shriek', wind: 1.3 * w, windMax: 1.3 * w };
      if (n === 'spines') this.action = { name: 'spines', wind: 0.8 * w, windMax: 0.8 * w, shots: 4, gap: 0 };
    }
  }

  finish(a = 1, b = 1.8) { this.action = null; this.idleT = rand(a, b) * (this.floorPhase ? 0.75 : 1); }

  rain(dt, g, a) {
    if (a.wind > 0) { a.wind -= dt; return; }
    a.gap -= dt;
    if (a.gap <= 0 && a.shots > 0) {
      a.shots--; a.gap = 0.3;
      const p = this.wp(g, rand(-0.3, 0.3), -0.3);
      g.spawnProjectile({ kind: 'acid', x: p[0], y: p[1], z: p[2], willHit: chance(0.33 + g.diff.hitChance), dur: 1.0, src: 'acid' });
      g.audio.play('spit');
    }
    if (a.shots <= 0 && a.gap <= 0) this.finish();
  }

  brood(dt, g, a) {
    for (const s of this.sacs) if (s.alive) s.pulse = 0.3;
    a.wind -= dt;
    if (a.wind > 0) return;
    const live = this.sacs.filter((s) => s.alive).length;
    for (let i = 0; i < Math.min(2, live); i++) {
      const [x, z] = [this.x + rand(-1, 1), this.z - rand(0.5, 1.5)];
      g.addEnemy(new Enemy('crawler', x, z, { mode: 'drop', dropFrom: this.ceil - 0.4 }));
    }
    g.audio.play('screech');
    this.finish(1.5, 2.2);
  }

  lunge(dt, g, a) {
    if (a.stage === 'approach') {
      const t = this.local(g, 0, 3.0);
      if (this.moveToward(t[0], t[1], 3.8, dt)) { a.stage = 'wind'; g.audio.play('warn'); }
      return;
    }
    if (a.stage === 'wind') {
      a.wind -= dt;
      this.dangers.push(this.wp(g, 0, 1.4));
      if (a.wind <= 0) { a.stage = 'back'; g.hurtPlayer('matron'); g.audio.play('whoosh'); g.shake(6); }
      return;
    }
    const home = this.local(g, rand(-2, 2), 8);
    if (this.moveToward(home[0], home[1], 3, dt)) this.finish();
  }

  shriek(dt, g, a) {
    a.wind -= dt;
    this.dangers.push(this.wp(g, 0, 1.5));
    if (a.wind <= 0) { g.audio.play('screech'); g.audio.play('roar', { vol: 0.5 }); g.shake(5); g.hurtPlayer('shriek'); this.finish(); }
  }

  spines(dt, g, a) {
    if (a.wind > 0) { a.wind -= dt; return; }
    a.gap -= dt;
    if (a.gap <= 0 && a.shots > 0) {
      a.shots--; a.gap = 0.22;
      const p = this.wp(g, rand(-0.5, 0.5), 1.4);
      g.spawnProjectile({ kind: 'spine', x: p[0], y: p[1], z: p[2], willHit: chance(0.3 + g.diff.hitChance), dur: 0.8, src: 'spine' });
    }
    if (a.shots <= 0 && a.gap <= 0) this.finish();
  }

  // Abdomen center in billboard space depends on hanging (upside-down) or floor stance.
  abdomen() { return this.floorPhase ? [0, 0.95] : [0, -0.15]; }

  hitTest(r, sx, sy) {
    const L = this.toLocal(r, sx, sy);
    if (!L || this.dropping) return null;
    const { lx, ly, depth } = L;
    const [ax, ay] = this.abdomen();
    if (!this.floorPhase) {
      for (let i = 0; i < 3; i++) {
        const s = this.sacs[i];
        if (!s.alive) continue;
        const sx2 = ax + SACS[i][0], sy2 = ay - SACS[i][1];
        if (Math.hypot(lx - sx2, ly - sy2) < 0.22) return { part: 'sac' + i, depth: depth - 0.2 };
      }
      if (Math.hypot(lx, ly + 1.0) < 0.25) return { part: 'head', depth };
      if (Math.abs(lx) < 0.5 && ly < 0.6 && ly > -0.6) return { part: 'body', depth };
    } else {
      if (Math.hypot(lx, ly - 1.55) < 0.26) return { part: 'head', depth };
      if (Math.abs(lx) < 0.6 && ly > 0.2 && ly < 1.4) return { part: 'body', depth };
    }
    return null;
  }

  damage(g, amount, part) {
    if (this.defeated) return 'armor';
    if (part.startsWith('sac')) {
      const s = this.sacs[+part[3]];
      s.hp -= amount; s.pulse = 0.15;
      this.applyDamage(g, amount * 0.9);
      const [ax, ay] = this.abdomen();
      const wp = this.wp(g, ax + SACS[+part[3]][0], ay - SACS[+part[3]][1]);
      g.particles.spawn('acid', wp[0], wp[1], wp[2], 5);
      if (s.hp <= 0 && s.alive) {
        s.alive = false;
        g.particles.spawn('acid', wp[0], wp[1], wp[2], 30, { speed: 3 });
        g.audio.play('splat'); g.audio.play('screech');
        g.addScore(1500, wp[0], wp[1], wp[2], 'SAC BURST');
        if (this.sacs.every((x) => !x.alive)) this.fall(g);
        else this.beginStagger(g, 0.8, 'SAC BURST');
      }
      return 'weak';
    }
    if (part === 'head') {
      const k = this.floorPhase ? 2.2 : 0.6;
      this.applyDamage(g, amount * k);
      if (this.floorPhase && this.action && this.action.wind > 0) {
        this.stagDmg += amount * k;
        if (this.stagDmg >= 5) this.beginStagger(g, 1.1);
      }
      g.particles.spawn('blood', ...this.wp(g, 0, this.floorPhase ? 1.55 : -1.0), 5);
      return this.floorPhase ? 'weak' : 'hit';
    }
    this.applyDamage(g, amount * (this.floorPhase ? 0.5 : 0.2));
    return 'armor';
  }

  fall(g) {
    this.floorPhase = true;
    this.dropping = true;
    this.dropT = 0;
    this.action = null;
    g.hud.banner('SHE\'S COMING DOWN', [255, 120, 80], 1.2);
    g.radio('matron_fall');
  }

  draw(ctx, r, world, time) {
    const p = r.point(this.x, this.y, this.z);
    if (!p) return;
    const C = this.colors(world, r, p.z, this.y);
    const w = this.windupFrac();
    ctx.save();
    ctx.translate(p.x, p.y); ctx.scale(p.s, p.s);
    if (this.defeated) { const k = Math.min(1, this.deathT / 1.4); ctx.rotate(k * 1.2); ctx.globalAlpha = 1 - Math.max(0, this.deathT - 2.4) / 0.8; }
    const skin = C([196, 186, 172]), dress = C([120, 128, 118]), dark = C([40, 30, 30]);
    const step = Math.sin(time * 9);
    if (!this.floorPhase) {
      // Hanging upside-down from the ceiling: limbs reach up, body hangs below.
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        const lx = s * (0.35 + i * 0.28), off = Math.sin(time * 7 + i + s) * 0.06;
        stroke(ctx, [s * 0.2, -0.1, lx, -0.6 + off, lx + s * 0.3, -0.98], 0.07, skin);
      }
      ctx.fillStyle = dress; ctx.beginPath(); ctx.ellipse(0, -0.05, 0.45, 0.55, 0, 0, 7); ctx.fill();
      poly(ctx, [-0.22, 0.4, 0.22, 0.4, 0.12, 0.8, -0.12, 0.8], dress);
      stroke(ctx, [-0.2, 0.55, -0.38, 1.3], 0.06, skin); stroke(ctx, [0.2, 0.55, 0.38, 1.3], 0.06, skin);
      this.drawSacs(ctx, C, time, 0, -0.15);
      this.drawHead(ctx, C, 0, 1.0, true, w);
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(0, 0, 1.1, 0.2, 0, 0, 7); ctx.fill();
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        const lx = s * (0.5 + i * 0.3), off = step * (i % 2 ? 1 : -1) * 0.08;
        stroke(ctx, [s * 0.3, -0.95, lx, -1.35 + off, lx + s * 0.25, 0], 0.08, skin);
      }
      ctx.fillStyle = dress; ctx.beginPath(); ctx.ellipse(0, -0.95, 0.55, 0.45, 0, 0, 7); ctx.fill();
      poly(ctx, [-0.3, -1.1, 0.3, -1.1, 0.2, -1.45, -0.2, -1.45], dress);
      this.drawSacs(ctx, C, time, 0, 0.95);
      this.drawHead(ctx, C, 0, -1.55, false, w);
    }
    ctx.restore();
  }

  // ay is in billboard "up" meters, matching hitTest; canvas y is its negation.
  drawSacs(ctx, C, time, ax, ay) {
    for (let i = 0; i < 3; i++) {
      const s = this.sacs[i];
      const x = ax + SACS[i][0], y = -(ay - SACS[i][1]);
      if (!s.alive) { disc(ctx, x, y, 0.1, C([60, 80, 20])); continue; }
      const pr = 0.18 + Math.sin(time * 5 + i) * 0.015 + s.pulse * 0.1;
      glow(ctx, x, y, 0.45, [150, 255, 60], 0.35 + s.pulse);
      disc(ctx, x, y, pr, C([150, 210, 70], 0.8));
      disc(ctx, x - 0.05, y - 0.05, pr * 0.35, 'rgba(230,255,180,0.6)');
    }
  }

  drawHead(ctx, C, x, y, upside, w) {
    const skin = C([206, 196, 182]);
    ctx.save();
    ctx.translate(x, y);
    if (upside) ctx.scale(1, -1);
    disc(ctx, 0, 0, 0.24, skin);
    poly(ctx, [-0.26, -0.12, 0.26, -0.12, 0.2, -0.36, -0.2, -0.36], C([236, 236, 230]));
    poly(ctx, [-0.05, -0.3, 0.05, -0.3, 0.05, -0.22, -0.05, -0.22], C([170, 30, 30]));
    disc(ctx, -0.09, -0.02, 0.05, '#000'); disc(ctx, 0.09, -0.02, 0.05, '#000');
    disc(ctx, -0.09, -0.02, 0.018, '#ff4030'); disc(ctx, 0.09, -0.02, 0.018, '#ff4030');
    ctx.fillStyle = '#100'; ctx.beginPath(); ctx.ellipse(0, 0.12, 0.1, 0.04 + w * 0.1, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
}
