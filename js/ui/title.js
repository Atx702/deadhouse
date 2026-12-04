// Title screen with a live 3D backdrop, main menu, difficulty, chapter select, options, controls.
import { Menu, title, panel, cursor, SERIF } from './widgets.js';
import { World } from '../game/world.js';
import { buildLevel } from '../game/geometry.js';
import { CHAPTERS } from '../game/levels/index.js';
import { Enemy } from '../game/enemies.js';
import { Camera } from '../engine/renderer3d.js';
import { DIFFICULTY } from '../game/player.js';
import { resetSave } from '../game/save.js';

export class Backdrop {
  constructor(chapter = 0) {
    const ch = CHAPTERS[chapter];
    this.world = new World(buildLevel(ch), ch.palette);
    this.cam = new Camera();
    this.walkers = [-3, 0.5, 3.5].map((x, i) => new Enemy('rotter', x, 16 + i * 2, { mode: 'walk' }));
    for (const w of this.walkers) w.state = 'advance';
    this.t = 0;
  }
  update(dt, audio) {
    this.t += dt;
    const c = this.cam;
    c.x = Math.sin(this.t * 0.07) * 2; c.y = 1.5; c.z = 1.5;
    c.yaw = Math.sin(this.t * 0.11) * 0.3; c.pitch = 0.02; c.roll = 0;
    this.world.update(dt, audio);
    for (const w of this.walkers) {
      w.anim += dt;
      w.z -= dt * 0.45;
      if (w.z < 7) w.z = 20;
    }
  }
  // The 3D view renders the world and walkers; this only shades the overlay for the menu.
  draw(r) {
    const v = r.ctx.createLinearGradient(0, 0, 1280, 0);
    v.addColorStop(0, 'rgba(0,0,0,0.85)'); v.addColorStop(0.55, 'rgba(0,0,0,0.2)'); v.addColorStop(1, 'rgba(0,0,0,0.5)');
    r.ctx.fillStyle = v; r.ctx.fillRect(0, 0, 1280, 720);
  }
}

export class TitleScreen {
  constructor(app) {
    this.app = app;
    this.bg = new Backdrop(0);
    this.t = 0;
    this.mode = 'press';
    this.buildMain();
  }

  buildMain() {
    const s = this.app.save;
    const canContinue = s.next > 0 && s.next < CHAPTERS.length;
    this.menu = new Menu([
      { label: canContinue ? `Continue — ${CHAPTERS[s.next].title}` : 'Continue', disabled: !canContinue, action: () => this.app.startChapter(s.next) },
      { label: 'New Game', action: () => { this.mode = 'difficulty'; this.buildDifficulty(); } },
      { label: 'Chapter Select', action: () => { this.mode = 'chapters'; this.buildChapters(); } },
      { label: 'Armory', hint: `${s.salvage} salvage available`, action: () => this.app.openShop(() => this.app.goTitle()) },
      { label: 'How to Play', action: () => { this.mode = 'howto'; this.menu = new Menu([{ label: 'Back', action: () => this.back() }], 120, 640); } },
      { label: 'Options', action: () => { this.mode = 'options'; this.buildOptions(); } },
    ], 120, 340);
  }

  back() { this.mode = 'main'; this.buildMain(); }

  buildDifficulty() {
    const items = Object.entries(DIFFICULTY).map(([id, d]) => ({
      label: d.label,
      hint: `${d.hp} vitality · ${id === 'easy' ? 'slower enemies, more time' : id === 'hard' ? 'faster, deadlier, 1.5x score' : 'the intended experience'}`,
      action: () => { this.app.newGame(id); },
    }));
    items.push({ label: 'Back', action: () => this.back() });
    this.menu = new Menu(items, 120, 360);
    this.menu.sel = 1;
  }

  buildChapters() {
    const s = this.app.save;
    const items = CHAPTERS.map((c, i) => ({
      label: `${c.title}: ${c.name}`,
      disabled: i >= s.unlocked,
      hint: s.best[i] ? `Best: ${s.best[i].score} (${s.best[i].rank})` : i < s.unlocked ? 'Not yet cleared' : '',
      action: () => this.app.startChapter(i),
    }));
    items.push({ label: 'Back', action: () => this.back() });
    this.menu = new Menu(items, 120, 330);
  }

  buildOptions() {
    const st = this.app.save.settings;
    const pct = (v) => `${Math.round(v * 100)}%`;
    const step = (v) => (v >= 1 ? 0 : Math.round((v + 0.1) * 10) / 10);
    this.menu = new Menu([
      { label: `Sound Effects: ${pct(st.sfx)}`, action: () => { st.sfx = step(st.sfx); this.app.applySettings(); this.rebuildOptions(0); } },
      { label: `Music: ${pct(st.music)}`, action: () => { st.music = step(st.music); this.app.applySettings(); this.rebuildOptions(1); } },
      { label: `Screen Shake: ${st.shake ? 'On' : 'Off'}`, action: () => { st.shake = !st.shake; this.app.applySettings(); this.rebuildOptions(2); } },
      { label: 'Erase Save Data', hint: 'Cannot be undone', action: () => { this.mode = 'confirm'; this.menu = new Menu([
        { label: 'Yes, erase everything', action: () => { this.app.save = resetSave(); this.app.applySettings(); this.back(); } },
        { label: 'No, keep my progress', action: () => { this.mode = 'options'; this.buildOptions(); } },
      ], 120, 380); } },
      { label: 'Back', action: () => this.back() },
    ], 120, 340);
  }

  rebuildOptions(sel) { this.buildOptions(); this.menu.sel = sel; }

  update(dt) {
    const { input, audio } = this.app;
    this.t += dt;
    this.bg.update(dt, audio);
    if (this.mode === 'press') {
      if (input.clicked || input.hit('Enter') || input.hit('Space')) { audio.unlock(); this.app.applySettings(); audio.setMusic('menu', 45); audio.play('select'); this.mode = 'main'; }
      return;
    }
    if (input.hit('Escape') && this.mode !== 'main') { this.back(); return; }
    this.menu.update(dt, input, audio, this.app.ctx);
  }

  draw(ctx) {
    this.bg.draw(this.app.r);
    const flick = Math.random() < 0.02 ? 0.6 : 1;
    ctx.textAlign = 'left';
    ctx.save(); ctx.globalAlpha = flick;
    ctx.font = `bold 108px ${SERIF}`;
    ctx.fillStyle = 'rgba(0,0,0,0.8)'; ctx.fillText('DEADHOUSE', 112, 206);
    const g = ctx.createLinearGradient(0, 110, 0, 210);
    g.addColorStop(0, '#e8d8c0'); g.addColorStop(0.6, '#b01818'); g.addColorStop(1, '#4a0606');
    ctx.fillStyle = g; ctx.fillText('DEADHOUSE', 108, 200);
    ctx.restore();
    ctx.font = `italic 22px ${SERIF}`; ctx.fillStyle = '#b9a98a';
    ctx.fillText('Nobody leaves the Vale estate.', 114, 240);

    if (this.mode === 'press') {
      const a = 0.5 + Math.sin(this.t * 3) * 0.4;
      ctx.globalAlpha = a;
      title(ctx, 'CLICK OR PRESS ENTER', 114, 420, 26, '#e8dcc2');
      ctx.globalAlpha = 1;
    } else if (this.mode === 'howto') {
      panel(ctx, 100, 280, 640, 320);
      const lines = [
        ['Aim', 'Mouse'], ['Fire', 'Left click (hold for SMG)'], ['Take cover', 'Hold right click, Space or Shift'],
        ['Reload', 'Automatic while in cover'], ['Switch weapon', '1-4, Q / E or mouse wheel'], ['Pause', 'Esc or P'],
      ];
      ctx.font = `bold 20px ${SERIF}`;
      lines.forEach(([a, b], i) => { ctx.fillStyle = '#d9b87a'; ctx.fillText(a, 130, 322 + i * 34); ctx.fillStyle = '#ece2cc'; ctx.fillText(b, 330, 322 + i * 34); });
      ctx.font = `italic 16px ${SERIF}`; ctx.fillStyle = '#b9a98a';
      ctx.fillText('A red marker means that attack will land. Duck before it does.', 130, 548);
      ctx.fillText('Shoot an enemy mid-attack to interrupt it. Don\'t shoot civilians.', 130, 572);
      this.menu.draw(ctx);
    } else {
      if (this.mode === 'difficulty') title(ctx, 'Choose your difficulty', 120, 300, 24, '#d9b87a');
      if (this.mode === 'chapters') title(ctx, 'Chapter Select', 120, 280, 24, '#d9b87a');
      if (this.mode === 'confirm') title(ctx, 'Erase all progress and upgrades?', 120, 330, 24, '#ff8a7a');
      this.menu.draw(ctx);
    }
    ctx.font = `13px ${SERIF}`; ctx.fillStyle = '#6a5e4e'; ctx.textAlign = 'right';
    ctx.fillText('An original arcade cover shooter', 1260, 706);
    cursor(ctx, this.app.input);
  }
}
