// Renders a built level: sky, lit room shells (far-to-near), then each room's sorted objects.
import { clamp, lerp, seeded, shade } from '../engine/math.js';

export class World {
  constructor(rooms, palette) {
    this.rooms = rooms;
    this.pal = palette;
    this.dynLights = [];
    this.flash = 0;        // lightning
    this.time = 0;
    this.activeLights = [];
    this.thunderIn = 6 + Math.random() * 8;
    const rnd = seeded(99);
    this.trees = [];
    for (let i = 0; i < 70; i++) this.trees.push({ a: rnd() * Math.PI * 2, h: 0.05 + rnd() * 0.12, w: 0.03 + rnd() * 0.05 });
  }

  roomAt(x, z) {
    const R = this.rooms;
    for (const r of R) if (z >= r.z0 && z < r.z1) return r.index;
    return z < R[0].z0 ? 0 : R.length - 1;
  }

  addLight(x, y, z, r, i, col, dur) {
    this.dynLights.push({ x, y, z, r, i, col, t: dur, dur, base: i });
  }

  update(dt, audio) {
    this.time += dt;
    for (const r of this.rooms) for (const l of r.lights) {
      const f = l.flicker;
      l.cur = l.base * (1 - f + f * (0.6 + 0.4 * Math.sin(this.time * 9 + l.phase) * Math.sin(this.time * 23 + l.phase * 2)));
      if (f > 0.3 && Math.random() < 0.01) l.cur *= 0.2;
    }
    for (let i = this.dynLights.length - 1; i >= 0; i--) {
      const l = this.dynLights[i];
      l.t -= dt;
      l.cur = l.base * Math.max(0, l.t / l.dur);
      if (l.t <= 0) this.dynLights.splice(i, 1);
    }
    this.flash = Math.max(0, this.flash - dt * 2.5);
    if (this.pal.storm) {
      this.thunderIn -= dt;
      if (this.thunderIn <= 0) {
        this.flash = 1;
        this.thunderIn = 9 + Math.random() * 14;
        setTimeout(() => audio.play('thunder'), 300 + Math.random() * 900);
      }
    }
  }

  light(x, y, z, nx, ny, nz) {
    const a = this.pal.ambient;
    const fl = this.flash * (this.pal.storm ? this.pal.flashAmt ?? 0.5 : 0);
    let r = a[0] + fl * 0.8, g = a[1] + fl * 0.85, b = a[2] + fl;
    for (const l of this.activeLights) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > l.r * l.r) continue;
      const d = Math.sqrt(d2) + 1e-4;
      const fall = 1 - d / l.r;
      let lam = 1;
      if (nx !== undefined) lam = Math.max(0.12, (dx * nx + dy * ny + dz * nz) / d);
      const k = fall * fall * l.cur * lam;
      r += l.col[0] * k; g += l.col[1] * k; b += l.col[2] * k;
    }
    return [r, g, b];
  }

  fogT(depth) {
    const p = this.pal;
    return clamp((depth - p.fogStart) / (p.fogEnd - p.fogStart), 0, 1);
  }

  // Lit, fogged CSS color for an object at world point with brightness boost.
  colorAt(rgb, lightRGB, depth, boost = 0) {
    const f = this.fogT(depth);
    const ex = this.pal.exposure ?? 1.6;
    const r = rgb[0] * (lightRGB[0] * ex + boost), g = rgb[1] * (lightRGB[1] * ex + boost), b = rgb[2] * (lightRGB[2] * ex + boost);
    const fc = this.pal.fog;
    return `rgb(${lerp(Math.min(255, r), fc[0], f) | 0},${lerp(Math.min(255, g), fc[1], f) | 0},${lerp(Math.min(255, b), fc[2], f) | 0})`;
  }

  drawSky(r) {
    const ctx = r.ctx, cam = r.cam, p = this.pal;
    const horizon = r.cy + Math.tan(cam.pitch) * r.f;
    if (!p.sky) { ctx.fillStyle = `rgb(${p.fog.join(',')})`; ctx.fillRect(0, 0, r.w, r.h); return; }
    const fl = this.flash;
    const g = ctx.createLinearGradient(0, horizon - r.h, 0, horizon + 50);
    g.addColorStop(0, shade(p.sky[0], 1 + fl * 2));
    g.addColorStop(1, shade(p.sky[1], 1 + fl * 2));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, r.w, r.h);
    // Moon.
    const ma = 0.35 - cam.yaw;
    const mx = r.cx + Math.tan(((ma + Math.PI) % (Math.PI * 2)) - Math.PI) * r.f;
    if (Math.cos(ma) > 0.3) {
      const my = horizon - r.h * 0.42;
      const mg = ctx.createRadialGradient(mx, my, 10, mx, my, 120);
      mg.addColorStop(0, 'rgba(220,230,255,0.35)'); mg.addColorStop(1, 'rgba(220,230,255,0)');
      ctx.fillStyle = mg; ctx.fillRect(mx - 120, my - 120, 240, 240);
      ctx.fillStyle = '#dfe6f2'; ctx.beginPath(); ctx.arc(mx, my, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(150,160,180,0.5)'; ctx.beginPath(); ctx.arc(mx - 7, my - 5, 6, 0, Math.PI * 2); ctx.arc(mx + 8, my + 7, 4, 0, Math.PI * 2); ctx.fill();
    }
    // Distant treeline silhouettes.
    ctx.fillStyle = shade(p.trees ?? [10, 12, 14], 1 + fl * 1.5);
    ctx.beginPath();
    ctx.moveTo(0, r.h);
    for (const t of this.trees) {
      const a = t.a - cam.yaw;
      const ca = Math.cos(a);
      if (ca < 0.2) continue;
      const x = r.cx + (Math.sin(a) / ca) * r.f;
      const w = t.w * r.f, hh = t.h * r.f;
      ctx.moveTo(x - w, horizon + 4);
      ctx.lineTo(x, horizon - hh);
      ctx.lineTo(x + w, horizon + 4);
    }
    ctx.fill();
    ctx.fillRect(0, horizon, r.w, r.h - horizon);
  }

  render(r, items) {
    const cam = r.cam;
    const ci = this.roomAt(cam.x, cam.z);
    const visible = this.rooms.filter((rm) => rm.index >= ci - 1 && rm.index <= ci + 3);
    this.activeLights = [];
    for (const rm of visible) for (const l of rm.lights) this.activeLights.push(l);
    for (const l of this.dynLights) this.activeLights.push(l);

    this.drawSky(r);
    visible.sort((a, b) => Math.abs(b.index - ci) - Math.abs(a.index - ci) || b.index - a.index);

    // Bucket items by room.
    const buckets = new Map();
    for (const it of items) {
      const ri = it.room ?? this.roomAt(it.x, it.z);
      if (!buckets.has(ri)) buckets.set(ri, []);
      buckets.get(ri).push(it);
    }
    for (const rm of visible) {
      this.drawFaces(r, rm.faces);
      this.drawFaces(r, rm.decals, false);
      const q = buckets.get(rm.index) || [];
      for (const pr of rm.props) {
        const d = r.depth(pr.cx, pr.cy, pr.cz);
        if (d > -pr.radius - 1 && d < this.pal.fogEnd + 4) q.push({ depth: d, prop: pr, draw: (ctx, it) => this.drawProp(r, it.prop) });
      }
      q.sort((a, b) => b.depth - a.depth);
      for (const it of q) it.draw(r.ctx, it);
    }
  }

  drawFaces(r, faces, stroke = true) {
    const cam = r.cam;
    const fogEnd = this.pal.fogEnd + 4;
    for (const f of faces) {
      const n = f.n, c = f.c;
      if ((cam.x - c[0]) * n[0] + (cam.y - c[1]) * n[1] + (cam.z - c[2]) * n[2] <= 0) continue;
      const d = r.depth(c[0], c[1], c[2]);
      if (d < -3.2 || d > fogEnd) continue;
      let col;
      if (f.emissive) {
        const L = this.light(c[0], c[1], c[2], n[0], n[1], n[2]);
        const e = f.emissive;
        const boost = f.window ? this.flash * 2.2 : f.fire ? 0.3 * Math.sin(this.time * 17) : 0;
        col = this.colorAt(f.col, [L[0] * (1 - e) + e, L[1] * (1 - e) + e, L[2] * (1 - e) + e], d * 0.5, boost);
      } else {
        col = this.colorAt(f.col, this.light(c[0], c[1], c[2], n[0], n[1], n[2]), d);
      }
      r.fillWorldPoly(f.v, col, stroke);
    }
  }

  drawProp(r, prop) {
    const cam = r.cam;
    const list = prop.boxes.map((b) => ({ b, d: r.depth((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2) }));
    list.sort((a, b) => b.d - a.d);
    for (const { b, d } of list) {
      const faces = [];
      if (cam.x > b.x1) faces.push([[1, 0, 0], [b.x1, b.y0, b.z0, b.x1, b.y0, b.z1, b.x1, b.y1, b.z1, b.x1, b.y1, b.z0]]);
      if (cam.x < b.x0) faces.push([[-1, 0, 0], [b.x0, b.y0, b.z0, b.x0, b.y0, b.z1, b.x0, b.y1, b.z1, b.x0, b.y1, b.z0]]);
      if (cam.y > b.y1) faces.push([[0, 1, 0], [b.x0, b.y1, b.z0, b.x1, b.y1, b.z0, b.x1, b.y1, b.z1, b.x0, b.y1, b.z1]]);
      if (cam.y < b.y0) faces.push([[0, -1, 0], [b.x0, b.y0, b.z0, b.x1, b.y0, b.z0, b.x1, b.y0, b.z1, b.x0, b.y0, b.z1]]);
      if (cam.z > b.z1) faces.push([[0, 0, 1], [b.x0, b.y0, b.z1, b.x1, b.y0, b.z1, b.x1, b.y1, b.z1, b.x0, b.y1, b.z1]]);
      if (cam.z < b.z0) faces.push([[0, 0, -1], [b.x0, b.y0, b.z0, b.x1, b.y0, b.z0, b.x1, b.y1, b.z0, b.x0, b.y1, b.z0]]);
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, cz = (b.z0 + b.z1) / 2;
      for (const [n, v] of faces) {
        const L = b.emissive ? [1.4, 1.3, 1.1] : this.light(cx + n[0] * 0.5, cy + n[1] * 0.5, cz + n[2] * 0.5, n[0], n[1], n[2]);
        const shadeK = n[1] > 0 ? 1.1 : n[1] < 0 ? 0.6 : n[0] !== 0 ? 0.85 : 1;
        r.fillWorldPoly(v, this.colorAt(b.col, [L[0] * shadeK, L[1] * shadeK, L[2] * shadeK], d));
      }
    }
  }
}
