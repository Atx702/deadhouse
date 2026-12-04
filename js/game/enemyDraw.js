// Procedural enemy art. Drawn as camera-facing figures in meter units (y up = negative).
import { clamp } from '../engine/math.js';

const SKIN = [118, 130, 104], SKIN2 = [150, 140, 120], PANTS = [46, 44, 52], SHIRT = [92, 86, 74];
const BLOOD = [96, 8, 10], EYE = [255, 220, 120], IRON = [70, 70, 76], ROBE = [92, 16, 22];

export function drawEnemy(ctx, r, world, e, time) {
  const p = r.point(e.x, e.y + e.riseOffset(), e.z);
  if (!p || p.z > world.pal.fogEnd + 2) return;
  const L = world.light(e.x, e.y + 1.2, e.z);
  const boost = e.flash > 0 ? 2.5 : 0;
  const C = (rgb, b = 0) => world.colorAt(rgb, L, p.z, boost + b);
  ctx.save();
  // Ground shadow.
  const g = r.point(e.x, 0.01, e.z);
  if (g && e.type !== 'wraith') {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(g.x, g.y, e.def.bw * 1.5 * g.s, e.def.bw * 0.35 * g.s, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.translate(p.x, p.y);
  ctx.scale(p.s, p.s);
  if (e.state === 'dying') {
    const k = clamp(e.deathT / 0.55, 0, 1);
    const dir = e.id % 2 ? 1 : -1;
    if (e.type === 'wraith') { ctx.globalAlpha = 1 - k; ctx.scale(1 + k * 0.6, 1 + k * 0.6); }
    else {
      ctx.rotate(dir * k * k * 1.45);
      if (e.deathT > 1.0) ctx.globalAlpha = clamp(1 - (e.deathT - 1.0) / 0.6, 0, 1);
    }
  }
  if (e.gold && e.state !== 'dying') {
    const gr = ctx.createRadialGradient(0, -1, 0.1, 0, -1, 1.3);
    gr.addColorStop(0, 'rgba(255,200,60,0.35)'); gr.addColorStop(1, 'rgba(255,200,60,0)');
    ctx.fillStyle = gr; ctx.fillRect(-1.4, -2.4, 2.8, 2.8);
  }
  ctx.translate(e.lean, 0);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  switch (e.type) {
    case 'rotter': drawRotter(ctx, e, C, time); break;
    case 'crawler': drawCrawler(ctx, e, C, time); break;
    case 'spitter': drawSpitter(ctx, e, C, time); break;
    case 'brute': drawBrute(ctx, e, C, time); break;
    case 'cultist': drawCultist(ctx, e, C, time); break;
    case 'wraith': drawWraith(ctx, e, C, time); break;
    case 'survivor': drawSurvivor(ctx, e, C, time); break;
    default: break;
  }
  ctx.restore();
}

function limb(ctx, x1, y1, x2, y2, w, col) {
  ctx.strokeStyle = col; ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}
function limb3(ctx, x1, y1, x2, y2, x3, y3, w, col) {
  ctx.strokeStyle = col; ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.stroke();
}
function circle(ctx, x, y, rad, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill(); }
function poly(ctx, pts, col) {
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath(); ctx.fill();
}
function eyes(ctx, x, y, sep, rad, col, glow) {
  if (glow) { ctx.shadowColor = col; ctx.shadowBlur = 0.12; }
  circle(ctx, x - sep, y, rad, col); circle(ctx, x + sep, y, rad, col);
  ctx.shadowBlur = 0;
}
function head(ctx, e, x, y, rad, skin, C, jawOpen = 0) {
  if (e.headless) {
    circle(ctx, x, y + rad * 0.9, rad * 0.45, C(BLOOD));
    return;
  }
  circle(ctx, x, y, rad, skin);
  poly(ctx, [x - rad * 0.55, y + rad * 0.3, x + rad * 0.55, y + rad * 0.3, x + rad * 0.4, y + rad * (0.75 + jawOpen), x - rad * 0.4, y + rad * (0.75 + jawOpen)], C([30, 10, 10]));
  eyes(ctx, x, y - rad * 0.15, rad * 0.38, rad * 0.16, 'rgb(255,214,120)', true);
}

function walkPhase(e, rate) { return e.state === 'advance' ? Math.sin(e.anim * rate) : Math.sin(e.anim * 1.3) * 0.15; }

function drawRotter(ctx, e, C, time) {
  const w = walkPhase(e, 5.5);
  const wind = e.state === 'windup' ? 1 - e.windupT / e.windupMax : 0;
  const pants = C(PANTS), shirt = C(SHIRT), skin = C(SKIN);
  limb(ctx, -0.09, -0.9, -0.09 + w * 0.16, 0, 0.12, pants);
  limb(ctx, 0.09, -0.9, 0.09 - w * 0.16, 0, 0.12, pants);
  const sway = Math.sin(e.anim * 2.7) * 0.04;
  poly(ctx, [-0.17, -0.88, 0.17, -0.88, 0.25 + sway, -1.46, -0.25 + sway, -1.46], shirt);
  poly(ctx, [-0.05, -1.0, 0.13, -1.05, 0.08, -1.3, -0.1, -1.22], C(BLOOD));
  const raise = wind * 0.7;
  limb3(ctx, -0.22 + sway, -1.42, -0.36, -1.2 - raise * 0.6 + w * 0.05, -0.3, -1.05 - raise + w * 0.05, 0.09, skin);
  limb3(ctx, 0.22 + sway, -1.42, 0.36, -1.22 - raise * 0.6 - w * 0.05, 0.31, -1.08 - raise - w * 0.05, 0.09, skin);
  head(ctx, e, sway * 1.5, -1.62, 0.14, skin, C, wind * 0.4);
}

function drawBrute(ctx, e, C, time) {
  const w = walkPhase(e, 3.6);
  const wind = e.state === 'windup' ? 1 - e.windupT / e.windupMax : 0;
  const skin = C([132, 120, 104]), iron = C(IRON, 0.2), pants = C([40, 36, 34]);
  limb(ctx, -0.2, -1.1, -0.22 + w * 0.12, 0, 0.26, pants);
  limb(ctx, 0.2, -1.1, 0.22 - w * 0.12, 0, 0.26, pants);
  poly(ctx, [-0.36, -1.05, 0.36, -1.05, 0.6, -1.95, -0.6, -1.95], skin);
  poly(ctx, [-0.32, -1.25, 0.32, -1.25, 0.44, -1.85, -0.44, -1.85], iron);
  for (const y of [-1.4, -1.6]) limb(ctx, -0.36, y, 0.36, y, 0.03, C([30, 30, 34]));
  const raise = wind * 1.0;
  limb3(ctx, -0.55, -1.9, -0.8, -1.4 - raise * 0.6, -0.7, -0.95 - raise * 1.3, 0.2, skin);
  limb3(ctx, 0.55, -1.9, 0.8, -1.4 - raise * 0.6, 0.7, -0.95 - raise * 1.3, 0.2, skin);
  circle(ctx, -0.7, -0.92 - raise * 1.3, 0.14, skin); circle(ctx, 0.7, -0.92 - raise * 1.3, 0.14, skin);
  if (!e.headless) {
    circle(ctx, 0, -2.18, 0.17, skin);
    poly(ctx, [-0.17, -2.26, 0.17, -2.26, 0.15, -2.06, -0.15, -2.06], iron);
    limb(ctx, -0.1, -2.18, 0.1, -2.18, 0.03, 'rgb(255,90,40)');
  } else circle(ctx, 0, -2.0, 0.1, C(BLOOD));
}

function drawCrawler(ctx, e, C, time) {
  const w = Math.sin(e.anim * 14) * (e.state === 'advance' ? 1 : 0.2);
  const skin = C([140, 120, 112]);
  const wind = e.state === 'windup' ? 1 - e.windupT / e.windupMax : 0;
  const lift = wind * 0.12;
  for (const s of [-1, 1]) {
    limb3(ctx, s * 0.2, -0.3 - lift, s * 0.48, -0.42 + w * s * 0.06, s * 0.6, 0, 0.06, skin);
    limb3(ctx, s * 0.12, -0.28 - lift, s * 0.36, -0.2, s * 0.44, 0, 0.06, skin);
  }
  ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(0, -0.32 - lift, 0.34, 0.15, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = -2; i <= 2; i++) circle(ctx, i * 0.09, -0.44 - lift, 0.025, C([170, 150, 140]));
  if (!e.headless) {
    circle(ctx, 0, -0.48 - lift, 0.15, skin);
    poly(ctx, [-0.1, -0.44 - lift, 0.1, -0.44 - lift, 0.07, -0.33 - lift + wind * 0.05, -0.07, -0.33 - lift + wind * 0.05], C([40, 6, 8]));
    eyes(ctx, 0, -0.53 - lift, 0.06, 0.025, 'rgb(255,60,40)', true);
  }
}

function drawSpitter(ctx, e, C, time) {
  const w = walkPhase(e, 4);
  const wind = e.state === 'windup' ? 1 - e.windupT / e.windupMax : 0;
  const skin = C([120, 128, 92]), pants = C([50, 46, 40]);
  limb(ctx, -0.12, -0.85, -0.12 + w * 0.12, 0, 0.14, pants);
  limb(ctx, 0.12, -0.85, 0.12 - w * 0.12, 0, 0.14, pants);
  ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(0, -1.18, 0.34, 0.4, 0, 0, Math.PI * 2); ctx.fill();
  const sac = 0.16 + wind * 0.12 + Math.sin(time * 6) * 0.01;
  ctx.shadowColor = 'rgb(150,255,60)'; ctx.shadowBlur = 0.2 + wind * 0.3;
  circle(ctx, 0.02, -1.5, sac, C([120, 200, 40], 0.6 + wind * 1.5));
  ctx.shadowBlur = 0;
  limb3(ctx, -0.3, -1.4, -0.42, -1.1, -0.34, -0.85, 0.08, skin);
  limb3(ctx, 0.3, -1.4, 0.42, -1.1, 0.34, -0.85, 0.08, skin);
  head(ctx, e, 0, -1.76, 0.15, skin, C, wind * 0.6);
}

function drawCultist(ctx, e, C, time) {
  const crouch = e.popOffset();
  const robe = C(ROBE), dark = C([30, 8, 10]);
  const wind = e.state === 'windup' ? 1 - e.windupT / e.windupMax : 0;
  ctx.save();
  ctx.translate(0, crouch);
  poly(ctx, [-0.16, -1.48, 0.16, -1.48, 0.32, 0, -0.32, 0], robe);
  limb(ctx, 0, -1.4, 0, -0.2, 0.04, dark);
  if (!e.headless) {
    poly(ctx, [-0.17, -1.5, 0, -1.92, 0.17, -1.5], robe);
    circle(ctx, 0, -1.62, 0.12, dark);
    eyes(ctx, 0, -1.64, 0.045, 0.018, 'rgb(255,200,140)', true);
  }
  // Crossbow, raised during wind-up.
  const ay = -1.25 - wind * 0.3;
  limb(ctx, -0.2, -1.42, -0.05, ay, 0.07, robe);
  limb(ctx, 0.2, -1.42, 0.05, ay, 0.07, robe);
  limb(ctx, -0.3, ay, 0.3, ay, 0.035, C([60, 44, 30]));
  limb(ctx, 0, ay - 0.05, 0, ay + 0.12, 0.05, C([60, 44, 30]));
  if (wind > 0) circle(ctx, 0, ay, 0.03, 'rgb(255,80,60)');
  ctx.restore();
  // Barricade.
  const wood = C([84, 60, 38]);
  poly(ctx, [-0.55, 0, 0.55, 0, 0.55, -0.95, -0.55, -0.95], wood);
  for (const y of [-0.3, -0.62]) limb(ctx, -0.55, y, 0.55, y, 0.03, C([50, 34, 22]));
  limb(ctx, -0.5, -0.05, 0.5, -0.9, 0.06, C([70, 50, 30]));
}

function drawWraith(ctx, e, C, time) {
  const wind = e.state === 'windup' ? 1 - e.windupT / e.windupMax : 0;
  const a = e.visible || e.state === 'windup' ? 0.85 : 0.12 + Math.random() * 0.08;
  ctx.globalAlpha *= a;
  ctx.globalCompositeOperation = 'lighter';
  const body = C([90, 110, 150], 0.6);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-0.28, 0.2);
  for (let i = 0; i <= 6; i++) {
    const x = -0.28 + i * 0.093;
    ctx.lineTo(x + Math.sin(time * 5 + i) * 0.06, 0.75 + Math.sin(time * 4 + i * 1.7) * 0.12);
  }
  ctx.lineTo(0.28, 0.2);
  ctx.lineTo(0.18, -0.3);
  ctx.lineTo(-0.18, -0.3);
  ctx.closePath();
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  const arm = C([150, 170, 210], 0.4);
  limb3(ctx, -0.2, -0.2, -0.5, 0.0 - wind * 0.4, -0.62, -0.2 - wind * 0.5, 0.05, arm);
  limb3(ctx, 0.2, -0.2, 0.5, 0.0 - wind * 0.4, 0.62, -0.2 - wind * 0.5, 0.05, arm);
  circle(ctx, 0, -0.42, 0.19, C([200, 210, 225], 0.5));
  circle(ctx, -0.07, -0.45, 0.05, '#000'); circle(ctx, 0.07, -0.45, 0.05, '#000');
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(0, -0.31, 0.05, 0.03 + wind * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  if (wind > 0) { ctx.globalCompositeOperation = 'lighter'; circle(ctx, 0, -0.31, 0.06 + wind * 0.25, `rgba(120,170,255,${0.3 * wind})`); ctx.globalCompositeOperation = 'source-over'; }
}

function drawSurvivor(ctx, e, C, time) {
  const w = Math.sin(e.anim * 11);
  const coat = C([200, 200, 196]), pants = C([40, 46, 70]), skin = C([196, 156, 124]);
  limb(ctx, -0.08, -0.9, -0.08 + w * 0.25, 0, 0.11, pants);
  limb(ctx, 0.08, -0.9, 0.08 - w * 0.25, 0, 0.11, pants);
  poly(ctx, [-0.2, -0.8, 0.2, -0.8, 0.22, -1.46, -0.22, -1.46], coat);
  limb3(ctx, -0.2, -1.42, -0.36, -1.62, -0.3, -1.86, 0.08, coat);
  limb3(ctx, 0.2, -1.42, 0.36, -1.62, 0.3, -1.86, 0.08, coat);
  circle(ctx, 0, -1.62, 0.13, skin);
  poly(ctx, [-0.14, -1.66, 0.14, -1.66, 0.12, -1.78, -0.12, -1.78], C([60, 40, 26]));
  ctx.fillStyle = 'rgba(80,200,255,0.9)';
  ctx.font = 'bold 0.16px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('DON\'T SHOOT', 0, -2.05);
}
