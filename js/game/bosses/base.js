// Shared boss machinery: parts with weak points, telegraphed attacks, staggers, death sequence.
import { clamp, rand } from '../../engine/math.js';

export class Boss {
  constructor(g, name, title, maxHp) {
    this.name = name;
    this.title = title;
    this.hp = this.maxHp = maxHp;
    this.t = 0;
    this.flash = 0;
    this.defeated = false;
    this.deathT = 0;
    this.dangers = [];      // world points that show danger markers this frame
    this.action = null;     // current attack {name, t, ...}
    this.idleT = 2;
    this.stagger = 0;
    this.stagDmg = 0;
    this.x = 0; this.z = 0; this.y = 0;
    this.phase = 1;
    this.done = false;
  }

  get hpFrac() { return clamp(this.hp / this.maxHp, 0, 1); }

  local(g, dx, dz) { return g.stationLocal(dx, dz); }

  // World point at billboard-local offset (dx meters to camera-right, y meters up).
  wp(g, dx, y) {
    const a = g.anchor.yaw;
    return [this.x + Math.cos(a) * dx, this.y + y, this.z - Math.sin(a) * dx];
  }

  // Converts a screen point into billboard-local meters {lx, ly, depth, s}, or null.
  toLocal(r, sx, sy) {
    const p = r.point(this.x, this.y, this.z);
    if (!p) return null;
    return { lx: (sx - p.x) / p.s, ly: (p.y - sy) / p.s, depth: p.z, s: p.s };
  }

  moveToward(tx, tz, speed, dt) {
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
    if (d < 0.05) return true;
    const s = Math.min(d, speed * dt);
    this.x += (dx / d) * s; this.z += (dz / d) * s;
    return d < 0.1;
  }

  // Screen-space circle test around a world point; returns depth or null.
  hitCircle(r, x, y, z, rad, sx, sy, minPx = 8) {
    const p = r.point(x, y, z);
    if (!p) return null;
    const pr = Math.max(minPx, rad * p.s);
    return (sx - p.x) ** 2 + (sy - p.y) ** 2 <= pr * pr ? p.z : null;
  }

  hitBox(r, x, y0, y1, z, halfW, sx, sy) {
    const p = r.point(x, y0, z);
    if (!p) return null;
    const top = p.y - (y1 - y0) * p.s;
    return sy >= top && sy <= p.y && Math.abs(sx - p.x) <= halfW * p.s ? p.z : null;
  }

  // Generic update wrapper; subclasses implement think(dt, g).
  update(dt, g) {
    this.t += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.dangers.length = 0;
    if (this.defeated) {
      this.deathT += dt;
      if (Math.random() < 0.5) {
        const px = this.x + rand(-1.2, 1.2), py = rand(0.5, this.height ?? 2.5), pz = this.z + rand(-0.5, 0.5);
        g.particles.spawn(this.bleed ?? 'blood', px, py, pz, 6, { speed: 2.5 });
        if (Math.random() < 0.25) g.particles.spawn('fire', px, py, pz, 8, { speed: 2 });
      }
      if (this.deathT > 3.2) this.done = true;
      return;
    }
    if (this.stagger > 0) { this.stagger -= dt; this.action = null; return; }
    this.think(dt, g);
  }

  beginStagger(g, dur, label = 'STAGGERED') {
    this.stagger = dur;
    this.action = null;
    this.stagDmg = 0;
    g.hud.banner(label, [255, 200, 80], 0.9);
    g.audio.play('roar', { vol: 0.6 });
  }

  applyDamage(g, amount) {
    if (this.defeated) return;
    this.hp -= amount;
    this.flash = 0.08;
    g.player.stats.damage += amount;
    if (this.hp <= 0) {
      this.hp = 0;
      this.defeated = true;
      this.action = null;
      g.onBossDefeated(this);
    }
  }

  // Default explosion handling: splash hits whatever part is nearest the blast.
  explosion(g, x, y, z, dmg, radius, direct) {
    if (direct && direct.obj === this) { this.damage(g, dmg, direct.part, 'launcher'); return true; }
    if (Math.hypot(this.x - x, this.z - z) < radius + (this.size ?? 1)) { this.damage(g, dmg * 0.6, 'body', 'launcher'); return true; }
    return false;
  }

  // Light + fog aware color helper for drawing.
  colors(world, r, depth, y = 1.5) {
    const L = world.light(this.x, y, this.z);
    const boost = this.flash > 0 ? 1.6 : 0;
    return (rgb, b = 0) => world.colorAt(rgb, L, depth, boost + b);
  }

  windupFrac() {
    const a = this.action;
    return a && a.wind ? clamp(1 - a.wind / a.windMax, 0, 1) : 0;
  }
}

export function glow(ctx, x, y, rad, rgb, a = 0.6) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
  g.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`);
  g.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  ctx.restore();
}

export function poly(ctx, pts, col) {
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath(); ctx.fill();
}

export function stroke(ctx, pts, w, col) {
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.stroke();
}

export function disc(ctx, x, y, rad, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); }
