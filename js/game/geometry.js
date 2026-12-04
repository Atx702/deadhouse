// Turns a chapter's room chain into tiled, lit faces, wall decorations and box props.
import { seeded } from '../engine/math.js';

export const STYLES = {
  grounds: { floor: [48, 58, 38], wall: [58, 66, 46], trim: [44, 52, 36], crown: [64, 72, 52], facade: [86, 80, 74], outdoor: true },
  graveyard: { floor: [46, 50, 40], wall: [74, 72, 68], trim: [60, 58, 54], crown: [84, 82, 78], facade: [80, 74, 70], outdoor: true },
  foyer: { floor: [74, 46, 30], wall: [96, 30, 34], trim: [62, 40, 26], ceil: [44, 36, 32], crown: [128, 104, 70] },
  hall: { floor: [66, 50, 36], wall: [74, 70, 52], trim: [56, 40, 28], ceil: [42, 38, 32], crown: [110, 96, 70] },
  library: { floor: [60, 40, 28], wall: [54, 40, 34], trim: [44, 30, 22], ceil: [38, 30, 26], crown: [100, 80, 52] },
  nursery: { floor: [84, 72, 58], wall: [92, 112, 96], trim: [118, 108, 92], ceil: [84, 84, 76], crown: [140, 132, 116] },
  servants: { floor: [70, 62, 52], wall: [100, 92, 76], trim: [70, 60, 48], ceil: [66, 62, 56], crown: [110, 100, 84] },
  chapel: { floor: [76, 74, 70], wall: [86, 82, 76], trim: [62, 60, 56], ceil: [38, 36, 40], crown: [104, 100, 92] },
  crypt: { floor: [56, 54, 50], wall: [66, 62, 56], trim: [48, 46, 42], ceil: [34, 32, 30], crown: [76, 72, 66] },
  cellar: { floor: [52, 46, 40], wall: [82, 50, 40], trim: [58, 40, 34], ceil: [36, 30, 28], crown: [70, 50, 40] },
  heart: { floor: [64, 26, 30], wall: [96, 34, 44], trim: [74, 22, 32], ceil: [54, 18, 24], crown: [120, 40, 56] },
};

const WOOD = [70, 48, 30], DARKWOOD = [44, 30, 20], STONE = [96, 94, 90], IRON = [40, 40, 44];
const MOON = [70, 92, 135];

function quad(v, n, col, extra = {}) {
  const c = [(v[0] + v[3] + v[6] + v[9]) / 4, (v[1] + v[4] + v[7] + v[10]) / 4, (v[2] + v[5] + v[8] + v[11]) / 4];
  return { v, n, c, col, ...extra };
}

// Breakpoints for tiling a wall span, including door edges so holes are exact.
function breaks(a, b, step, extra) {
  const set = new Set([a, b]);
  for (let x = a + step; x < b - 0.2; x += step) set.add(+x.toFixed(3));
  for (const e of extra) if (e > a && e < b) set.add(+e.toFixed(3));
  return [...set].sort((p, q) => p - q);
}

// Wall plane helper: maps (u along wall, y) to world coordinates and an inward normal.
function wallFrame(room, side) {
  const { x0, x1, z0, z1 } = room;
  switch (side) {
    case 's': return { a: x0, b: x1, n: [0, 0, 1], at: (u, y, off = 0) => [u, y, z0 + off] };
    case 'n': return { a: x0, b: x1, n: [0, 0, -1], at: (u, y, off = 0) => [u, y, z1 - off] };
    case 'w': return { a: z0, b: z1, n: [1, 0, 0], at: (u, y, off = 0) => [x0 + off, y, u] };
    default:  return { a: z0, b: z1, n: [-1, 0, 0], at: (u, y, off = 0) => [x1 - off, y, u] };
  }
}

function wallQuad(fr, u0, u1, y0, y1, off, col, extra) {
  const p1 = fr.at(u0, y0, off), p2 = fr.at(u1, y0, off), p3 = fr.at(u1, y1, off), p4 = fr.at(u0, y1, off);
  return quad([...p1, ...p2, ...p3, ...p4], fr.n, col, extra);
}

export function buildLevel(spec) {
  const rooms = [];
  let z = 0;
  spec.rooms.forEach((rs, i) => {
    const ox = rs.ox ?? 0;
    const room = {
      index: i, spec: rs, style: STYLES[rs.style],
      x0: ox - rs.w / 2, x1: ox + rs.w / 2, z0: z, z1: z + rs.l, h: rs.h ?? 4,
      faces: [], decals: [], props: [], lights: [], doors: [],
    };
    room.outdoor = !!room.style.outdoor;
    z += rs.l;
    rooms.push(room);
  });
  // Doors between consecutive rooms.
  for (let i = 0; i < rooms.length - 1; i++) {
    const a = rooms[i], b = rooms[i + 1];
    const lo = Math.max(a.x0, b.x0), hi = Math.min(a.x1, b.x1);
    const cx = a.spec.doorX ?? (lo + hi) / 2;
    const w = a.spec.doorW ?? 2.4, h = Math.min(a.spec.doorH ?? 3, a.h - 0.3, b.h - 0.3);
    const d = { x: cx, z: a.z1, w, h };
    a.doors.push({ side: 'n', u0: cx - w / 2, u1: cx + w / 2, h });
    b.doors.push({ side: 's', u0: cx - w / 2, u1: cx + w / 2, h });
    a.exit = d; b.entry = d;
  }
  rooms.forEach((room) => buildRoom(room, spec.seed ?? 7));
  return rooms;
}

function buildRoom(room, seed) {
  const rnd = seeded(seed * 131 + room.index * 977);
  const st = room.style, rs = room.spec;
  const { x0, x1, z0, z1, h } = room;
  const jit = (col, amt = 0.08) => { const k = 1 + (rnd() * 2 - 1) * amt; return [col[0] * k, col[1] * k, col[2] * k]; };

  // Floor (checker / plank variation) and ceiling.
  const step = 1.5;
  const xs = breaks(x0, x1, step, []), zs = breaks(z0, z1, step, []);
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < zs.length - 1; j++) {
      const a = xs[i], b = xs[i + 1], c = zs[j], d = zs[j + 1];
      const chk = (i + j) % 2 === 0 ? 1.06 : 0.94;
      const fc = jit(st.floor.map((v) => v * chk), 0.05);
      room.faces.push(quad([a, 0, c, b, 0, c, b, 0, d, a, 0, d], [0, 1, 0], fc, { floor: true }));
      if (!room.outdoor) room.faces.push(quad([a, h, c, a, h, d, b, h, d, b, h, c], [0, -1, 0], jit(st.ceil, 0.04)));
    }
  }

  // Walls with optional per-side heights (outdoor rooms use a tall facade to the north).
  const sideH = (side) => {
    if (!room.outdoor) return h;
    if (side === 'n') return rs.facadeH ?? 0;
    return rs.wallH ?? 2.2;
  };
  for (const side of ['s', 'n', 'w', 'e']) {
    const H = sideH(side);
    if (H <= 0) continue;
    const fr = wallFrame(room, side);
    const doors = room.doors.filter((d) => d.side === side);
    const us = breaks(fr.a, fr.b, step, doors.flatMap((d) => [d.u0, d.u1]));
    const facade = room.outdoor && side === 'n';
    const ys = facade ? [0, 0.8, ...doors.map((d) => d.h), H] : H > 3 ? [0, 1.05, ...doors.map((d) => d.h), H - 0.45, H] : [0, H];
    const rows = [...new Set(ys.map((y) => +y.toFixed(3)))].sort((p, q) => p - q);
    for (let i = 0; i < us.length - 1; i++) {
      for (let j = 0; j < rows.length - 1; j++) {
        const u0 = us[i], u1 = us[i + 1], y0 = rows[j], y1 = rows[j + 1];
        const mu = (u0 + u1) / 2, my = (y0 + y1) / 2;
        if (doors.some((d) => mu > d.u0 && mu < d.u1 && my < d.h)) continue;
        let col = facade ? st.facade : st.wall;
        if (!facade && H > 3) { if (j === 0) col = st.trim; else if (j === rows.length - 2) col = st.crown; }
        if (facade && j === 0) col = [60, 56, 52];
        room.faces.push(wallQuad(fr, u0, u1, y0, y1, 0, jit(col, 0.06)));
      }
    }
    // Door frames around holes.
    for (const d of doors) {
      const fc = facade ? STONE : DARKWOOD;
      room.decals.push(wallQuad(fr, d.u0 - 0.18, d.u0, 0, d.h + 0.18, 0.02, fc));
      room.decals.push(wallQuad(fr, d.u1, d.u1 + 0.18, 0, d.h + 0.18, 0.02, fc));
      room.decals.push(wallQuad(fr, d.u0, d.u1, d.h, d.h + 0.18, 0.02, fc));
    }
    if (facade) addFacadeWindows(room, fr, H, doors, rnd);
  }

  // Decorations.
  for (const w of rs.windows || []) addWindow(room, w);
  for (const p of rs.paintings || []) addPainting(room, p, rnd);
  for (const d of rs.closedDoors || []) addClosedDoor(room, d);
  for (const b of rs.banners || []) addBanner(room, b);
  for (const f of rs.fireplaces || []) addFireplace(room, f);
  for (const p of rs.props || []) room.props.push(makeProp(room, p));
  for (const l of rs.lights || []) {
    room.lights.push({ x: l.x, y: l.y ?? h - 0.6, z: z0 + l.z, r: l.r ?? 8, i: l.i ?? 1, col: l.c ?? [1, 0.78, 0.5], flicker: l.flicker ?? 0.15, phase: rnd() * 10, base: l.i ?? 1 });
  }
}

function sideFrame(room, side) { return wallFrame(room, side); }
const along = (room, side, at) => (side === 'n' || side === 's' ? at : room.z0 + at);

function addWindow(room, w) {
  const fr = sideFrame(room, w.wall);
  const u = along(room, w.wall, w.at), ww = w.w ?? 1.4, wh = w.h ?? 2, y = w.y ?? 1.1;
  room.decals.push(wallQuad(fr, u - ww / 2 - 0.12, u + ww / 2 + 0.12, y - 0.15, y + wh + 0.12, 0.015, DARKWOOD));
  if (w.stained) {
    const cols = [[150, 30, 40], [40, 60, 150], [160, 130, 40], [40, 120, 70], [120, 40, 130], [150, 30, 40]];
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
      const a = u - ww / 2 + (i * ww) / 2, b = a + ww / 2, c = y + (j * wh) / 3, d = c + wh / 3;
      room.decals.push(wallQuad(fr, a + 0.04, b - 0.04, c + 0.04, d - 0.04, 0.03, cols[(i + j * 2) % 6], { emissive: 0.9, window: true }));
    }
  } else {
    room.decals.push(wallQuad(fr, u - ww / 2, u + ww / 2, y, y + wh, 0.03, MOON, { emissive: 0.8, window: true }));
    room.decals.push(wallQuad(fr, u - 0.04, u + 0.04, y, y + wh, 0.04, DARKWOOD));
    room.decals.push(wallQuad(fr, u - ww / 2, u + ww / 2, y + wh * 0.55 - 0.04, y + wh * 0.55 + 0.04, 0.04, DARKWOOD));
  }
}

function addFacadeWindows(room, fr, H, doors, rnd) {
  const span = fr.b - fr.a;
  const count = Math.floor(span / 3);
  for (let i = 0; i < count; i++) {
    const u = fr.a + 1.5 + i * (span - 3) / Math.max(1, count - 1);
    for (const y of [1.4, 4.6]) {
      if (y + 2 > H - 0.5) continue;
      if (doors.some((d) => Math.abs(u - (d.u0 + d.u1) / 2) < 2.2 && y < d.h + 0.5)) continue;
      const lit = rnd() < 0.3;
      const col = lit ? [200, 140, 60] : [30, 36, 50];
      room.decals.push(wallQuad(fr, u - 0.7, u + 0.7, y - 0.15, y + 2.1, 0.02, [52, 48, 44]));
      room.decals.push(wallQuad(fr, u - 0.55, u + 0.55, y, y + 1.9, 0.04, col, { emissive: lit ? 1 : 0.3, window: !lit }));
      room.decals.push(wallQuad(fr, u - 0.03, u + 0.03, y, y + 1.9, 0.05, [40, 36, 32]));
    }
  }
}

function addPainting(room, p, rnd) {
  const fr = sideFrame(room, p.wall);
  const u = along(room, p.wall, p.at), w = p.w ?? 1.1, hh = p.h ?? 1.4, y = p.y ?? 1.5;
  room.decals.push(wallQuad(fr, u - w / 2 - 0.1, u + w / 2 + 0.1, y - 0.1, y + hh + 0.1, 0.02, [120, 90, 40]));
  const bg = [[40, 50, 40], [50, 36, 30], [30, 34, 50], [60, 50, 34]][Math.floor(rnd() * 4)];
  room.decals.push(wallQuad(fr, u - w / 2, u + w / 2, y, y + hh, 0.03, bg));
  // A dim figure: head and shoulders.
  room.decals.push(wallQuad(fr, u - w * 0.3, u + w * 0.3, y, y + hh * 0.35, 0.035, [bg[0] * 0.5, bg[1] * 0.5, bg[2] * 0.5]));
  room.decals.push(wallQuad(fr, u - w * 0.12, u + w * 0.12, y + hh * 0.38, y + hh * 0.66, 0.035, [140, 116, 96]));
  if (p.eyes) room.decals.push(wallQuad(fr, u - w * 0.08, u + w * 0.08, y + hh * 0.53, y + hh * 0.56, 0.04, [255, 40, 30], { emissive: 1 }));
}

function addClosedDoor(room, d) {
  const fr = sideFrame(room, d.wall);
  const u = along(room, d.wall, d.at), w = d.w ?? 1.2, hh = d.h ?? 2.3;
  room.decals.push(wallQuad(fr, u - w / 2 - 0.14, u + w / 2 + 0.14, 0, hh + 0.14, 0.02, DARKWOOD));
  room.decals.push(wallQuad(fr, u - w / 2, u + w / 2, 0, hh, 0.03, d.col ?? [64, 42, 28]));
  room.decals.push(wallQuad(fr, u - w / 2 + 0.12, u + w / 2 - 0.12, hh * 0.55, hh - 0.15, 0.035, [54, 36, 24]));
  room.decals.push(wallQuad(fr, u + w / 2 - 0.2, u + w / 2 - 0.1, 1.0, 1.1, 0.04, [170, 140, 60]));
}

function addBanner(room, b) {
  const fr = sideFrame(room, b.wall);
  const u = along(room, b.wall, b.at), w = b.w ?? 0.9, top = b.y ?? room.h - 0.6, len = b.len ?? 2.4;
  room.decals.push(wallQuad(fr, u - w / 2, u + w / 2, top - len, top, 0.03, b.col ?? [110, 20, 26]));
  room.decals.push(wallQuad(fr, u - w * 0.15, u + w * 0.15, top - len * 0.6, top - len * 0.3, 0.035, [170, 150, 80]));
}

function addFireplace(room, f) {
  const fr = sideFrame(room, f.wall);
  const u = along(room, f.wall, f.at);
  room.decals.push(wallQuad(fr, u - 1.2, u + 1.2, 0, 1.6, 0.02, [80, 76, 72]));
  room.decals.push(wallQuad(fr, u - 1.35, u + 1.35, 1.6, 1.8, 0.03, [96, 90, 84]));
  room.decals.push(wallQuad(fr, u - 0.8, u + 0.8, 0, 1.1, 0.03, [16, 10, 8]));
  room.decals.push(wallQuad(fr, u - 0.5, u + 0.5, 0, 0.45, 0.04, [255, 120, 30], { emissive: 1, fire: true }));
  const p = fr.at(u, 0.5, 0.6);
  room.spec.lights = room.spec.lights || [];
  room.lights.push({ x: p[0], y: 0.6, z: p[2], r: 7, i: 1.3, col: [1, 0.55, 0.2], flicker: 0.35, phase: 0, base: 1.3 });
}

// ---- Props -----------------------------------------------------------------
const box = (x0, x1, y0, y1, z0, z1, col, extra = {}) => ({ x0, x1, y0, y1, z0, z1, col, ...extra });

function makeProp(room, p) {
  const x = p.x, z = room.z0 + p.z, r = p.rot ? 1 : 0;
  const W = (a, b) => (r ? b : a); // swap footprint when rotated 90 degrees
  const D = (a, b) => (r ? a : b);
  const boxes = [];
  const add = (dx0, dx1, y0, y1, dz0, dz1, col, extra) => boxes.push(box(x + dx0, x + dx1, y0, y1, z + dz0, z + dz1, col, extra));
  const sym = (w, d, y0, y1, col, extra) => add(-W(w, d) / 2, W(w, d) / 2, y0, y1, -D(w, d) / 2, D(w, d) / 2, col, extra);
  switch (p.k) {
    case 'crate': sym(p.s ?? 1, p.s ?? 1, 0, p.s ?? 1, [104, 78, 46]); if (p.stack) add(-0.35, 0.35, p.s ?? 1, (p.s ?? 1) + 0.7, -0.35, 0.35, [96, 72, 42]); break;
    case 'table':
      sym(p.w ?? 2, p.d ?? 1, 0.72, 0.8, WOOD);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const lx = sx * (W(p.w ?? 2, p.d ?? 1) / 2 - 0.1), lz = sz * (D(p.w ?? 2, p.d ?? 1) / 2 - 0.1);
        add(lx - 0.05, lx + 0.05, 0, 0.72, lz - 0.05, lz + 0.05, DARKWOOD);
      }
      if (p.candle) add(-0.04, 0.04, 0.8, 1.0, -0.04, 0.04, [255, 220, 150], { emissive: 1 });
      break;
    case 'cabinet': sym(p.w ?? 1.2, 0.5, 0, p.h ?? 2.1, DARKWOOD); sym((p.w ?? 1.2) + 0.1, 0.6, (p.h ?? 2.1), (p.h ?? 2.1) + 0.08, WOOD); break;
    case 'shelf': sym(p.w ?? 2, 0.45, 0, p.h ?? 2.6, [52, 36, 26]); break;
    case 'pew': sym(p.w ?? 2.6, 0.5, 0.42, 0.5, WOOD); add(-W(p.w ?? 2.6, 0.1) / 2, W(p.w ?? 2.6, 0.1) / 2, 0.5, 1.05, D(0.5, 0.1) / 2 - 0.1, D(0.5, 0.1) / 2, DARKWOOD); add(-W(p.w ?? 2.6, 0.5) / 2, -W(p.w ?? 2.6, 0.5) / 2 + 0.08, 0, 0.5, -0.25, 0.25, DARKWOOD); add(W(p.w ?? 2.6, 0.5) / 2 - 0.08, W(p.w ?? 2.6, 0.5) / 2, 0, 0.5, -0.25, 0.25, DARKWOOD); break;
    case 'coffin': sym(0.8, 2.1, 0, 0.55, [40, 26, 20]); sym(0.86, 2.16, 0.55, 0.62, [60, 38, 26]); break;
    case 'altar': sym(p.w ?? 2.4, 1.1, 0, 1.0, STONE); sym((p.w ?? 2.4) + 0.1, 1.2, 1.0, 1.08, [130, 20, 30]); add(-0.05, 0.05, 1.08, 1.7, -0.05, 0.05, [170, 150, 80]); add(-0.25, 0.25, 1.45, 1.53, -0.05, 0.05, [170, 150, 80]); break;
    case 'pillar': sym(p.s ?? 0.7, p.s ?? 0.7, 0, p.h ?? room.h, STONE); sym((p.s ?? 0.7) + 0.2, (p.s ?? 0.7) + 0.2, 0, 0.3, [80, 78, 74]); break;
    case 'crib': sym(0.8, 1.4, 0.3, 0.38, [200, 196, 184]); for (const sx of [-1, 1]) add(sx * 0.4 - 0.03, sx * 0.4 + 0.03, 0, 1.0, -0.7, 0.7, [190, 186, 176]); break;
    case 'bed': sym(1.5, 2.1, 0, 0.55, [150, 140, 126]); add(-0.75, 0.75, 0, 1.2, -1.05, -0.95, DARKWOOD); break;
    case 'statue': sym(0.9, 0.9, 0, 0.8, STONE); sym(0.5, 0.4, 0.8, 2.0, [120, 118, 112]); sym(0.28, 0.28, 2.0, 2.3, [120, 118, 112]); break;
    case 'grave': sym(0.8, 0.18, 0, p.h ?? 1.1, [88, 88, 84]); break;
    case 'fountain': sym(3, 3, 0, 0.6, STONE); sym(2.6, 2.6, 0.5, 0.55, [40, 56, 70]); sym(0.4, 0.4, 0.6, 1.8, STONE); sym(1.2, 1.2, 1.8, 1.95, STONE); break;
    case 'hedge': sym(p.w ?? 2, p.d ?? 1, 0, p.h ?? 1.6, [34, 54, 30]); break;
    case 'barrel': sym(0.65, 0.65, 0, 0.95, p.col ?? [70, 52, 36]); break;
    case 'piano': sym(1.6, 0.7, 0, 1.3, [20, 18, 18]); sym(1.4, 0.3, 0.72, 0.8, [220, 220, 210]); break;
    case 'beam': add(-(p.w ?? 6) / 2, (p.w ?? 6) / 2, room.h - 0.35, room.h, -0.15, 0.15, DARKWOOD); break;
    case 'rack': sym(p.w ?? 2, 0.5, 0, 2.2, [50, 40, 32]); for (const y of [0.5, 1.1, 1.7]) sym((p.w ?? 2) - 0.2, 0.55, y, y + 0.25, [70, 40, 50]); break;
    case 'cage': sym(1.6, 1.6, 0, 0.1, IRON); for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) add(sx * 0.75 - 0.03, sx * 0.75 + 0.03, 0, 2.2, sz * 0.75 - 0.03, sz * 0.75 + 0.03, IRON); sym(1.6, 1.6, 2.2, 2.28, IRON); break;
    case 'growth': sym(p.s ?? 1.4, p.s ?? 1.4, 0, (p.h ?? 1) * 0.6, [110, 30, 44]); sym((p.s ?? 1.4) * 0.6, (p.s ?? 1.4) * 0.6, (p.h ?? 1) * 0.6, p.h ?? 1, [140, 40, 56]); break;
    case 'candles': for (let i = 0; i < 3; i++) add(-0.3 + i * 0.3 - 0.04, -0.3 + i * 0.3 + 0.04, 0, 0.9 + i * 0.12, -0.04, 0.04, [230, 220, 190], { emissive: 0.6 }); break;
    case 'gate': for (let i = -3; i <= 3; i++) add(i * 0.3 - 0.03, i * 0.3 + 0.03, 0, 2.6, -0.03, 0.03, IRON); add(-1, 1, 2.4, 2.48, -0.04, 0.04, IRON); break;
    default: sym(1, 1, 0, 1, [90, 90, 90]);
  }
  let cx = 0, cy = 0, cz = 0;
  for (const b of boxes) { cx += (b.x0 + b.x1) / 2; cy += (b.y0 + b.y1) / 2; cz += (b.z0 + b.z1) / 2; }
  const n = boxes.length;
  return { boxes, cx: cx / n, cy: cy / n, cz: cz / n, radius: Math.max(p.w ?? 1, p.d ?? 1, p.s ?? 1) };
}
