// Chapter 3 boss: the Choir. Three masked heads circle the altar; only the one singing can be hurt.
import { rand, chance, clamp } from '../../engine/math.js';
import { Boss, glow, poly, stroke, disc } from './base.js';
import { Enemy } from '../enemies.js';

export class Choir extends Boss {
  constructor(g) {
    super(g, 'THE CHOIR', 'Voices Under the Altar', 78);
    [this.x, this.z] = this.local(g, 0, 9.5);
    this.heads = [0, 1, 2].map((i) => ({ ang: (i * Math.PI * 2) / 3, hp: 26, alive: true, hurt: 0, wx: 0, wy: 0, wz: 0 }));
    this.singer = 0;
    this.singT = 5;
    this.singDmg = 0;
    this.spin = 0.45;
    this.size = 2.8;
    this.height = 3;
    this.idleT = 2.5;
  }

  aliveHeads() { return this.heads.filter((h) => h.alive); }

  think(dt, g) {
    const alive = this.aliveHeads();
    const last = alive.length === 1;
    this.spin = last ? 1.1 : 0.45 + (3 - alive.length) * 0.2;
    const a = g.anchor.yaw, rx = Math.cos(a), rz = -Math.sin(a), fx = Math.sin(a), fz = Math.cos(a);
    for (const h of this.heads) {
      h.ang += dt * this.spin;
      h.hurt = Math.max(0, h.hurt - dt);
      const cx = Math.cos(h.ang) * 2.7, cz = Math.sin(h.ang) * 1.3;
      h.wx = this.x + rx * cx + fx * cz;
      h.wz = this.z + rz * cx + fz * cz;
      h.wy = 2.5 + Math.sin(this.t * 1.7 + h.ang * 2) * 0.35;
    }
    if (!this.heads[this.singer].alive) this.nextSinger();
    if (!last) {
      this.singT -= dt;
      if (this.singT <= 0 || this.singDmg >= 10) this.nextSinger(g);
    }
    const act = this.action;
    if (!act) {
      this.idleT -= dt;
      if (this.idleT <= 0) this.choose(g, last);
      return;
    }
    this[act.name](dt, g, act);
  }

  nextSinger(g) {
    const alive = this.heads.map((h, i) => (h.alive ? i : -1)).filter((i) => i >= 0);
    if (!alive.length) return;
    const cur = alive.indexOf(this.singer);
    this.singer = alive[(cur + 1) % alive.length];
    this.singT = rand(4.5, 6);
    this.singDmg = 0;
    if (g) g.audio.play('choir', { f: 196 + this.singer * 40, vol: 0.8 });
  }

  choose(g, last) {
    const w = g.diff.windup;
    const r = Math.random();
    if (r < 0.35) this.action = { name: 'hymn', wind: 1.6 * w, windMax: 1.6 * w };
    else this.action = { name: 'skulls', wind: 0.7 * w, windMax: 0.7 * w, shots: last ? 4 : 3, gap: 0 };
    if (this.action.name === 'hymn') g.audio.play('choir', { f: 147, vol: 1 });
  }

  finish(g) { this.action = null; this.idleT = rand(1.6, 2.6) * (this.aliveHeads().length === 1 ? 0.6 : 1); }

  hymn(dt, g, a) {
    a.wind -= dt;
    this.dangers.push([this.x, 2.5, this.z]);
    if (a.wind <= 0) {
      g.shake(9); g.audio.play('roar', { vol: 0.6 }); g.audio.play('glass');
      g.world.flash = 0.6;
      for (const h of this.aliveHeads()) g.particles.spawn('ghost', h.wx, h.wy, h.wz, 16, { speed: 3 });
      g.hurtPlayer('hymn');
      this.finish(g);
    }
  }

  skulls(dt, g, a) {
    if (a.wind > 0) { a.wind -= dt; return; }
    a.gap -= dt;
    const h = this.heads[this.singer];
    if (a.gap <= 0 && a.shots > 0) {
      a.shots--; a.gap = 0.42;
      g.spawnProjectile({ kind: 'skull', x: h.wx, y: h.wy, z: h.wz, willHit: chance(0.33 + g.diff.hitChance), dur: 1.3, src: 'skull' });
      g.audio.play('screech', { vol: 0.4 });
    }
    if (a.shots <= 0 && a.gap <= 0) this.finish(g);
  }

  hitTest(r, sx, sy) {
    let best = null;
    this.heads.forEach((h, i) => {
      if (!h.alive) return;
      const d = this.hitCircle(r, h.wx, h.wy, h.wz, 0.42, sx, sy, 10);
      if (d !== null && (!best || d < best.depth)) best = { part: 'head' + i, depth: d };
    });
    return best;
  }

  damage(g, amount, part) {
    if (this.defeated) return 'armor';
    const i = +part.slice(4);
    const h = this.heads[i];
    if (!h || !h.alive) return 'armor';
    if (i !== this.singer) {
      g.particles.spawn('spark', h.wx, h.wy, h.wz, 4, { speed: 2, col: [140, 180, 255] });
      g.audio.play('shield');
      return 'armor';
    }
    h.hp -= amount; h.hurt = 0.1;
    this.singDmg += amount;
    this.applyDamage(g, amount);
    g.particles.spawn('ghost', h.wx, h.wy, h.wz, 4);
    if (h.hp <= 0 && h.alive && !this.defeated) {
      h.alive = false;
      g.particles.spawn('glass', h.wx, h.wy, h.wz, 24, { speed: 3 });
      g.particles.spawn('ghost', h.wx, h.wy, h.wz, 30, { speed: 3 });
      g.audio.play('glass'); g.audio.play('screech');
      g.addScore(2500, h.wx, h.wy, h.wz, 'VOICE SILENCED');
      this.nextSinger(g);
      this.action = null; this.idleT = 2.5;
      const left = this.aliveHeads().length;
      g.hud.banner(left === 1 ? 'THE LAST VOICE' : 'A VOICE FALLS SILENT', [180, 200, 255], 1.2);
      for (const dx of [-3, 3]) {
        const [x, z] = this.local(g, dx, 7);
        g.addEnemy(new Enemy('wraith', x, z, { mode: 'fade', tx: x, tz: z }));
      }
      if (left === 1) g.radio('choir_last');
    }
    return 'weak';
  }

  explosion(g, x, y, z, dmg, radius, direct) {
    if (direct && direct.obj === this) { this.damage(g, dmg, direct.part); return true; }
    const h = this.heads[this.singer];
    if (h.alive && Math.hypot(h.wx - x, h.wy - y, h.wz - z) < radius) { this.damage(g, dmg * 0.6, 'head' + this.singer); return true; }
    return false;
  }

  draw(ctx, r, world, time) {
    const order = this.heads.map((h, i) => ({ h, i, d: r.depth(h.wx, h.wy, h.wz) })).sort((a, b) => b.d - a.d);
    const hymn = this.action && this.action.name === 'hymn' ? this.windupFrac() : 0;
    // Altar halo.
    const c = r.point(this.x, 2.5, this.z);
    if (c) glow(ctx, c.x, c.y, (1.5 + hymn * 2) * c.s, [140, 160, 255], 0.15 + hymn * 0.4);
    for (const { h, i } of order) {
      if (!h.alive && !this.defeated) continue;
      const p = r.point(h.wx, h.wy, h.wz);
      if (!p) continue;
      const C = (rgb, b = 0) => world.colorAt(rgb, world.light(h.wx, h.wy, h.wz), p.z, (h.hurt > 0 ? 1.8 : 0) + b);
      const singing = i === this.singer;
      ctx.save();
      ctx.translate(p.x, p.y); ctx.scale(p.s, p.s);
      if (this.defeated) { ctx.globalAlpha = Math.max(0, 1 - this.deathT / 2.2); ctx.translate(0, this.deathT * 0.6); }
      // Ribbons.
      for (let k = -2; k <= 2; k++) {
        const pts = [k * 0.08, 0.3];
        for (let s = 1; s <= 6; s++) pts.push(k * 0.08 + Math.sin(time * 3 + s + k + i) * 0.08 * s * 0.4, 0.3 + s * 0.22);
        stroke(ctx, pts, 0.04, C([110, 20, 30]));
      }
      if (singing) {
        glow(ctx, 0, 0, 0.9 + Math.sin(time * 8) * 0.05, [255, 220, 140], 0.45);
        ctx.strokeStyle = 'rgba(255,220,140,0.9)'; ctx.lineWidth = 0.04;
        ctx.beginPath(); ctx.ellipse(0, -0.52, 0.32, 0.08, 0, 0, 7); ctx.stroke();
      }
      ctx.fillStyle = C([226, 222, 212], singing ? 0.3 : 0);
      ctx.beginPath(); ctx.ellipse(0, 0, 0.3, 0.4, 0, 0, 7); ctx.fill();
      disc(ctx, -0.11, -0.06, 0.07, '#050505'); disc(ctx, 0.11, -0.06, 0.07, '#050505');
      stroke(ctx, [-0.11, 0.0, -0.12, 0.22], 0.02, 'rgb(140,10,20)');
      stroke(ctx, [0.11, 0.0, 0.1, 0.18], 0.02, 'rgb(140,10,20)');
      if (singing || hymn > 0) {
        const open = 0.05 + Math.abs(Math.sin(time * 6)) * 0.07 + hymn * 0.08;
        ctx.fillStyle = '#ffd890'; ctx.beginPath(); ctx.ellipse(0, 0.19, 0.08, open, 0, 0, 7); ctx.fill();
        glow(ctx, 0, 0.19, 0.25, [255, 200, 120], 0.6);
      } else {
        stroke(ctx, [-0.07, 0.19, 0.07, 0.19], 0.025, '#111');
        ctx.strokeStyle = 'rgba(150,180,255,0.35)'; ctx.lineWidth = 0.03;
        ctx.beginPath(); ctx.arc(0, 0, 0.5, 0, 7); ctx.stroke();
      }
      // Cracks as the head weakens.
      const dmg = 1 - h.hp / 26;
      if (dmg > 0.3) stroke(ctx, [0.05, -0.38, 0.1, -0.2, 0.02, -0.05], 0.015, '#222');
      if (dmg > 0.65) stroke(ctx, [-0.25, 0.1, -0.12, 0.15, -0.16, 0.3], 0.015, '#222');
      ctx.restore();
    }
  }
}
