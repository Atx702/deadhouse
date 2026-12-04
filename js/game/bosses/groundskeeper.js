// Chapter 1 boss: Hollis Barrow, the Groundskeeper. Lantern weak point, scythe sweeps, fire volleys.
import { rand, chance, pick } from '../../engine/math.js';
import { Boss, glow, poly, stroke, disc } from './base.js';
import { Enemy } from '../enemies.js';

export class Groundskeeper extends Boss {
  constructor(g) {
    super(g, 'HOLLIS BARROW', 'The Groundskeeper', 90);
    [this.x, this.z] = this.local(g, 0, 11);
    this.goal = [this.x, this.z];
    this.lanternHp = 20;
    this.lantern = true;
    this.summons = 0;
    this.height = 3.3;
    this.size = 1;
    this.intro = 1.4;
    this.scythe = true;
  }

  think(dt, g) {
    if (this.intro > 0) { this.intro -= dt; if (this.intro <= 0) g.audio.play('roar'); return; }
    if (!this.lantern && Math.random() < 0.4) g.particles.spawn('fire', ...this.wp(g, rand(-0.4, 0.4), rand(1.5, 2.8)), 1, { speed: 0.8 });
    const a = this.action;
    if (!a) {
      if (this.moveToward(this.goal[0], this.goal[1], this.lantern ? 1.3 : 2, dt)) this.goal = this.local(g, rand(-3.2, 3.2), rand(9.5, 12));
      this.idleT -= dt;
      if (this.idleT <= 0) this.choose(g);
      return;
    }
    a.t = (a.t ?? 0) + dt;
    this[a.name](dt, g, a);
  }

  choose(g) {
    const frac = this.hpFrac;
    if ((frac < 0.7 && this.summons === 0) || (frac < 0.35 && this.summons === 1)) {
      this.summons++;
      this.action = { name: 'summon', wind: 1.2, windMax: 1.2 };
      g.audio.play('roar');
      g.radio('hollis_summon');
      return;
    }
    const opts = this.lantern ? ['volley', 'volley', 'sweep'] : ['sweep', 'throw', 'sweep', 'throw'];
    const n = pick(opts);
    const w = g.diff.windup;
    if (n === 'volley') this.action = { name: 'volley', wind: 1.0 * w, windMax: 1.0 * w, shots: 3, gap: 0 };
    if (n === 'sweep') this.action = { name: 'sweep', stage: 'approach', wind: 1.25 * w, windMax: 1.25 * w };
    if (n === 'throw' && this.scythe) this.action = { name: 'throwScythe', wind: 0.95 * w, windMax: 0.95 * w };
    if (!this.action) this.action = { name: 'sweep', stage: 'approach', wind: 1.25 * w, windMax: 1.25 * w };
    this.stagDmg = 0;
  }

  finish(minIdle = 1, maxIdle = 2) {
    this.action = null;
    this.idleT = rand(minIdle, maxIdle) * (this.lantern ? 1 : 0.7);
  }

  volley(dt, g, a) {
    if (a.wind > 0) { a.wind -= dt; return; }
    a.gap -= dt;
    if (a.gap <= 0 && a.shots > 0) {
      a.shots--; a.gap = 0.38;
      const p = this.wp(g, -0.75, 1.6);
      g.spawnProjectile({ kind: 'fireball', x: p[0], y: p[1], z: p[2], willHit: chance(0.38 + g.diff.hitChance), dur: 1.15, src: 'fireball' });
      g.audio.play('whoosh');
    }
    if (a.shots <= 0 && a.gap <= 0) this.finish();
  }

  sweep(dt, g, a) {
    if (a.stage === 'approach') {
      const t = this.local(g, 0, 3.3);
      if (this.moveToward(t[0], t[1], 3.4, dt)) { a.stage = 'wind'; g.audio.play('warn'); }
      return;
    }
    if (a.stage === 'wind') {
      a.wind -= dt;
      this.dangers.push(this.wp(g, 0, 2.4));
      if (a.wind <= 0) {
        a.stage = 'strike'; a.st = 0.35;
        g.audio.play('whoosh'); g.shake(6);
        g.hurtPlayer('scythe');
      }
      return;
    }
    if (a.stage === 'strike') { a.st -= dt; if (a.st <= 0) a.stage = 'retreat'; return; }
    const home = this.local(g, rand(-1, 1), 10.5);
    if (this.moveToward(home[0], home[1], 2.6, dt)) this.finish();
  }

  throwScythe(dt, g, a) {
    if (a.wind > 0) {
      a.wind -= dt;
      this.dangers.push(this.wp(g, 0.8, 2.6));
      if (a.wind <= 0) {
        const p = this.wp(g, 0.8, 2.6);
        g.spawnProjectile({ kind: 'scythe', x: p[0], y: p[1], z: p[2], willHit: true, dur: 1.25, src: 'scythe' });
        this.scythe = false;
        a.back = 2.2;
        g.audio.play('whoosh');
      }
      return;
    }
    a.back -= dt;
    if (a.back <= 0) { this.scythe = true; this.finish(0.8, 1.4); }
  }

  summon(dt, g, a) {
    a.wind -= dt;
    if (a.wind > 0) return;
    for (const dx of [-2.6, 0, 2.6]) {
      const [x, z] = this.local(g, dx + rand(-0.4, 0.4), rand(6, 8));
      g.addEnemy(new Enemy('crawler', x, z, { mode: 'rise' }));
    }
    this.finish(1.5, 2.2);
  }

  breakLantern(g) {
    this.lantern = false;
    const p = this.wp(g, -0.75, 1.6);
    g.particles.spawn('fire', p[0], p[1], p[2], 40, { speed: 3 });
    g.particles.spawn('glass', p[0], p[1], p[2], 16, { speed: 3 });
    g.world.addLight(p[0], p[1], p[2], 10, 3, [1, 0.6, 0.2], 0.8);
    g.audio.play('glass'); g.audio.play('explode', { vol: 0.6 });
    g.addScore(2000, p[0], p[1], p[2], 'LANTERN SHATTERED');
    this.beginStagger(g, 2.2, 'LANTERN DESTROYED');
    this.applyDamage(g, 8);
    g.radio('hollis_lantern');
  }

  hitTest(r, sx, sy) {
    const L = this.toLocal(r, sx, sy);
    if (!L || this.intro > 0.6) return null;
    const { lx, ly, depth } = L;
    if (this.lantern && Math.hypot(lx + 0.75, ly - 1.55) < 0.26) return { part: 'lantern', depth: depth - 0.3 };
    if (Math.hypot(lx - 0.08, ly - 3.0) < 0.3) return { part: 'head', depth };
    if (ly > 0 && ly < 2.9 && Math.abs(lx) < 0.62) return { part: 'body', depth };
    return null;
  }

  damage(g, amount, part) {
    if (this.defeated) return 'armor';
    if (part === 'lantern') {
      this.lanternHp -= amount;
      this.flash = 0.06;
      g.particles.spawn('spark', ...this.wp(g, -0.75, 1.55), 5, { speed: 2 });
      if (this.lanternHp <= 0 && this.lantern) this.breakLantern(g);
      return 'weak';
    }
    if (part === 'head') {
      const dmg = amount * 2;
      this.applyDamage(g, dmg);
      g.particles.spawn('blood', ...this.wp(g, 0.08, 3.0), 6);
      if (this.action && this.action.wind > 0) {
        this.stagDmg += dmg;
        if (this.stagDmg >= 6) this.beginStagger(g, 1.3);
      }
      return 'weak';
    }
    this.applyDamage(g, amount * (this.lantern ? 0.45 : 0.75));
    g.particles.spawn('blood', ...this.wp(g, rand(-0.4, 0.4), rand(1, 2.6)), 3);
    return 'armor';
  }

  draw(ctx, r, world, time) {
    const p = r.point(this.x, 0, this.z);
    if (!p) return;
    const C = this.colors(world, r, p.z, 2);
    const w = this.windupFrac();
    const a = this.action;
    const walk = Math.sin(this.t * 4) * (a && a.stage === 'approach' ? 1 : 0.3);
    ctx.save();
    ctx.translate(p.x, p.y); ctx.scale(p.s, p.s);
    if (this.defeated) {
      const k = Math.min(1, this.deathT / 1.6);
      ctx.translate(0, 0); ctx.rotate(-k * 1.3); ctx.globalAlpha = 1 - Math.max(0, this.deathT - 2.4) / 0.8;
    }
    if (this.intro > 0) ctx.translate(0, this.intro * 1.3);
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(0, 0, 0.9, 0.18, 0, 0, 7); ctx.fill();
    const coat = C([42, 46, 38]), coat2 = C([30, 32, 28]), skin = C([150, 128, 92]), boots = C([24, 20, 18]);
    stroke(ctx, [-0.25, -1.1, -0.28 + walk * 0.1, 0], 0.24, boots);
    stroke(ctx, [0.25, -1.1, 0.28 - walk * 0.1, 0], 0.24, boots);
    poly(ctx, [-0.62, -0.35, 0.62, -0.35, 0.58, -1.9, -0.58, -1.9], coat);
    poly(ctx, [-0.7, -1.8, 0.7, -1.8, 0.6, -2.85, -0.62, -2.85], coat2);
    stroke(ctx, [0, -0.4, 0, -2.8], 0.03, C([18, 18, 16]));
    for (let i = 0; i < 4; i++) disc(ctx, 0.08, -1.2 - i * 0.4, 0.035, C([120, 100, 60]));
    // Head: stitched sackcloth under a wide brim.
    disc(ctx, 0.08, -3.0, 0.27, skin);
    stroke(ctx, [-0.08, -2.88, 0.24, -2.88], 0.02, C([60, 40, 30]));
    for (let i = 0; i < 5; i++) stroke(ctx, [-0.06 + i * 0.07, -2.84, -0.06 + i * 0.07, -2.92], 0.015, C([60, 40, 30]));
    glow(ctx, 0.0, -3.04, 0.12, [255, 160, 60], 0.9); glow(ctx, 0.17, -3.04, 0.12, [255, 160, 60], 0.9);
    disc(ctx, 0.0, -3.04, 0.035, '#ffd080'); disc(ctx, 0.17, -3.04, 0.035, '#ffd080');
    ctx.fillStyle = C([36, 30, 24]); ctx.beginPath(); ctx.ellipse(0.08, -3.2, 0.62, 0.09, 0, 0, 7); ctx.fill();
    poly(ctx, [-0.2, -3.2, 0.36, -3.2, 0.3, -3.5, -0.14, -3.5], C([36, 30, 24]));
    // Lantern arm.
    stroke(ctx, [-0.6, -2.7, -0.82, -2.1, -0.75, -1.8], 0.17, coat2);
    if (this.lantern) {
      const lw = 1 + (a && a.name === 'volley' ? w * 1.5 : 0) + Math.sin(time * 10) * 0.1;
      stroke(ctx, [-0.75, -1.8, -0.75, -1.72], 0.03, C([40, 40, 40]));
      poly(ctx, [-0.9, -1.72, -0.6, -1.72, -0.62, -1.36, -0.88, -1.36], C([50, 46, 40]));
      glow(ctx, -0.75, -1.55, 0.8 * lw, [255, 150, 50], 0.5);
      disc(ctx, -0.75, -1.55, 0.11 * lw, '#ffcf70');
    } else {
      glow(ctx, -0.75, -1.9, 0.6, [255, 110, 30], 0.4 + Math.sin(time * 20) * 0.1);
    }
    // Scythe arm (raised during wind-ups).
    if (this.scythe) {
      const raise = a && (a.name === 'sweep' && a.stage === 'wind' || a.name === 'throwScythe') ? w : a && a.stage === 'strike' ? -0.6 : 0;
      ctx.save();
      ctx.translate(0.62, -2.4);
      ctx.rotate(-raise * 1.4);
      stroke(ctx, [0, 0, 0.15, 0.6], 0.17, coat2);
      stroke(ctx, [0.15, 0.7, 0.35, -1.4], 0.06, C([90, 64, 40]));
      ctx.strokeStyle = C([190, 190, 200], 0.4); ctx.lineWidth = 0.08;
      ctx.beginPath(); ctx.moveTo(0.35, -1.4); ctx.quadraticCurveTo(-0.5, -1.7, -1.1, -1.0); ctx.stroke();
      ctx.restore();
    } else stroke(ctx, [0.62, -2.6, 0.9, -2.0, 0.8, -1.7], 0.17, coat2);
    ctx.restore();
  }
}
