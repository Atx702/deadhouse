// Heads-up display: crosshair, danger markers, health, ammo, timer, banners, score pops, screen FX.
import { clamp, fmtTime, rand } from '../engine/math.js';
import { WEAPONS, WEAPON_ORDER } from './player.js';

const FONT = 'Georgia, "Times New Roman", serif';
const MONO = '"Courier New", monospace';

export class HUD {
  constructor() {
    this.banners = [];
    this.toasts = [];
    this.pops = [];
    this.hit = 0; this.hitHead = false;
    this.reloadFlash = 0;
    this.recoilRing = 0;
    this.splats = [];
    this.time = 0;
  }

  banner(text, col = [255, 255, 255], dur = 1.4, sub = '') { this.banners.push({ text, col, dur, t: 0, sub }); }
  toast(text, col = [255, 255, 255]) { this.toasts.push({ text, col, t: 0 }); if (this.toasts.length > 4) this.toasts.shift(); }
  pop(text, x, y, z, col = [255, 230, 140]) { this.pops.push({ text, x, y, z, t: 0, col }); }
  hitMarker(head) { this.hit = 0.16; this.hitHead = head; }
  flashReload() { this.reloadFlash = 1.2; }
  shotFired() { this.recoilRing = 1; }
  splash(kind) {
    const col = kind === 'acid' ? [120, 220, 40] : kind === 'orb' ? [170, 60, 230] : kind === 'fireball' ? [255, 120, 30] : [140, 0, 0];
    for (let i = 0; i < 7; i++) this.splats.push({ x: rand(100, 1180), y: rand(80, 640), r: rand(30, 90), col, t: 0, drip: rand(40, 140) });
  }

  update(dt) {
    this.time += dt;
    this.hit = Math.max(0, this.hit - dt);
    this.reloadFlash = Math.max(0, this.reloadFlash - dt);
    this.recoilRing = Math.max(0, this.recoilRing - dt * 6);
    for (const b of this.banners) b.t += dt;
    this.banners = this.banners.filter((b) => b.t < b.dur);
    for (const t of this.toasts) t.t += dt;
    this.toasts = this.toasts.filter((t) => t.t < 2.2);
    for (const p of this.pops) p.t += dt;
    this.pops = this.pops.filter((p) => p.t < 1.2);
    for (const s of this.splats) s.t += dt;
    this.splats = this.splats.filter((s) => s.t < 2.2);
  }

  clearFx() { this.splats.length = 0; this.pops.length = 0; this.banners.length = 0; }

  draw(ctx, g) {
    const W = 1280, H = 720, p = g.player;
    const vr = g.inVR;  // in VR, danger rings and hurt flashes are drawn in 3D by the view
    if (!vr) this.drawScreenFx(ctx, g);
    // Danger markers.
    if (!vr) for (const d of g.dangerPoints()) this.drawDanger(ctx, g.r, d);
    // Score pops.
    if (!vr) for (const pp of this.pops) {
      const s = g.r.point(pp.x, pp.y + pp.t * 0.6, pp.z);
      if (!s) continue;
      ctx.globalAlpha = 1 - pp.t / 1.2;
      ctx.font = `bold 18px ${FONT}`; ctx.textAlign = 'center';
      ctx.fillStyle = '#000'; ctx.fillText(pp.text, s.x + 2, s.y + 2);
      ctx.fillStyle = `rgb(${pp.col})`; ctx.fillText(pp.text, s.x, s.y);
      ctx.globalAlpha = 1;
    }
    // Top bar: score, timer, area.
    ctx.textAlign = 'left'; ctx.font = `bold 15px ${FONT}`; ctx.fillStyle = '#b9a98a';
    ctx.fillText('SCORE', 28, 34);
    ctx.font = `bold 30px ${MONO}`; ctx.fillStyle = '#f3e9d2';
    ctx.fillText(String(Math.floor(g.score)).padStart(8, '0'), 28, 66);
    if (g.combo > 1) { ctx.font = `bold 16px ${FONT}`; ctx.fillStyle = '#ffcc55'; ctx.fillText(`CHAIN x${g.combo}`, 30, 90); }

    if (g.showTimer) {
      const low = g.timer < 6;
      const pulse = low ? 1 + Math.sin(this.time * 14) * 0.06 : 1;
      ctx.save(); ctx.translate(W / 2, 52); ctx.scale(pulse, pulse);
      ctx.textAlign = 'center';
      ctx.font = `bold 14px ${FONT}`; ctx.fillStyle = low ? '#ff6a5a' : '#b9a98a'; ctx.fillText('TIME', 0, -26);
      ctx.font = `bold 44px ${MONO}`;
      ctx.fillStyle = '#000'; ctx.fillText(fmtTime(g.timer), 2, 16);
      ctx.fillStyle = low ? '#ff3b2f' : '#f6efe0'; ctx.fillText(fmtTime(g.timer), 0, 14);
      ctx.restore();
    }
    ctx.textAlign = 'right'; ctx.font = `bold 15px ${FONT}`; ctx.fillStyle = '#b9a98a';
    ctx.fillText(g.chapter.title.toUpperCase(), W - 28, 34);
    ctx.font = `italic 18px ${FONT}`; ctx.fillStyle = '#e8dcc2';
    ctx.fillText(g.areaLabel(), W - 28, 58);

    if (g.boss && !g.boss.done) this.drawBossBar(ctx, g.boss);
    this.drawHealth(ctx, p);
    this.drawAmmo(ctx, p);

    // Reload / cover prompts.
    const empty = p.ammo.mag === 0;
    if (g.inCombat && empty && !p.covered && (Math.floor(this.time * 4) % 2 === 0 || this.reloadFlash > 0)) {
      this.centerText(ctx, 'RELOAD — TAKE COVER', H - 150, 28, '#ff4a3a');
    }
    if (p.covered && g.inCombat) {
      const cap = p.magSize(p.current);
      const txt = p.ammo.mag < cap ? 'RELOADING…' : 'IN COVER';
      this.centerText(ctx, txt, H - 150, 22, '#9fd0ff');
    }

    // Banners.
    for (const b of this.banners) {
      const k = b.t / b.dur;
      const a = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1;
      const sc = 1 + (1 - Math.min(1, b.t * 6)) * 0.6;
      ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, H * 0.36); ctx.scale(sc, sc);
      ctx.textAlign = 'center'; ctx.font = `bold 64px ${FONT}`;
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillText(b.text, 4, 4);
      ctx.fillStyle = `rgb(${b.col})`; ctx.fillText(b.text, 0, 0);
      if (b.sub) { ctx.font = `italic 24px ${FONT}`; ctx.fillStyle = '#e8dcc2'; ctx.fillText(b.sub, 0, 40); }
      ctx.restore();
    }
    // Toasts.
    this.toasts.forEach((t, i) => {
      ctx.globalAlpha = clamp(2.2 - t.t, 0, 1);
      this.centerText(ctx, t.text, H - 200 - i * 28, 20, `rgb(${t.col})`);
      ctx.globalAlpha = 1;
    });
    if (g.input.hasTouch && !vr) this.drawTouchCover(ctx, p);
    if (!vr) this.drawCrosshair(ctx, g);
  }

  centerText(ctx, text, y, size, col) {
    ctx.textAlign = 'center'; ctx.font = `bold ${size}px ${FONT}`;
    ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillText(text, 640 + 2, y + 2);
    ctx.fillStyle = col; ctx.fillText(text, 640, y);
  }

  drawDanger(ctx, r, d) {
    const s = r.point(d[0], d[1], d[2]);
    if (!s) return;
    const t = this.time;
    const rad = clamp(0.55 * s.s, 34, 120) * (1 + Math.sin(t * 18) * 0.08);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.strokeStyle = 'rgba(255,40,30,0.95)'; ctx.lineWidth = 4;
    ctx.shadowColor = '#ff2010'; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.stroke();
    ctx.rotate(t * 3);
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(rad * 0.55, 0); ctx.lineTo(rad * 0.85, -rad * 0.12); ctx.lineTo(rad * 0.85, rad * 0.12); ctx.closePath();
      ctx.fillStyle = 'rgba(255,60,40,0.95)'; ctx.fill();
    }
    ctx.restore();
  }

  drawBossBar(ctx, b) {
    const x = 340, y = 92, w = 600, h = 14;
    ctx.textAlign = 'center';
    ctx.font = `bold 20px ${FONT}`; ctx.fillStyle = '#f1dfc0';
    ctx.fillText(b.name, 640, y - 10);
    ctx.font = `italic 13px ${FONT}`; ctx.fillStyle = '#a99777';
    ctx.fillText(b.title, 640, y + h + 18);
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    const f = b.hpFrac;
    const grd = ctx.createLinearGradient(x, 0, x + w, 0);
    grd.addColorStop(0, '#5a0a10'); grd.addColorStop(1, '#d22a2a');
    ctx.fillStyle = grd; ctx.fillRect(x, y, w * f, h);
    ctx.strokeStyle = '#8a6b3a'; ctx.lineWidth = 2; ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);
  }

  drawHealth(ctx, p) {
    const x0 = 30, y0 = 660;
    ctx.textAlign = 'left'; ctx.font = `bold 14px ${FONT}`; ctx.fillStyle = '#b9a98a';
    ctx.fillText('VITALITY', x0, y0 - 34);
    for (let i = 0; i < p.maxHp; i++) {
      const full = i < p.hp;
      const x = x0 + i * 40 + 14, y = y0;
      const beat = full && p.hp <= 2 ? 1 + Math.sin(this.time * 9) * 0.1 : 1;
      ctx.save(); ctx.translate(x, y); ctx.scale(beat, beat);
      ctx.beginPath();
      ctx.moveTo(0, 10); ctx.bezierCurveTo(-18, -2, -10, -18, 0, -8); ctx.bezierCurveTo(10, -18, 18, -2, 0, 10);
      ctx.fillStyle = full ? '#c4141e' : 'rgba(60,20,20,0.6)'; ctx.fill();
      ctx.strokeStyle = full ? '#ff7a6a' : '#5a3a30'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }
  }

  drawAmmo(ctx, p) {
    const W = 1280, w = p.weapon, a = p.ammo, cap = p.magSize(p.current);
    ctx.textAlign = 'right';
    ctx.font = `bold 20px ${FONT}`; ctx.fillStyle = '#f1dfc0';
    ctx.fillText(w.name.toUpperCase(), W - 30, 610);
    // Rounds as shells.
    const perRow = Math.min(cap, 16), sw = p.current === 'shotgun' ? 12 : p.current === 'launcher' ? 16 : 7;
    for (let i = 0; i < cap; i++) {
      const row = Math.floor(i / perRow), col = i % perRow;
      const x = W - 36 - col * (sw + 4), y = 624 + row * 24;
      ctx.fillStyle = i < a.mag ? (p.current === 'shotgun' ? '#c43a2a' : p.current === 'launcher' ? '#7a8a3a' : '#d8b85a') : 'rgba(80,70,60,0.5)';
      ctx.fillRect(x - sw, y, sw, 18);
      if (i < a.mag) { ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x - sw, y, 2, 18); }
    }
    ctx.font = `bold 16px ${MONO}`; ctx.fillStyle = '#e8dcc2';
    const res = a.reserve === Infinity ? '∞' : a.reserve;
    ctx.fillText(`${a.mag} / ${res}`, W - 30, 590);
    // Owned weapons.
    let x = W - 30;
    ctx.font = `bold 12px ${FONT}`;
    for (const id of [...WEAPON_ORDER].reverse()) {
      if (!p.has(id)) continue;
      const label = `${WEAPON_ORDER.indexOf(id) + 1} ${WEAPONS[id].short}`;
      const tw = ctx.measureText(label).width + 14;
      ctx.fillStyle = id === p.current ? 'rgba(200,160,80,0.85)' : 'rgba(0,0,0,0.55)';
      ctx.fillRect(x - tw, 548, tw, 20);
      ctx.fillStyle = id === p.current ? '#1a120a' : '#c8b898';
      ctx.fillText(label, x - 7, 563);
      x -= tw + 6;
    }
  }

  drawTouchCover(ctx, p) {
    ctx.beginPath(); ctx.arc(110, 610, 80, 0, Math.PI * 2);
    ctx.fillStyle = p.wantCover ? 'rgba(120,180,255,0.35)' : 'rgba(255,255,255,0.12)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `bold 18px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('COVER', 110, 616);
  }

  drawCrosshair(ctx, g) {
    const { x, y } = g.input, p = g.player;
    const exposed = !p.covered;
    const r = 16 + this.recoilRing * 8 + (p.weapon.spread || 0) * 0.35;
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = exposed ? 'rgba(255,255,255,0.9)' : 'rgba(150,180,220,0.5)';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(r - 6, 0); ctx.lineTo(r + 7, 0); ctx.stroke();
    }
    ctx.fillStyle = '#ff3a2a'; ctx.beginPath(); ctx.arc(0, 0, 2, 0, Math.PI * 2); ctx.fill();
    if (this.hit > 0) {
      ctx.strokeStyle = this.hitHead ? '#ffd24a' : '#fff'; ctx.lineWidth = 3;
      const k = 8 + (0.16 - this.hit) * 40;
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { ctx.beginPath(); ctx.moveTo(a * k * 0.5, b * k * 0.5); ctx.lineTo(a * k, b * k); ctx.stroke(); }
    }
    ctx.restore();
  }

  drawScreenFx(ctx, g) {
    const p = g.player;
    for (const s of this.splats) {
      const a = clamp(1 - s.t / 2.2, 0, 1) * 0.55;
      ctx.fillStyle = `rgba(${s.col},${a})`;
      ctx.beginPath(); ctx.arc(s.x, s.y + s.t * 10, s.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(s.x - 5, s.y, 10, s.drip * Math.min(1, s.t * 1.5));
    }
    const low = p.hp <= 1 ? 0.35 + Math.sin(this.time * 6) * 0.12 : 0;
    const hurt = p.hurtFlash / 0.6;
    if (hurt > 0 || low > 0) {
      const a = Math.max(hurt * 0.75, low);
      const gr = ctx.createRadialGradient(640, 360, 200, 640, 360, 760);
      gr.addColorStop(0, 'rgba(120,0,0,0)'); gr.addColorStop(1, `rgba(150,0,0,${a})`);
      ctx.fillStyle = gr; ctx.fillRect(0, 0, 1280, 720);
    }
  }
}
