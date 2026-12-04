// Small math and color helpers shared across the game.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const randi = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p) => Math.random() < p;
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeOut = (t) => 1 - (1 - t) * (1 - t);
export const approach = (v, target, step) => (v < target ? Math.min(v + step, target) : Math.max(v - step, target));

export function angDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
export const angLerp = (a, b, t) => a + angDiff(a, b) * t;

// Deterministic PRNG so level geometry jitter is stable between visits.
export function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// Colors are [r,g,b] arrays (0-255). k scales brightness, then fog blends toward fog color.
export function shade(rgb, k, fog, fogT) {
  let r = rgb[0] * k, g = rgb[1] * k, b = rgb[2] * k;
  if (fog && fogT > 0) {
    r = lerp(r, fog[0], fogT); g = lerp(g, fog[1], fogT); b = lerp(b, fog[2], fogT);
  }
  return `rgb(${r > 255 ? 255 : r | 0},${g > 255 ? 255 : g | 0},${b > 255 ? 255 : b | 0})`;
}

export function rgba(rgb, a) {
  return `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${a})`;
}

export function mix(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function fmtTime(sec) {
  const s = Math.max(0, sec);
  const whole = Math.floor(s);
  const hund = Math.floor((s - whole) * 100);
  return `${String(whole).padStart(2, '0')}:${String(hund).padStart(2, '0')}`;
}
