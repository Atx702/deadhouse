// Shooting: pellet spread, depth-ordered hit resolution, explosions and impact effects.
import { rand } from '../engine/math.js';
import { Pickup } from './objects.js';

export function tryFire(g) {
  const p = g.player, inp = g.input, w = p.weapon;
  const trigger = w.auto ? inp.down : inp.clicked;
  if (!trigger) return;
  if (p.covered || p.coverT > 0.35) return;
  if (p.ammo.mag <= 0) {
    if (inp.clicked) { g.audio.play('empty'); g.hud.flashReload(); }
    return;
  }
  if (p.fireCD > 0) return;
  p.consumeShot();
  g.audio.play(w.sound);
  g.shake(w.shake);
  const cam = g.cam;
  g.world.addLight(cam.x + Math.sin(cam.yaw) * 0.8, cam.y, cam.z + Math.cos(cam.yaw) * 0.8, 7, 1.6 * w.flash, [1, 0.75, 0.4], 0.07);
  let anyHit = false;
  for (let i = 0; i < w.pellets; i++) {
    const aim = g.aim || inp;
    let sx = aim.x, sy = aim.y;
    if (w.spread) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * w.spread;
      sx += Math.cos(a) * d; sy += Math.sin(a) * d;
    }
    if (resolveShot(g, sx, sy, w, p.current)) anyHit = true;
  }
  if (anyHit) p.stats.hits++;
  g.hud.shotFired(inp.x, inp.y);
}

function gatherHits(g, sx, sy) {
  const r = g.r, hits = [];
  for (const pr of g.projectiles) { const h = pr.hitTest(r, sx, sy); if (h) hits.push({ obj: pr, type: 'proj', ...h }); }
  for (const pk of g.pickups) { const h = pk.hitTest(r, sx, sy); if (h) hits.push({ obj: pk, type: 'pickup', ...h }); }
  for (const b of g.breakables) { const h = b.hitTest(r, sx, sy); if (h) hits.push({ obj: b, type: 'break', ...h }); }
  for (const e of g.enemies) { const h = e.hitTest(r, sx, sy); if (h) hits.push({ obj: e, type: 'enemy', ...h }); }
  if (g.boss && !g.boss.defeated) { const h = g.boss.hitTest(r, sx, sy); if (h) hits.push({ obj: g.boss, type: 'boss', ...h }); }
  hits.sort((a, b) => a.depth - b.depth);
  return hits;
}

// Returns true if a hostile target was hit.
function resolveShot(g, sx, sy, w, wid) {
  const hits = gatherHits(g, sx, sy);
  const dmg = w.dmg * g.player.dmgMul(wid);
  const h = hits[0];
  if (w.splash) {
    const pt = h ? g.screenToWorld(sx, sy, h.depth) : impactPoint(g, sx, sy);
    if (h && h.type === 'pickup') collect(g, h.obj);
    explode(g, pt[0], pt[1], pt[2], dmg, w.splash, h);
    return !!h && (h.type === 'enemy' || h.type === 'boss');
  }
  if (!h) {
    const pt = impactPoint(g, sx, sy);
    g.particles.spawn('spark', pt[0], pt[1], pt[2], 3, { speed: 1.5 });
    g.particles.spawn('dust', pt[0], pt[1], pt[2], 1, { speed: 0.4 });
    return false;
  }
  switch (h.type) {
    case 'proj': h.obj.damage(g, dmg); return false;
    case 'pickup': collect(g, h.obj); return false;
    case 'break': smash(g, h.obj); return false;
    case 'enemy': {
      const e = h.obj;
      if (e.def.civilian) { e.damage(g, 99, h.part, wid); g.onCivilianShot(e); return false; }
      e.damage(g, dmg, h.part, wid);
      g.audio.play(h.part === 'head' ? 'headshot' : 'hit', { vol: 0.8 });
      g.hud.hitMarker(h.part === 'head');
      if (h.part === 'head') g.player.stats.heads++;
      return true;
    }
    case 'boss': {
      const res = h.obj.damage(g, dmg, h.part, wid);
      g.hud.hitMarker(res === 'weak');
      g.audio.play(res === 'armor' ? 'armor' : res === 'weak' ? 'headshot' : 'hit', { vol: 0.8 });
      return true;
    }
    default: return false;
  }
}

// Where a missed bullet strikes: floor, ceiling or the walls of the camera's room.
export function impactPoint(g, sx, sy) {
  const r = g.r, cam = r.cam, d = r.screenRay(sx, sy);
  const room = g.world.rooms[g.world.roomAt(cam.x, cam.z)];
  let t = 30;
  const test = (tt) => { if (tt > 0.1 && tt < t) t = tt; };
  if (d[1] < 0) test(-cam.y / d[1]);
  if (d[1] > 0 && !room.outdoor) test((room.h - cam.y) / d[1]);
  if (d[0] > 0) test((room.x1 - cam.x) / d[0]); else if (d[0] < 0) test((room.x0 - cam.x) / d[0]);
  if (d[2] > 0) {
    const next = g.world.rooms[room.index + 1];
    test(((next ? next.z1 : room.z1) - cam.z) / d[2]);
  } else if (d[2] < 0) test((room.z0 - cam.z) / d[2]);
  return [cam.x + d[0] * t * 0.98, cam.y + d[1] * t * 0.98, cam.z + d[2] * t * 0.98];
}

export function collect(g, pk) {
  if (pk.dead) return;
  pk.dead = true;
  const p = g.player;
  switch (pk.kind) {
    case 'med': p.heal(1); g.audio.play('heal'); break;
    case 'time': g.timer += 10; g.audio.play('pickup'); break;
    case 'salvage': g.bonusSalvage += 25; g.audio.play('buy'); break;
    default: {
      const had = p.has(pk.kind);
      p.giveAmmo(pk.kind, WEAPON_PICKUP[pk.kind]);
      if (!had || p.current === 'pistol') p.switchTo(pk.kind);
      g.audio.play('pickup');
    }
  }
  g.hud.toast(pk.def.name + (pk.kind === 'med' ? ' +1 HP' : pk.kind === 'time' ? ' +10s' : pk.kind === 'salvage' ? ' +25 SALVAGE' : ' AMMO'), pk.def.col);
  g.particles.spawn('spark', pk.x, pk.y, pk.z, 12, { speed: 2, col: pk.def.col });
}

const WEAPON_PICKUP = { shotgun: 12, smg: 64, launcher: 4 };

export function smash(g, b) {
  if (b.dead) return;
  b.dead = true;
  if (b.kind === 'crate') {
    g.audio.play('crate');
    g.particles.spawn('debris', b.x, 0.5, b.z, 22, { speed: 2.6 });
    g.particles.spawn('dust', b.x, 0.4, b.z, 4, { speed: 0.8 });
    if (b.drop) g.pickups.push(new Pickup(b.drop, b.x, 0.9, b.z));
  } else {
    explode(g, b.x, 0.6, b.z, 10, 3.6, null, true);
  }
}

export function explode(g, x, y, z, dmg, radius, direct, isDrum = false) {
  g.audio.play('explode');
  g.shake(isDrum ? 10 : 8);
  g.world.addLight(x, y + 0.5, z, 10, 3, [1, 0.6, 0.25], 0.5);
  g.particles.spawn('fire', x, y, z, 30, { speed: 3 });
  g.particles.spawn('smoke', x, y + 0.3, z, 10, { speed: 1.2 });
  g.particles.spawn('ember', x, y, z, 20, { speed: 4 });
  g.particles.spawn('debris', x, y, z, 10, { speed: 4 });
  let hitSomething = false;
  for (const e of g.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - x, (e.y + 0.9) - y, e.z - z);
    if (d > radius && !(direct && direct.obj === e)) continue;
    const k = direct && direct.obj === e ? 1 : 1 - d / radius * 0.6;
    if (e.def.civilian) { e.damage(g, 99, 'body', 'launcher'); g.onCivilianShot(e); continue; }
    e.damage(g, dmg * k, direct && direct.obj === e ? direct.part : 'body', 'launcher');
    hitSomething = true;
  }
  for (const pr of g.projectiles) if (Math.hypot(pr.x - x, pr.y - y, pr.z - z) < radius) pr.damage(g, 99);
  for (const b of g.breakables) if (!b.dead && Math.hypot(b.x - x, b.z - z) < radius * 0.8) { b.dead = true; setTimeout(() => { b.dead = false; smash(g, b); }, 120); }
  if (g.boss && !g.boss.defeated) {
    if (g.boss.explosion(g, x, y, z, dmg, radius, direct)) hitSomething = true;
  }
  if (hitSomething) g.hud.hitMarker(false);
  // Explosions too close to the player hurt.
  const a = g.anchor;
  if (Math.hypot(a.x - x, a.z - z) < 1.6) g.hurtPlayer('explosion');
  return hitSomething;
}

export function spawnDrop(g, x, z, forced) {
  const kind = forced || (Math.random() < 0.18 ? 'med' : ['shotgun', 'smg', 'launcher', 'shotgun', 'smg'][Math.floor(rand(0, 5))]);
  g.pickups.push(new Pickup(kind, x, 1.6, z));
}
