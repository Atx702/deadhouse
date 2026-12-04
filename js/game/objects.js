// Projectiles (shootable), weapon/health pickups, supply crates and explosive drums.
import { rand, clamp } from '../engine/math.js';

const PROJ = {
  acid:     { col: [140, 230, 50], rad: 0.16, hp: 1, arc: 0.9, trail: 'acid', score: 50 },
  bolt:     { col: [255, 90, 60], rad: 0.2, hp: 1, arc: 0, trail: 'spark', score: 80 },
  fireball: { col: [255, 140, 40], rad: 0.28, hp: 2, arc: 0.4, trail: 'fire', score: 80 },
  skull:    { col: [230, 220, 190], rad: 0.24, hp: 1, arc: 0, trail: 'ghost', score: 80, wobble: 1 },
  scythe:   { col: [200, 200, 210], rad: 0.5, hp: 4, arc: 0.2, trail: 'spark', score: 300, spin: 1 },
  orb:      { col: [200, 60, 255], rad: 0.3, hp: 2, arc: 0, trail: 'ghost', score: 100, wobble: 0.6 },
  spine:    { col: [210, 170, 150], rad: 0.22, hp: 1, arc: 0.3, trail: 'ichor', score: 60 },
};

export class Projectile {
  constructor(g, o) {
    this.kind = o.kind;
    this.def = PROJ[o.kind];
    this.x0 = o.x; this.y0 = o.y; this.z0 = o.z;
    this.x = o.x; this.y = o.y; this.z = o.z;
    this.willHit = o.willHit;
    this.dur = o.dur ?? 1;
    this.t = 0;
    this.hp = o.hp ?? this.def.hp;
    this.src = o.src;
    this.dead = false;
    const a = g.anchor;
    const rx = Math.cos(a.yaw), rz = -Math.sin(a.yaw);
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    if (this.willHit) {
      const h = g.headPos;
      if (h) { this.x1 = h[0]; this.y1 = h[1] - 0.1; this.z1 = h[2]; }
      else { this.x1 = a.x + fx * 0.3; this.y1 = 1.45; this.z1 = a.z + fz * 0.3; }
    } else {
      const side = (Math.random() < 0.5 ? -1 : 1) * rand(0.9, 1.6);
      this.x1 = a.x + rx * side - fx * 2; this.y1 = rand(0.6, 2.4); this.z1 = a.z + rz * side - fz * 2;
    }
  }

  update(dt, g) {
    this.t += dt;
    const k = clamp(this.t / this.dur, 0, 1);
    const d = this.def;
    this.x = this.x0 + (this.x1 - this.x0) * k;
    this.z = this.z0 + (this.z1 - this.z0) * k;
    this.y = this.y0 + (this.y1 - this.y0) * k + Math.sin(k * Math.PI) * d.arc;
    if (d.wobble) { this.x += Math.sin(this.t * 9) * 0.15 * d.wobble; this.y += Math.cos(this.t * 7) * 0.1 * d.wobble; }
    if (Math.random() < 0.6) g.particles.spawn(d.trail, this.x, this.y, this.z, 1, { speed: 0.3 });
    if (k >= 1) {
      this.dead = true;
      if (this.willHit) {
        if (g.hurtPlayer(this.src)) g.splashScreen(this.kind);
        else g.particles.spawn(d.trail, this.x, this.y, this.z, 10, { speed: 2 });
      }
    }
  }

  hitTest(r, sx, sy) {
    const p = r.point(this.x, this.y, this.z);
    if (!p) return null;
    const rad = Math.max(16, this.def.rad * p.s * 1.4);
    return (sx - p.x) ** 2 + (sy - p.y) ** 2 <= rad * rad ? { part: 'proj', depth: p.z } : null;
  }

  damage(g, amount) {
    this.hp -= amount;
    if (this.hp > 0) { g.audio.play('armor', { vol: 0.5 }); return false; }
    this.dead = true;
    g.particles.spawn(this.def.trail, this.x, this.y, this.z, 14, { speed: 2.2 });
    g.particles.spawn('spark', this.x, this.y, this.z, 6, { speed: 3 });
    g.audio.play(this.kind === 'scythe' ? 'armor' : 'splat', { vol: 0.6 });
    g.addScore(this.def.score, this.x, this.y, this.z, 'SHOT DOWN');
    return true;
  }

  draw(ctx, r, world, time) {
    const p = r.point(this.x, this.y, this.z);
    if (!p) return;
    const d = this.def, rad = d.rad * p.s;
    const c = d.col;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad * 2.2);
    g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},0.9)`);
    g.addColorStop(1, `rgba(${c[0]},${c[1]},${c[2]},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(p.x - rad * 2.2, p.y - rad * 2.2, rad * 4.4, rad * 4.4);
    ctx.globalCompositeOperation = 'source-over';
    ctx.translate(p.x, p.y);
    if (this.kind === 'scythe') {
      ctx.rotate(time * 14);
      ctx.strokeStyle = '#ccd'; ctx.lineWidth = rad * 0.18; ctx.beginPath(); ctx.arc(0, 0, rad, 0.2, 2.6); ctx.stroke();
      ctx.strokeStyle = '#5a3a20'; ctx.lineWidth = rad * 0.12; ctx.beginPath(); ctx.moveTo(-rad, 0); ctx.lineTo(rad, 0); ctx.stroke();
    } else if (this.kind === 'bolt') {
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = Math.max(2, rad * 0.25);
      ctx.beginPath(); ctx.moveTo(-rad * 0.2, -rad * 0.2); ctx.lineTo(rad * 0.2, rad * 0.2); ctx.stroke();
      ctx.fillStyle = '#ff5a3c'; ctx.beginPath(); ctx.arc(0, 0, Math.max(2, rad * 0.25), 0, 7); ctx.fill();
    } else if (this.kind === 'skull') {
      ctx.fillStyle = '#e8e0c8'; ctx.beginPath(); ctx.arc(0, 0, rad, 0, 7); ctx.fill();
      ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(-rad * 0.35, -rad * 0.1, rad * 0.25, 0, 7); ctx.arc(rad * 0.35, -rad * 0.1, rad * 0.25, 0, 7); ctx.fill();
      ctx.fillRect(-rad * 0.3, rad * 0.4, rad * 0.6, rad * 0.25);
    } else {
      ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
      ctx.beginPath(); ctx.arc(0, 0, rad, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(-rad * 0.3, -rad * 0.3, rad * 0.3, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
}

// ---- Pickups -------------------------------------------------------------------------
const PICK = {
  shotgun: { label: 'SG', col: [255, 170, 60], name: 'SHOTGUN' },
  smg: { label: 'SMG', col: [90, 200, 255], name: 'SMG' },
  launcher: { label: '40mm', col: [255, 80, 70], name: 'LAUNCHER' },
  med: { label: '+', col: [80, 255, 120], name: 'FIELD KIT' },
  time: { label: '+10s', col: [255, 240, 120], name: 'TIME' },
  salvage: { label: '$', col: [230, 200, 90], name: 'SALVAGE' },
};

export class Pickup {
  constructor(kind, x, y, z) {
    this.kind = kind; this.def = PICK[kind];
    this.x = x; this.y = y; this.z = z; this.t = 0; this.life = 11; this.dead = false;
  }
  update(dt) {
    this.t += dt;
    if (this.y > 1.1) this.y = Math.max(1.1, this.y - dt * 2);
    if (this.t > this.life) this.dead = true;
  }
  hitTest(r, sx, sy) {
    const p = r.point(this.x, this.y + Math.sin(this.t * 3) * 0.08, this.z);
    if (!p) return null;
    const rad = Math.max(22, 0.32 * p.s);
    return (sx - p.x) ** 2 + (sy - p.y) ** 2 <= rad * rad ? { part: 'pickup', depth: p.z - 0.5 } : null;
  }
  draw(ctx, r) {
    if (this.life - this.t < 3 && Math.floor(this.t * 8) % 2) return;
    const p = r.point(this.x, this.y + Math.sin(this.t * 3) * 0.08, this.z);
    if (!p) return;
    const rad = Math.max(14, 0.26 * p.s), c = this.def.col;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rad * 2);
    g.addColorStop(0, `rgba(${c},0.6)`); g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g; ctx.fillRect(-rad * 2, -rad * 2, rad * 4, rad * 4);
    ctx.globalCompositeOperation = 'source-over';
    ctx.scale(Math.cos(this.t * 2.5), 1);
    ctx.fillStyle = 'rgba(10,10,14,0.85)';
    ctx.strokeStyle = `rgb(${c})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, rad, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = `rgb(${c})`;
    ctx.font = `bold ${Math.round(rad * (this.def.label.length > 2 ? 0.55 : 0.9))}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(this.def.label, 0, 1);
    ctx.restore();
  }
}
export const PICKUP_NAMES = Object.fromEntries(Object.entries(PICK).map(([k, v]) => [k, v.name]));

// ---- Breakables -----------------------------------------------------------------------
export class Breakable {
  constructor(kind, x, z, drop) {
    this.kind = kind; // 'crate' | 'drum'
    this.x = x; this.z = z; this.drop = drop;
    this.dead = false;
    const s = kind === 'crate' ? 0.42 : 0.32, h = kind === 'crate' ? 0.84 : 1.0;
    this.box = { x0: x - s, x1: x + s, y0: 0, y1: h, z0: z - s, z1: z + s, col: kind === 'crate' ? [130, 100, 50] : [150, 30, 24] };
    this.prop = { boxes: [this.box], cx: x, cy: h / 2, cz: z, radius: 1 };
    if (kind === 'crate') this.prop.boxes.push({ x0: x - s - 0.01, x1: x + s + 0.01, y0: h * 0.45, y1: h * 0.55, z0: z - s - 0.01, z1: z + s + 0.01, col: [200, 170, 60] });
    else this.prop.boxes.push({ x0: x - s - 0.01, x1: x + s + 0.01, y0: 0.62, y1: 0.72, z0: z - s - 0.01, z1: z + s + 0.01, col: [230, 200, 40] });
  }
  hitTest(r, sx, sy) {
    const b = this.box;
    let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9, dz = 1e9;
    for (const x of [b.x0, b.x1]) for (const y of [b.y0, b.y1]) for (const z of [b.z0, b.z1]) {
      const p = r.point(x, y, z);
      if (!p) return null;
      minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x); miny = Math.min(miny, p.y); maxy = Math.max(maxy, p.y); dz = Math.min(dz, p.z);
    }
    return sx >= minx && sx <= maxx && sy >= miny && sy <= maxy ? { part: this.kind, depth: dz } : null;
  }
}
