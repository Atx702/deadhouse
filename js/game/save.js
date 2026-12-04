// Persistent progress (localStorage) and the Armory upgrade catalog.
const KEY = 'deadhouse_save_v1';

export const UPGRADES = [
  { id: 'caliber', name: 'Hollow-Point Rounds', desc: 'Every weapon hits harder: +18% damage per level, pistol +25%.', costs: [300, 700, 1400] },
  { id: 'mags', name: 'Extended Magazines', desc: 'Pistol holds 3 more rounds; other weapons hold 25% more.', costs: [250, 600, 1200] },
  { id: 'hands', name: 'Quick Hands', desc: 'Reload 18% faster while in cover.', costs: [200, 500, 1000] },
  { id: 'reflex', name: 'Reflex Training', desc: 'Duck and rise from cover 30% faster.', costs: [200, 450, 900] },
  { id: 'vitality', name: 'Field Conditioning', desc: '+1 maximum vitality.', costs: [500, 1100, 2000] },
  { id: 'deadeye', name: 'Deadeye', desc: 'Headshots deal an extra 0.5x damage.', costs: [300, 700, 1300] },
  { id: 'bandolier', name: 'Bandolier', desc: 'Carry 50% more reserve ammo for special weapons.', costs: [250, 600] },
  { id: 'loadout', name: 'Armory Locker', desc: 'Start each chapter with stocked weapons: shotgun, then SMG, then launcher.', costs: [400, 800, 1500] },
];

const DEFAULT = () => ({
  v: 1, unlocked: 1, salvage: 0, upgrades: {}, best: {}, difficulty: 'normal', carry: {}, next: 0, cleared: false,
  settings: { sfx: 0.8, music: 0.5, shake: true },
});

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT();
    const data = JSON.parse(raw);
    return { ...DEFAULT(), ...data, settings: { ...DEFAULT().settings, ...(data.settings || {}) } };
  } catch {
    return DEFAULT();
  }
}

export function writeSave(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable: progress stays in memory */ }
}

export function resetSave() {
  const s = DEFAULT();
  writeSave(s);
  return s;
}

export function loadoutCarry(upg) {
  const lvl = upg.loadout || 0;
  const c = {};
  if (lvl >= 1) c.shotgun = 12;
  if (lvl >= 2) c.smg = 64;
  if (lvl >= 3) c.launcher = 4;
  return c;
}

export function rankFor(r) {
  let pts = 0;
  pts += r.accuracy * 40;
  pts += Math.max(0, 30 - r.damage * 6);
  pts += Math.max(0, 20 - r.continues * 20);
  pts += Math.min(10, r.heads / Math.max(1, r.kills) * 20);
  return pts >= 80 ? 'S' : pts >= 65 ? 'A' : pts >= 48 ? 'B' : pts >= 30 ? 'C' : 'D';
}
