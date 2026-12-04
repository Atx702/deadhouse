// Final boss: Augustin Vale, then the Heart of the House it grew from, then the exposed core.
import { rand, chance, clamp, lerp } from '../../engine/math.js';
import { Boss, glow, poly, stroke, disc } from './base.js';
import { Enemy } from '../enemies.js';

const EYES = [[-1.7, 3.5], [1.7, 3.5], [-2.1, 1.3], [2.1, 1.3]];
const P1 = 42, EYE_HP = 14, CORE = 64;

export class Vale extends Boss {
  constructor(g) {
    super(g, 'AUGUSTIN VALE', 'Master of DeadHouse', P1 + EYE_HP * 4 + CORE);
    this.spots = [[-3, 8], [3, 8.5], [-1.5, 10.5], [1.8, 6.5]];
    this.spot = 0;
    [this.x, this.z] = this.local(g, -3, 8);
    [this.hx, this.hz] = this.local(g, 0, 11.2);
    this.p1 = P1;
    this.eyes = EYES.map(() => ({ hp: EYE_HP, alive: true, open: 0 }));
    this.eyeIdx = 0; this.eyeT = 0;
    this.core = CORE;
    this.stage = 'man';        // man -> rising -> heart -> opening -> core
    this.blinkDmg = 0; this.blinkT = 6;
    this.summoned = false;
    this.tendrils = [-1, 1].map((side) => ({ side, state: 'idle', t: 0, hp: 5, tx: 0, ty: 0, tz: 0 }));
    this.spawnT = 10;
    this.size = 1;
    this.height = 2;
    this.bleed = 'ichor';
  }

  think(dt, g) {
    if (this.stage === 'rising' || this.stage === 'opening') {
      this.trans -= dt;
      g.shake(2);
      if (Math.random() < 0.4) g.particles.spawn('ichor', this.hx + rand(-2, 2), rand(0.5, 4), this.hz, 3, { speed: 2 });
      if (this.trans <= 0) { this.stage = this.stage === 'rising' ? 'heart' : 'core'; this.idleT = 1.2; }
      return;
    }
    if (this.stage !== 'man') {
      this.updateTendrils(dt, g);
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = this.stage === 'core' ? 9 : 12;
        for (const dx of [-2.5, 2.5]) {
          const [x, z] = this.local(g, dx + rand(-0.5, 0.5), rand(5.5, 7));
          g.addEnemy(new Enemy(this.stage === 'core' && chance(0.3) ? 'brute' : 'rotter', x, z, { mode: 'rise' }));
        }
      }
    }
    if (this.stage === 'heart') this.updateEyes(dt, g);
    const a = this.action;
    if (!a) {
      this.idleT -= dt;
      if (this.stage === 'man') {
        this.blinkT -= dt;
        if (this.blinkDmg >= 10 || this.blinkT <= 0) return this.blink(g);
      }
      if (this.idleT <= 0) this.choose(g);
      return;
    }
    this[a.name](dt, g, a);
  }

  blink(g) {
    g.particles.spawn('smoke', this.x, 1, this.z, 14, { speed: 1.5 });
    g.particles.spawn('ghost', this.x, 1, this.z, 10, { speed: 2, col: [200, 60, 255] });
    this.spot = (this.spot + 1 + Math.floor(rand(0, 3))) % this.spots.length;
    const s = this.spots[this.spot];
    [this.x, this.z] = this.local(g, s[0], s[1]);
    g.particles.spawn('smoke', this.x, 1, this.z, 14, { speed: 1.5 });
    g.audio.play('whoosh');
    this.blinkDmg = 0; this.blinkT = rand(5, 7);
    this.idleT = 0.8;
  }

  choose(g) {
    const w = g.diff.windup;
    this.stagDmg = 0;
    if (this.stage === 'man') {
      if (!this.summoned && this.p1 < P1 * 0.6) {
        this.summoned = true;
        for (const dx of [-3.2, 3.2]) {
          const [x, z] = this.local(g, dx, 6.5);
          g.addEnemy(new Enemy('cultist', x, z, { mode: 'fade', tx: x, tz: z }));
        }
        g.radio('vale_servants');
        this.idleT = 2;
        return;
      }
      this.action = { name: 'orbs', wind: 0.9 * w, windMax: 0.9 * w, shots: 3, gap: 0 };
      return;
    }
    if (this.stage === 'core' && chance(0.35)) { this.action = { name: 'pulse', wind: 1.5 * w, windMax: 1.5 * w }; return; }
    const idle = this.tendrils.filter((t) => t.state === 'idle');
    if (idle.length && chance(0.55)) {
      const t = idle[Math.floor(Math.random() * idle.length)];
      t.state = 'wind'; t.t = 0; t.wind = 1.35 * w * (this.stage === 'core' ? 0.85 : 1); t.hp = 5;
      g.audio.play('warn');
      this.idleT = rand(1.2, 2);
      return;
    }
    this.action = { name: 'orbs', wind: 0.8 * w, windMax: 0.8 * w, shots: this.stage === 'core' ? 4 : 3, gap: 0 };
  }

  finish() { this.action = null; this.idleT = rand(1.4, 2.2) * (this.stage === 'core' ? 0.7 : 1); }

  orbs(dt, g, a) {
    if (a.wind > 0) { a.wind -= dt; return; }
    a.gap -= dt;
    if (a.gap <= 0 && a.shots > 0) {
      a.shots--; a.gap = 0.35;
      const src = this.stage === 'man' ? this.wp(g, 0.35, 1.9) : [this.hx, 2.4 + rand(-0.5, 0.5), this.hz];
      g.spawnProjectile({ kind: 'orb', x: src[0], y: src[1], z: src[2], willHit: chance(0.36 + g.diff.hitChance), dur: 1.25, src: 'orb' });
      g.audio.play('whoosh');
    }
    if (a.shots <= 0 && a.gap <= 0) this.finish();
  }

  pulse(dt, g, a) {
    a.wind -= dt;
    this.dangers.push([this.hx, 2.4, this.hz]);
    if (a.wind <= 0) {
      g.shake(10); g.audio.play('roar'); g.world.flash = 0.5;
      g.particles.spawn('ichor', this.hx, 2.4, this.hz, 40, { speed: 4 });
      g.hurtPlayer('pulse');
      this.finish();
    }
  }

  updateEyes(dt, g) {
    const e = this.eyes[this.eyeIdx];
    this.eyeT += dt;
    if (!e.alive || this.eyeT > 4.5) {
      e.open = 0;
      const live = this.eyes.map((x, i) => (x.alive ? i : -1)).filter((i) => i >= 0);
      if (!live.length) return;
      this.eyeIdx = live[(live.indexOf(this.eyeIdx) + 1) % live.length] ?? live[0];
      this.eyeT = 0;
    }
    for (let i = 0; i < 4; i++) {
      const target = i === this.eyeIdx && this.eyeT > 0.6 && this.eyes[i].alive ? 1 : 0;
      this.eyes[i].open = clamp(this.eyes[i].open + (target ? dt * 3 : -dt * 4), 0, 1);
    }
  }

  updateTendrils(dt, g) {
    const a = g.anchor;
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), rx = Math.cos(a.yaw), rz = -Math.sin(a.yaw);
    for (const t of this.tendrils) {
      const bx = this.hx + rx * t.side * 2.8, bz = this.hz + rz * t.side * 2.8;
      const idle = [bx + rx * t.side * 0.4 - fx * 1.2, 1.2 + Math.sin(this.t * 2 + t.side) * 0.4, bz + rz * t.side * 0.4 - fz * 1.2];
      const strike = [a.x + fx * 1.3 + rx * t.side * 0.5, 1.5, a.z + fz * 1.3 + rz * t.side * 0.5];
      const raised = [lerp(idle[0], strike[0], 0.5), 4.2, lerp(idle[2], strike[2], 0.5)];
      t.base = [bx, 0.8, bz];
      t.t += dt;
      let p = idle;
      if (t.state === 'wind') {
        const k = clamp(t.t / t.wind, 0, 1);
        p = [lerp(idle[0], raised[0], k), lerp(idle[1], raised[1], k), lerp(idle[2], raised[2], k)];
        this.dangers.push(p);
        if (k >= 1) { t.state = 'strike'; t.t = 0; }
      } else if (t.state === 'strike') {
        const k = clamp(t.t / 0.18, 0, 1);
        p = [lerp(raised[0], strike[0], k), lerp(raised[1], strike[1], k), lerp(raised[2], strike[2], k)];
        if (k >= 1) { t.state = 'back'; t.t = 0; g.shake(7); g.audio.play('splat'); g.hurtPlayer('tendril'); }
      } else if (t.state === 'back' || t.state === 'cut') {
        const k = clamp(t.t / 0.8, 0, 1);
        const from = t.state === 'cut' ? t.cutFrom : strike;
        p = [lerp(from[0], idle[0], k), lerp(from[1], idle[1], k), lerp(from[2], idle[2], k)];
        if (k >= 1) t.state = 'idle';
      }
      [t.tx, t.ty, t.tz] = p;
    }
  }

  hitTest(r, sx, sy) {
    if (this.stage === 'rising' || this.stage === 'opening') return null;
    let best = null;
    const consider = (part, d) => { if (d !== null && (!best || d < best.depth)) best = { part, depth: d }; };
    if (this.stage === 'man') {
      const L = this.toLocal(r, sx, sy);
      if (!L) return null;
      if (Math.hypot(L.lx, L.ly - 1.72) < 0.15) return { part: 'head', depth: L.depth };
      if (Math.abs(L.lx) < 0.3 && L.ly > 0 && L.ly < 1.6) return { part: 'body', depth: L.depth };
      return null;
    }
    for (const t of this.tendrils) if (t.state === 'wind' || t.state === 'strike') consider('tendril' + (t.side + 1) / 2, this.hitCircle(r, t.tx, t.ty, t.tz, 0.4, sx, sy, 14));
    const hp = r.point(this.hx, 0, this.hz);
    if (!hp) return best;
    const lx = (sx - hp.x) / hp.s, ly = (hp.y - sy) / hp.s;
    if (this.stage === 'heart') {
      this.eyes.forEach((e, i) => { if (e.alive && e.open > 0.5 && Math.hypot(lx - EYES[i][0], ly - EYES[i][1]) < 0.36) consider('eye' + i, hp.z - 0.3); });
    }
    if (this.stage === 'core' && Math.hypot(lx, ly - 2.4) < 0.75) consider('core', hp.z - 0.4);
    if (!best && Math.hypot(lx / 2.2, (ly - 2.4) / 2.1) < 1) consider('flesh', hp.z);
    return best;
  }

  damage(g, amount, part) {
    if (this.defeated) return 'armor';
    if (this.stage === 'man') {
      const dmg = part === 'head' ? amount * 2 : amount;
      this.p1 -= dmg; this.blinkDmg += dmg;
      this.applyDamage(g, dmg);
      g.particles.spawn('ichor', ...this.wp(g, 0, part === 'head' ? 1.72 : 1.1), 5);
      if (this.p1 <= 0) this.toHeart(g);
      return part === 'head' ? 'weak' : 'hit';
    }
    if (part.startsWith('tendril')) {
      const t = this.tendrils[+part.slice(7)];
      t.hp -= amount;
      g.particles.spawn('ichor', t.tx, t.ty, t.tz, 6, { speed: 2 });
      if (t.hp <= 0) {
        t.cutFrom = [t.tx, t.ty, t.tz]; t.state = 'cut'; t.t = 0;
        g.addScore(500, t.tx, t.ty, t.tz, 'TENDRIL REPELLED');
        g.audio.play('splat');
      }
      return 'weak';
    }
    if (part.startsWith('eye')) {
      const e = this.eyes[+part.slice(3)];
      e.hp -= amount;
      this.applyDamage(g, amount);
      const [ex, ey] = EYES[+part.slice(3)];
      const wp = this.heartWP(g, ex, ey);
      g.particles.spawn('blood', wp[0], wp[1], wp[2], 6);
      if (e.hp <= 0 && e.alive) {
        e.alive = false;
        g.particles.spawn('gib', wp[0], wp[1], wp[2], 14, { speed: 3 });
        g.audio.play('splat'); g.audio.play('roar', { vol: 0.6 });
        g.addScore(2000, wp[0], wp[1], wp[2], 'EYE DESTROYED');
        if (this.eyes.every((x) => !x.alive)) this.toCore(g);
      }
      return 'weak';
    }
    if (part === 'core') {
      this.core -= amount;
      this.applyDamage(g, amount);
      g.particles.spawn('ichor', this.hx, 2.4, this.hz, 6, { speed: 2 });
      return 'weak';
    }
    g.particles.spawn('ichor', this.hx + rand(-1, 1), rand(1.5, 3.5), this.hz, 3);
    return 'armor';
  }

  heartWP(g, dx, y) {
    const a = g.anchor.yaw;
    return [this.hx + Math.cos(a) * dx, y, this.hz - Math.sin(a) * dx];
  }

  explosion(g, x, y, z, dmg, radius, direct) {
    if (direct && direct.obj === this) { this.damage(g, dmg, direct.part); return true; }
    if (this.stage === 'man' && Math.hypot(this.x - x, this.z - z) < radius) { this.damage(g, dmg * 0.6, 'body'); return true; }
    if (this.stage === 'core' && Math.hypot(this.hx - x, 2.4 - y, this.hz - z) < radius + 0.8) { this.damage(g, dmg * 0.6, 'core'); return true; }
    return false;
  }

  toHeart(g) {
    this.stage = 'rising'; this.trans = 3; this.action = null;
    this.x = this.hx; this.z = this.hz;
    this.hp = EYE_HP * 4 + CORE;
    g.audio.play('roar'); g.audio.play('explode', { vol: 0.5 });
    g.hud.banner('THE HOUSE AWAKENS', [255, 80, 80], 2);
    g.radio('vale_heart');
  }

  toCore(g) {
    this.stage = 'opening'; this.trans = 2.2; this.action = null;
    this.hp = CORE;
    g.audio.play('roar');
    g.hud.banner('THE CORE IS EXPOSED', [255, 200, 120], 1.6);
    g.radio('vale_core');
  }

  draw(ctx, r, world, time) {
    if (this.stage === 'man') return this.drawMan(ctx, r, world, time);
    this.drawHeart(ctx, r, world, time);
  }

  drawMan(ctx, r, world, time) {
    const p = r.point(this.x, 0, this.z);
    if (!p) return;
    const C = this.colors(world, r, p.z, 1.6);
    const w = this.windupFrac();
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(p.s, p.s);
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(0, 0, 0.5, 0.1, 0, 0, 7); ctx.fill();
    glow(ctx, 0, -1, 1.4, [160, 40, 220], 0.15 + w * 0.3);
    const coat = C([20, 18, 24]), skin = C([210, 200, 190]);
    poly(ctx, [-0.3, 0, 0.3, 0, 0.26, -1.5, -0.26, -1.5], coat);
    poly(ctx, [-0.12, -1.5, 0.12, -1.5, 0.08, -1.2, -0.08, -1.2], C([150, 20, 30]));
    stroke(ctx, [0.24, -1.45, 0.42, -1.0 - w * 0.6, 0.38, -1.6 - w * 0.5], 0.08, coat);
    stroke(ctx, [0.38, -1.6 - w * 0.5, 0.36, -0.1], 0.03, C([60, 30, 20]));
    glow(ctx, 0.38, -1.7 - w * 0.5, 0.35 + w * 0.3, [220, 60, 255], 0.7);
    disc(ctx, 0.38, -1.7 - w * 0.5, 0.06, '#f0c0ff');
    stroke(ctx, [-0.24, -1.45, -0.34, -1.0, -0.3, -0.75], 0.08, coat);
    disc(ctx, 0, -1.72, 0.14, skin);
    poly(ctx, [-0.15, -1.78, 0.15, -1.78, 0.12, -1.92, -0.12, -1.92], C([230, 230, 230]));
    disc(ctx, -0.05, -1.74, 0.02, '#c040ff'); disc(ctx, 0.05, -1.74, 0.02, '#c040ff');
    ctx.restore();
  }

  drawHeart(ctx, r, world, time) {
    const p = r.point(this.hx, 0, this.hz);
    if (!p) return;
    const C = (rgb, b = 0) => world.colorAt(rgb, world.light(this.hx, 2.4, this.hz - 1.5), p.z, (this.flash > 0 ? 1 : 0) + b);
    const rise = this.stage === 'rising' ? 1 - this.trans / 3 : 1;
    const beat = 1 + Math.pow(Math.max(0, Math.sin(time * (this.stage === 'core' ? 7 : 4.5))), 8) * 0.06;
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(p.s, p.s);
    if (this.defeated) { ctx.globalAlpha = Math.max(0, 1 - this.deathT / 3); ctx.translate(0, this.deathT * 0.5); }
    ctx.translate(0, (1 - rise) * 4.5);
    // Arteries into the walls.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      stroke(ctx, [0, -2.4, Math.cos(a) * 3.2, -2.4 + Math.sin(a) * 2.6, Math.cos(a) * 5.5, -2.4 + Math.sin(a) * 3.4], 0.22, C([90, 20, 30]));
    }
    const opening = this.stage === 'opening' ? 1 - this.trans / 2.2 : this.stage === 'core' ? 1 : 0;
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(s * opening * 0.9, 0);
      ctx.fillStyle = C([130, 24, 36]);
      ctx.beginPath();
      ctx.ellipse(s * 0.02, -2.4, 2.1 * beat, 2.0 * beat, 0, s < 0 ? Math.PI / 2 : -Math.PI / 2, s < 0 ? Math.PI * 1.5 : Math.PI / 2);
      ctx.closePath(); ctx.fill();
      for (let k = 0; k < 4; k++) stroke(ctx, [s * 0.3, -0.7 - k * 0.6, s * (0.9 + k * 0.2), -1.1 - k * 0.5, s * 1.6, -0.9 - k * 0.7], 0.06, C([70, 10, 30]));
      ctx.restore();
    }
    if (opening > 0) {
      glow(ctx, 0, -2.4, 1.6, [255, 120, 80], 0.5 * opening);
      disc(ctx, 0, -2.4, 0.7 * opening, C([230, 200, 190], 0.4));
      disc(ctx, -0.22, -2.5, 0.08, '#200'); disc(ctx, 0.22, -2.5, 0.08, '#200');
      ctx.fillStyle = '#300'; ctx.beginPath(); ctx.ellipse(0, -2.12, 0.18, 0.12 + Math.abs(Math.sin(time * 5)) * 0.08, 0, 0, 7); ctx.fill();
      if (this.stage === 'core') {
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(-0.9, -3.4, 1.8, 0.12);
        ctx.fillStyle = '#ff6040'; ctx.fillRect(-0.9, -3.4, 1.8 * clamp(this.core / CORE, 0, 1), 0.12);
      }
    }
    if (this.stage === 'heart' || this.stage === 'rising') {
      this.eyes.forEach((e, i) => {
        const [ex, ey] = EYES[i];
        if (!e.alive) { disc(ctx, ex, -ey, 0.28, C([40, 6, 10])); return; }
        ctx.fillStyle = C([60, 12, 20]); ctx.beginPath(); ctx.ellipse(ex, -ey, 0.4, 0.3, 0, 0, 7); ctx.fill();
        if (e.open > 0.05) {
          ctx.fillStyle = C([235, 225, 200], 0.5); ctx.beginPath(); ctx.ellipse(ex, -ey, 0.34, 0.26 * e.open, 0, 0, 7); ctx.fill();
          disc(ctx, ex + Math.sin(time * 2) * 0.05, -ey, 0.13 * e.open, '#c01010');
          disc(ctx, ex + Math.sin(time * 2) * 0.05, -ey, 0.05 * e.open, '#000');
          glow(ctx, ex, -ey, 0.6, [255, 60, 40], 0.3 * e.open);
        } else stroke(ctx, [ex - 0.32, -ey, ex + 0.32, -ey], 0.04, C([30, 5, 8]));
      });
    }
    ctx.restore();
    // Tendrils are drawn in true 3D between their base and tip.
    if (this.stage === 'heart' || this.stage === 'core') {
      for (const t of this.tendrils) {
        if (!t.base) continue;
        const b = r.point(...t.base), tip = r.point(t.tx, t.ty, t.tz);
        if (!b || !tip) continue;
        const col = C([150, 30, 50], t.state === 'wind' ? 0.6 : 0);
        ctx.strokeStyle = col; ctx.lineCap = 'round';
        const mx = (b.x + tip.x) / 2 + t.side * 60, my = Math.min(b.y, tip.y) - 80;
        for (const [wd, al] of [[0.5, 1], [0.3, 1]]) {
          ctx.lineWidth = Math.max(4, wd * (b.s + tip.s) * 0.5 * al);
          ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.quadraticCurveTo(mx, my, tip.x, tip.y); ctx.stroke();
        }
        disc(ctx, tip.x, tip.y, Math.max(6, 0.32 * tip.s), C([190, 50, 70], t.state === 'wind' ? 0.8 : 0.2));
      }
    }
  }
}
