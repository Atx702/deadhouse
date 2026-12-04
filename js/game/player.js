// Player state: health, the cover "pedal", weapons, reloading and recoil.
import { clamp } from '../engine/math.js';

export const WEAPONS = {
  pistol: {
    name: 'Warden .45', short: 'PISTOL', key: 'Digit1', mag: 9, dmg: 1, pellets: 1, spread: 0, rate: 0.13,
    auto: false, reload: 0.45, reserveMax: Infinity, pickup: 0, recoil: 0.022, shake: 2, sound: 'pistol', flash: 1,
  },
  shotgun: {
    name: 'Mule 12-Gauge', short: 'SHOTGUN', key: 'Digit2', mag: 6, dmg: 0.75, pellets: 8, spread: 46, rate: 0.55,
    auto: false, reload: 0.85, reserveMax: 36, pickup: 12, recoil: 0.07, shake: 7, sound: 'shotgun', flash: 1.8,
  },
  smg: {
    name: 'Hornet SMG', short: 'SMG', key: 'Digit3', mag: 32, dmg: 0.6, pellets: 1, spread: 16, rate: 0.072,
    auto: true, reload: 0.75, reserveMax: 192, pickup: 64, recoil: 0.012, shake: 1.6, sound: 'smg', flash: 0.8,
  },
  launcher: {
    name: 'Thumper 40mm', short: 'LAUNCHER', key: 'Digit4', mag: 4, dmg: 8, pellets: 1, spread: 0, rate: 0.75,
    auto: false, reload: 1.15, reserveMax: 12, pickup: 4, recoil: 0.1, shake: 9, sound: 'launcher', flash: 1.4, splash: 3.2,
  },
};
export const WEAPON_ORDER = ['pistol', 'shotgun', 'smg', 'launcher'];

export const DIFFICULTY = {
  easy: { label: 'Rookie', hp: 7, windup: 1.3, hitChance: -0.15, time: 1.25, score: 0.75 },
  normal: { label: 'Agent', hp: 5, windup: 1, hitChance: 0, time: 1, score: 1 },
  hard: { label: 'Nightmare', hp: 4, windup: 0.78, hitChance: 0.15, time: 0.85, score: 1.5 },
};

export class Player {
  constructor(upg, difficulty, carry) {
    this.upg = upg;
    this.diff = DIFFICULTY[difficulty] || DIFFICULTY.normal;
    this.maxHp = this.diff.hp + (upg.vitality || 0);
    this.hp = this.maxHp;
    this.coverT = 0;          // 0 = exposed, 1 = fully in cover
    this.wantCover = false;
    this.invuln = 0;
    this.fireCD = 0;
    this.reloadT = 0;
    this.kick = 0;
    this.muzzle = 0;
    this.hurtFlash = 0;
    this.current = 'pistol';
    this.stats = { shots: 0, hits: 0, kills: 0, heads: 0, damage: 0 };
    this.arsenal = {};
    for (const id of WEAPON_ORDER) {
      this.arsenal[id] = { mag: id === 'pistol' ? this.magSize(id) : 0, reserve: id === 'pistol' ? Infinity : 0 };
    }
    if (carry) for (const id of Object.keys(carry)) this.giveAmmo(id, carry[id]);
  }

  get covered() { return this.coverT > 0.55; }
  get weapon() { return WEAPONS[this.current]; }
  get ammo() { return this.arsenal[this.current]; }

  magSize(id) {
    const w = WEAPONS[id];
    const lvl = this.upg.mags || 0;
    return id === 'pistol' ? w.mag + lvl * 3 : Math.round(w.mag * (1 + lvl * 0.25));
  }
  reserveCap(id) { return WEAPONS[id].reserveMax * (1 + (this.upg.bandolier || 0) * 0.5); }
  dmgMul(id) {
    const base = 1 + (this.upg.caliber || 0) * 0.18;
    return id === 'pistol' ? base + (this.upg.caliber || 0) * 0.07 : base;
  }
  headMul() { return 2.5 + (this.upg.deadeye || 0) * 0.5; }
  reloadTime() { return this.weapon.reload * (1 - (this.upg.hands || 0) * 0.18); }
  coverSpeed() { return 6.5 * (1 + (this.upg.reflex || 0) * 0.3); }

  has(id) { const a = this.arsenal[id]; return id === 'pistol' || a.mag + a.reserve > 0; }

  giveAmmo(id, amount) {
    const a = this.arsenal[id];
    if (id === 'pistol') return;
    const fresh = a.mag + a.reserve === 0;
    a.reserve = Math.min(this.reserveCap(id), a.reserve + amount);
    if (fresh) { const take = Math.min(this.magSize(id), a.reserve); a.mag = take; a.reserve -= take; }
  }

  switchTo(id) {
    if (id === this.current || !this.has(id)) return false;
    this.current = id;
    this.reloadT = 0;
    this.fireCD = 0.12;
    return true;
  }

  cycle(dir) {
    const owned = WEAPON_ORDER.filter((id) => this.has(id));
    const i = owned.indexOf(this.current);
    return this.switchTo(owned[(i + dir + owned.length) % owned.length]);
  }

  // Returns true when a reload completed this frame.
  update(dt, wantCover, canCover) {
    this.wantCover = wantCover && canCover;
    const target = this.wantCover ? 1 : 0;
    const sp = this.coverSpeed() * dt;
    this.coverT = clamp(this.coverT + (target > this.coverT ? sp : -sp), 0, 1);
    this.invuln = Math.max(0, this.invuln - dt);
    this.fireCD = Math.max(0, this.fireCD - dt);
    this.kick = Math.max(0, this.kick - dt * 0.6);
    this.kick *= Math.pow(0.002, dt);
    this.muzzle = Math.max(0, this.muzzle - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);

    let reloaded = false;
    const a = this.ammo, cap = this.magSize(this.current);
    if (this.covered && a.mag < cap && (a.reserve > 0)) {
      this.reloadT += dt;
      if (this.reloadT >= this.reloadTime()) {
        const take = Math.min(cap - a.mag, a.reserve);
        a.mag += take;
        if (a.reserve !== Infinity) a.reserve -= take;
        this.reloadT = 0;
        reloaded = true;
      }
    } else this.reloadT = 0;
    // Special weapon dry: fall back to the pistol.
    if (this.current !== 'pistol' && a.mag === 0 && a.reserve === 0) this.switchTo('pistol');
    return reloaded;
  }

  canFire() { return !this.covered && this.coverT < 0.35 && this.fireCD <= 0 && this.ammo.mag > 0; }

  consumeShot() {
    const w = this.weapon;
    this.ammo.mag--;
    this.fireCD = w.rate;
    this.kick = Math.min(0.2, this.kick + w.recoil);
    this.muzzle = 0.06;
    this.stats.shots++;
  }

  // Returns true if damage was applied.
  hurt(amount = 1, force = false) {
    if (this.hp <= 0) return false;
    if (!force && (this.covered || this.invuln > 0)) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invuln = 1.4;
    this.hurtFlash = 0.6;
    return true;
  }

  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }

  // Ammo for special weapons carried into the next chapter.
  carry() {
    const out = {};
    for (const id of WEAPON_ORDER) if (id !== 'pistol') out[id] = this.arsenal[id].mag + this.arsenal[id].reserve;
    return out;
  }
}
