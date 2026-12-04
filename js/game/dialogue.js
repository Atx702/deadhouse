// Cutscene dialogue (typewriter boxes with portraits) and in-combat radio chatter.
import { clamp } from '../engine/math.js';

const FONT = 'Georgia, "Times New Roman", serif';

export const CAST = {
  IRIS:   { name: 'Iris Calder', side: 'left', col: '#d9b87a' },
  TEO:    { name: 'Teo Brandt (radio)', side: 'left', col: '#8fc4e8' },
  ELENA:  { name: 'Dr. Elena Marsh', side: 'left', col: '#e89a7a' },
  VALE:   { name: 'Augustin Vale', side: 'right', col: '#c08aff' },
  HOLLIS: { name: 'Hollis Barrow', side: 'right', col: '#e0a050' },
  MATRON: { name: 'The Matron', side: 'right', col: '#b8d8b0' },
  CHOIR:  { name: 'The Choir', side: 'right', col: '#f0e0b0' },
  NOTE:   { name: 'Torn Journal Page', side: 'left', col: '#c8b898' },
};

// ---- Portraits ----------------------------------------------------------------
export function drawPortrait(ctx, who, x, y, w, h, t = 0) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const bg = ctx.createLinearGradient(x, y, x, y + h);
  bg.addColorStop(0, '#1c1714'); bg.addColorStop(1, '#0a0807');
  ctx.fillStyle = bg; ctx.fillRect(x, y, w, h);
  ctx.translate(x + w / 2, y + h);
  ctx.scale(w / 120, h / 140);
  const P = PORTRAITS[who];
  if (P) P(ctx, t);
  ctx.restore();
  ctx.strokeStyle = '#6b5434'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
}

function ell(ctx, x, y, rx, ry, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); }
function shape(ctx, pts, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fill(); }
function eyesP(ctx, y, sep, col, rad = 3.2) { ell(ctx, -sep, y, rad, rad * 0.8, col); ell(ctx, sep, y, rad, rad * 0.8, col); }

const PORTRAITS = {
  IRIS(ctx) {
    shape(ctx, [-56, 0, 56, 0, 46, -44, -46, -44], '#3e4630');
    shape(ctx, [-14, -44, 14, -44, 10, -60, -10, -60], '#a7765a');
    ell(ctx, 0, -84, 27, 33, '#b98262');
    shape(ctx, [-30, -88, -26, -118, 0, -124, 28, -116, 31, -86, 22, -104, -4, -108, -22, -100], '#231a14');
    eyesP(ctx, -86, 10, '#2a1a10');
    ctx.strokeStyle = '#8a4a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(14, -96); ctx.lineTo(19, -78); ctx.stroke();
    ctx.strokeStyle = '#6a3a2c'; ctx.beginPath(); ctx.moveTo(-8, -66); ctx.lineTo(8, -66); ctx.stroke();
    shape(ctx, [-46, -44, -20, -44, -30, 0, -52, 0], '#2e3424');
  },
  TEO(ctx) {
    shape(ctx, [-56, 0, 56, 0, 48, -42, -48, -42], '#2c3a4a');
    ell(ctx, 0, -82, 28, 34, '#c99a78');
    shape(ctx, [-26, -70, 26, -70, 20, -52, -20, -52], '#4a3424');
    shape(ctx, [-28, -96, -24, -120, 24, -120, 28, -96, 18, -110, -18, -110], '#3a2a1c');
    ctx.strokeStyle = '#222'; ctx.lineWidth = 2.5;
    ctx.strokeRect(-20, -92, 15, 10); ctx.strokeRect(5, -92, 15, 10);
    ctx.beginPath(); ctx.moveTo(-5, -88); ctx.lineTo(5, -88); ctx.stroke();
    ctx.strokeStyle = '#111'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, -86, 33, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ell(ctx, -32, -82, 6, 9, '#222'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-32, -74); ctx.quadraticCurveTo(-26, -58, -8, -60); ctx.stroke();
  },
  ELENA(ctx) {
    shape(ctx, [-56, 0, 56, 0, 44, -44, -44, -44], '#ddd8cc');
    shape(ctx, [-10, -44, 10, -44, 0, -20], '#4a5a6a');
    ell(ctx, 0, -84, 26, 32, '#e0b496');
    ell(ctx, 0, -114, 28, 16, '#a8442a'); ell(ctx, 16, -122, 12, 11, '#a8442a');
    shape(ctx, [-28, -110, -30, -76, -24, -96], '#a8442a');
    eyesP(ctx, -86, 10, '#3a5a3a');
    ctx.strokeStyle = '#7a4a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-6, -67); ctx.lineTo(6, -67); ctx.stroke();
    ctx.fillStyle = 'rgba(120,0,0,0.6)'; ctx.fillRect(-20, -76, 6, 3);
  },
  VALE(ctx, t) {
    shape(ctx, [-56, 0, 56, 0, 40, -48, -40, -48], '#141216');
    shape(ctx, [-30, -48, 30, -48, 20, -66, 0, -54, -20, -66], '#1e1a22');
    ell(ctx, 0, -86, 23, 35, '#d8d0c8');
    shape(ctx, [-26, -98, -20, -126, 12, -128, 28, -110, 26, -92, 12, -116, -12, -114], '#e8e8ea');
    const glow = 0.6 + Math.sin(t * 3) * 0.3;
    eyesP(ctx, -90, 9, `rgba(200,80,255,${glow})`, 3.5);
    ctx.strokeStyle = '#6a5a60'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-8, -64); ctx.quadraticCurveTo(0, -60, 8, -64); ctx.stroke();
  },
  HOLLIS(ctx) {
    shape(ctx, [-60, 0, 60, 0, 50, -46, -50, -46], '#2a2e24');
    ell(ctx, 0, -84, 30, 34, '#9a8462');
    ctx.strokeStyle = '#4a3828'; ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 7, -70); ctx.lineTo(i * 7, -62); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-16, -66); ctx.lineTo(16, -66); ctx.stroke();
    eyesP(ctx, -88, 11, '#ffb040', 4);
    ell(ctx, 0, -114, 58, 9, '#2a221a');
    shape(ctx, [-24, -114, 24, -114, 20, -138, -20, -138], '#2a221a');
  },
  MATRON(ctx) {
    shape(ctx, [-56, 0, 56, 0, 40, -44, -40, -44], '#788274');
    ell(ctx, 0, -84, 24, 34, '#d2c8b8');
    shape(ctx, [-26, -106, 26, -106, 20, -126, -20, -126], '#eeeee6');
    shape(ctx, [-5, -122, 5, -122, 5, -112, -5, -112], '#a02020');
    ell(ctx, -9, -88, 6, 7, '#000'); ell(ctx, 9, -88, 6, 7, '#000');
    ell(ctx, -9, -88, 2, 2, '#ff4030'); ell(ctx, 9, -88, 2, 2, '#ff4030');
    ell(ctx, 0, -66, 7, 4, '#200');
  },
  CHOIR(ctx, t) {
    for (const [dx, s] of [[-34, 0.7], [34, 0.7], [0, 1]]) {
      ctx.save(); ctx.translate(dx, -70 - (s < 1 ? 10 : 0)); ctx.scale(s, s);
      ell(ctx, 0, 0, 24, 32, '#e6e0d2');
      ell(ctx, -9, -4, 6, 6, '#050505'); ell(ctx, 9, -4, 6, 6, '#050505');
      ell(ctx, 0, 16, 6, 4 + Math.abs(Math.sin(t * 4 + dx)) * 4, '#ffd890');
      ctx.restore();
    }
  },
  NOTE(ctx) {
    ctx.save(); ctx.rotate(-0.08);
    shape(ctx, [-44, -10, 44, -16, 40, -128, -40, -122], '#cbbd98');
    ctx.strokeStyle = 'rgba(60,40,20,0.6)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(-34, -112 + i * 11); ctx.lineTo(30 - (i % 3) * 8, -114 + i * 11); ctx.stroke(); }
    ctx.fillStyle = 'rgba(110,10,10,0.5)'; ctx.beginPath(); ctx.arc(20, -30, 10, 0, 7); ctx.fill();
    ctx.restore();
  },
};

function wrap(ctx, text, maxW) {
  const words = text.split(' '), lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? cur + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; } else cur = test;
  }
  if (cur) lines.push(cur);
  return lines;
}

// ---- Cutscene dialogue -----------------------------------------------------------------
export class Dialogue {
  constructor(lines, onDone) {
    this.lines = lines; this.i = 0; this.chars = 0; this.onDone = onDone; this.t = 0; this.done = false;
  }
  get line() { return this.lines[this.i]; }

  update(dt, input, audio) {
    this.t += dt;
    if (this.done) return;
    const full = this.line.text.length;
    const before = Math.floor(this.chars);
    this.chars = Math.min(full, this.chars + dt * 52);
    if (Math.floor(this.chars) !== before && Math.floor(this.chars) % 3 === 0) audio.play('tick', { vol: 0.2 });
    if (input.hit('Escape') || input.hit('Tab')) return this.finish();
    if (input.anyConfirm()) {
      if (this.chars < full) this.chars = full;
      else if (this.i < this.lines.length - 1) { this.i++; this.chars = 0; audio.play('ui'); }
      else this.finish();
    }
  }

  finish() { if (this.done) return; this.done = true; this.onDone && this.onDone(); }

  draw(ctx) {
    if (this.done) return;
    const L = this.line, c = CAST[L.who] || CAST.NOTE;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 1280, 56); ctx.fillRect(0, 664, 1280, 56);
    const bx = 120, by = 480, bw = 1040, bh = 160;
    const grd = ctx.createLinearGradient(0, by, 0, by + bh);
    grd.addColorStop(0, 'rgba(24,18,14,0.94)'); grd.addColorStop(1, 'rgba(10,8,6,0.94)');
    ctx.fillStyle = grd; ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#6b5434'; ctx.lineWidth = 2; ctx.strokeRect(bx, by, bw, bh);
    const left = c.side === 'left';
    const px = left ? bx + 14 : bx + bw - 134;
    drawPortrait(ctx, L.who, px, by + 12, 120, 136, this.t);
    const tx = left ? bx + 152 : bx + 24, tw = bw - 180;
    ctx.textAlign = 'left';
    ctx.font = `bold 22px ${FONT}`; ctx.fillStyle = c.col;
    ctx.fillText(c.name, tx, by + 38);
    ctx.font = `20px ${FONT}`; ctx.fillStyle = '#ece2cc';
    const shown = L.text.slice(0, Math.floor(this.chars));
    wrap(ctx, shown, tw).forEach((ln, k) => ctx.fillText(ln, tx, by + 72 + k * 28));
    if (this.chars >= L.text.length && Math.floor(this.t * 2) % 2 === 0) {
      ctx.fillStyle = '#c8a060'; ctx.beginPath();
      ctx.moveTo(bx + bw - (left ? 30 : 160), by + bh - 22); ctx.lineTo(bx + bw - (left ? 18 : 148), by + bh - 22); ctx.lineTo(bx + bw - (left ? 24 : 154), by + bh - 14); ctx.fill();
    }
    ctx.font = `12px ${FONT}`; ctx.fillStyle = '#8a7a5a'; ctx.textAlign = 'right';
    ctx.fillText('CLICK / SPACE to continue   ·   ESC to skip', 1160, 700);
  }
}

// ---- Radio chatter during play ---------------------------------------------------------------
export class Radio {
  constructor() { this.queue = []; this.cur = null; this.t = 0; }
  say(lines) { for (const l of lines) this.queue.push(l); }
  clear() { this.queue.length = 0; this.cur = null; }
  update(dt) {
    if (this.cur) {
      this.t += dt;
      if (this.t > this.cur.dur) this.cur = null;
    }
    if (!this.cur && this.queue.length) {
      const l = this.queue.shift();
      this.cur = { ...l, dur: clamp(l.text.length * 0.055, 2.6, 6.5) };
      this.t = 0;
    }
  }
  draw(ctx) {
    const l = this.cur;
    if (!l) return;
    const c = CAST[l.who] || CAST.NOTE;
    const a = clamp(Math.min(this.t * 5, (l.dur - this.t) * 4), 0, 1);
    ctx.save(); ctx.globalAlpha = a;
    const x = 28, y = 112, w = 470;
    ctx.font = `16px ${FONT}`;
    const lines = wrap(ctx, l.text, w - 96);
    const h = Math.max(84, 40 + lines.length * 21);
    ctx.fillStyle = 'rgba(8,6,4,0.82)'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#5b4630'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, h);
    drawPortrait(ctx, l.who, x + 8, y + 8, 64, 72, this.t);
    ctx.textAlign = 'left'; ctx.font = `bold 14px ${FONT}`; ctx.fillStyle = c.col;
    ctx.fillText(c.name.toUpperCase(), x + 84, y + 24);
    ctx.font = `16px ${FONT}`; ctx.fillStyle = '#e6dcc6';
    lines.forEach((ln, k) => ctx.fillText(ln, x + 84, y + 46 + k * 21));
    ctx.restore();
  }
}
