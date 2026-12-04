// In-game wrapper (pause / game over), chapter results, Armory shop, ending + credits.
import { Menu, title, panel, cursor, SERIF } from './widgets.js';
import { UPGRADES, rankFor } from '../game/save.js';
import { CHAPTERS } from '../game/levels/index.js';
import { Dialogue } from '../game/dialogue.js';
import { SCENES, CREDITS } from '../game/story.js';
import { Backdrop } from './title.js';
import { clamp } from '../engine/math.js';

export class PlayScreen {
  constructor(app, session) {
    this.app = app; this.session = session; this.paused = false; this.over = null;
  }

  pause() {
    this.paused = true;
    this.app.audio.setMusic('none');
    this.menu = new Menu([
      { label: 'Resume', action: () => this.resume() },
      { label: 'Restart Chapter', action: () => this.app.startChapter(this.session.index) },
      { label: `Screen Shake: ${this.app.save.settings.shake ? 'On' : 'Off'}`, action: () => { this.app.save.settings.shake = !this.app.save.settings.shake; this.app.applySettings(); this.pause(); this.menu.sel = 2; } },
      { label: 'Quit to Title', action: () => this.app.goTitle() },
    ], 640, 330, { align: 'center' });
  }

  resume() {
    this.paused = false;
    const s = this.session;
    this.app.audio.setMusic(s.phase === 'boss' ? 'boss' : s.phase === 'combat' ? 'combat' : 'ambient');
  }

  gameOver() {
    this.over = { t: 0, count: 10 };
    this.menu = new Menu([
      { label: 'Continue', hint: 'Resume here with full vitality. Score is halved.', action: () => { this.over = null; this.session.continueRun(); } },
      { label: 'Restart Chapter', action: () => this.app.startChapter(this.session.index) },
      { label: 'Quit to Title', action: () => this.app.goTitle() },
    ], 640, 420, { align: 'center' });
  }

  update(dt) {
    const { input, audio } = this.app;
    if (this.over) {
      this.over.t += dt;
      this.over.count -= dt;
      if (this.over.count <= 0) { this.app.goTitle(); return; }
      if (this.over.t > 1.2) this.menu.update(dt, input, audio, this.app.ctx);
      this.session.world.update(dt * 0.2, audio);
      this.session.particles.update(dt * 0.2);
      return;
    }
    if (this.paused) {
      if (input.hit('Escape') || input.hit('KeyP')) { this.resume(); return; }
      this.menu.update(dt, input, audio, this.app.ctx);
      return;
    }
    if ((input.hit('Escape') || input.hit('KeyP')) && !this.session.dialogue) { this.pause(); return; }
    this.session.update(dt);
  }

  draw(ctx) {
    this.session.render(ctx);
    if (this.paused) {
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(0, 0, 1280, 720);
      ctx.textAlign = 'center'; title(ctx, 'PAUSED', 640, 250, 64);
      this.menu.draw(ctx);
      cursor(ctx, this.app.input);
    }
    if (this.over) {
      const a = clamp(this.over.t / 1.2, 0, 1);
      ctx.fillStyle = `rgba(60,0,0,${0.7 * a})`; ctx.fillRect(0, 0, 1280, 720);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      title(ctx, 'YOU DIED', 640, 250, 96, '#d01818');
      ctx.font = `bold 40px ${SERIF}`; ctx.fillStyle = '#f1e4c8';
      ctx.fillText(`CONTINUE? ${Math.ceil(this.over.count)}`, 640, 330);
      ctx.globalAlpha = 1;
      if (this.over.t > 1.2) this.menu.draw(ctx);
      cursor(ctx, this.app.input);
    }
  }
}

export class ResultsScreen {
  constructor(app, index, res, earned, rank) {
    this.app = app; this.index = index; this.res = res; this.earned = earned; this.rank = rank; this.t = 0;
    const last = index >= CHAPTERS.length - 1;
    this.menu = new Menu([
      { label: last ? 'Finale' : `Continue to ${CHAPTERS[index + 1].title}`, action: () => (last ? this.app.showEnding() : this.app.startChapter(index + 1)) },
      { label: 'Visit the Armory', hint: 'Spend salvage on upgrades', action: () => this.app.openShop(() => this.app.showResultsAgain(this)) },
      { label: 'Quit to Title', action: () => this.app.goTitle() },
    ], 640, 560, { align: 'center', size: 26, gap: 44 });
    this.app.audio.setMusic('victory');
  }

  update(dt) {
    this.t += dt;
    if (this.t > 1.5) this.menu.update(dt, this.app.input, this.app.audio, this.app.ctx);
    if (this.t > 0.2 && this.t < 3.3 && Math.floor(this.t * 20) !== Math.floor((this.t - dt) * 20)) this.app.audio.play('tick', { vol: 0.3 });
  }

  draw(ctx) {
    ctx.fillStyle = '#0b0806'; ctx.fillRect(0, 0, 1280, 720);
    const g = ctx.createRadialGradient(640, 300, 50, 640, 300, 700);
    g.addColorStop(0, 'rgba(90,20,16,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 720);
    const ch = CHAPTERS[this.index], r = this.res;
    ctx.textAlign = 'center';
    title(ctx, `${ch.title.toUpperCase()} COMPLETE`, 640, 90, 44);
    ctx.font = `italic 22px ${SERIF}`; ctx.fillStyle = '#b9a98a'; ctx.fillText(ch.name, 640, 124);
    const k = (i) => clamp((this.t - 0.2 - i * 0.35) / 0.5, 0, 1);
    const rows = [
      ['Score', Math.round(r.score * k(0))],
      ['Kills', Math.round(r.kills * k(1))],
      ['Headshots', Math.round(r.heads * k(2))],
      ['Accuracy', `${Math.round(r.accuracy * 100 * k(3))}%`],
      ['Damage Taken', Math.round(r.damage * k(4))],
      ['Time', `${Math.floor(r.time / 60)}:${String(Math.floor(r.time % 60)).padStart(2, '0')}`],
      ['Salvage Earned', `+${Math.round(this.earned * k(6))}`],
    ];
    panel(ctx, 340, 160, 600, 330);
    rows.forEach(([a, b], i) => {
      ctx.globalAlpha = k(i);
      ctx.font = `bold 22px ${SERIF}`; ctx.textAlign = 'left'; ctx.fillStyle = '#d9b87a'; ctx.fillText(a, 380, 205 + i * 40);
      ctx.textAlign = 'right'; ctx.fillStyle = '#f1e4c8'; ctx.fillText(String(b), 760, 205 + i * 40);
      ctx.globalAlpha = 1;
    });
    if (this.t > 3) {
      const s = 1 + Math.max(0, 1 - (this.t - 3) * 4) * 1.5;
      ctx.save(); ctx.translate(850, 330); ctx.scale(s, s);
      ctx.textAlign = 'center'; ctx.font = `bold 120px ${SERIF}`;
      ctx.fillStyle = { S: '#ffd24a', A: '#e8c070', B: '#c8b898', C: '#a08a70', D: '#806050' }[this.rank];
      ctx.fillText(this.rank, 0, 40);
      ctx.font = `bold 16px ${SERIF}`; ctx.fillStyle = '#b9a98a'; ctx.fillText('RANK', 0, -70);
      ctx.restore();
    }
    if (this.t > 1.5) this.menu.draw(ctx);
    cursor(ctx, this.app.input);
  }
}

export function computeResults(res) {
  const rank = rankFor(res);
  const earned = Math.floor(res.score / 40) + res.salvage + { S: 500, A: 300, B: 150, C: 60, D: 0 }[rank];
  return { rank, earned };
}

export class ShopScreen {
  constructor(app, onDone) {
    this.app = app; this.onDone = onDone; this.t = 0; this.msg = ''; this.msgT = 0;
    this.build();
  }

  build(sel = 0) {
    const s = this.app.save;
    const items = UPGRADES.map((u) => {
      const lvl = s.upgrades[u.id] || 0;
      const maxed = lvl >= u.costs.length;
      return {
        label: `${u.name}  ${'◆'.repeat(lvl)}${'◇'.repeat(u.costs.length - lvl)}`,
        hint: maxed ? `${u.desc}  (Fully upgraded)` : `${u.desc}  Cost: ${u.costs[lvl]}`,
        action: () => this.buy(u),
      };
    });
    items.push({ label: 'Done', action: () => this.onDone() });
    this.menu = new Menu(items, 120, 190, { size: 22, gap: 54 });
    this.menu.sel = sel;
  }

  buy(u) {
    const s = this.app.save, lvl = s.upgrades[u.id] || 0;
    const sel = this.menu.sel;
    if (lvl >= u.costs.length) { this.msg = 'Already fully upgraded.'; this.app.audio.play('deny'); }
    else if (s.salvage < u.costs[lvl]) { this.msg = 'Not enough salvage.'; this.app.audio.play('deny'); }
    else {
      s.salvage -= u.costs[lvl];
      s.upgrades[u.id] = lvl + 1;
      this.app.persist();
      this.msg = `${u.name} upgraded.`;
      this.app.audio.play('buy');
    }
    this.msgT = 2;
    this.build(sel);
  }

  update(dt) {
    this.t += dt; this.msgT -= dt;
    if (this.app.input.hit('Escape')) { this.onDone(); return; }
    this.menu.update(dt, this.app.input, this.app.audio, this.app.ctx);
  }

  draw(ctx) {
    ctx.fillStyle = '#0d0a08'; ctx.fillRect(0, 0, 1280, 720);
    ctx.strokeStyle = 'rgba(120,90,50,0.15)';
    for (let i = 0; i < 30; i++) { ctx.beginPath(); ctx.moveTo(0, i * 26); ctx.lineTo(1280, i * 26 + 10); ctx.stroke(); }
    ctx.textAlign = 'left';
    title(ctx, 'THE ARMORY', 120, 100, 52);
    ctx.font = `italic 18px ${SERIF}`; ctx.fillStyle = '#b9a98a';
    ctx.fillText('Teo keeps the van stocked. Salvage buys what the Foundation won\'t.', 122, 132);
    ctx.textAlign = 'right'; ctx.font = `bold 30px ${SERIF}`; ctx.fillStyle = '#e6c860';
    ctx.fillText(`${this.app.save.salvage} SALVAGE`, 1160, 100);
    this.menu.draw(ctx);
    if (this.msgT > 0) { ctx.textAlign = 'right'; ctx.font = `bold 20px ${SERIF}`; ctx.fillStyle = '#ffd890'; ctx.fillText(this.msg, 1160, 140); }
    cursor(ctx, this.app.input);
  }
}

export class EndingScreen {
  constructor(app) {
    this.app = app; this.t = 0; this.stage = 'talk';
    this.bg = new Backdrop(0);
    this.bg.walkers = [];
    this.bg.world.pal = { ...this.bg.world.pal, storm: false, sky: [[40, 30, 50], [190, 110, 70]], ambient: [0.5, 0.42, 0.38], fog: [70, 50, 50] };
    this.dialogue = new Dialogue(SCENES.ending, () => { this.stage = 'credits'; this.t = 0; app.audio.setMusic('menu'); });
    app.audio.setMusic('victory');
  }
  update(dt) {
    this.t += dt;
    this.bg.update(dt, this.app.audio);
    if (this.stage === 'talk') this.dialogue.update(dt, this.app.input, this.app.audio);
    else if (this.t > 26 || (this.t > 3 && (this.app.input.clicked || this.app.input.hit('Escape') || this.app.input.hit('Enter')))) this.app.goTitle();
  }
  draw(ctx) {
    this.bg.draw(this.app.r);
    if (this.stage === 'talk') { this.dialogue.draw(ctx); cursor(ctx, this.app.input); return; }
    ctx.fillStyle = `rgba(0,0,0,${Math.min(0.75, this.t * 0.3)})`; ctx.fillRect(0, 0, 1280, 720);
    ctx.textAlign = 'center';
    const y0 = 760 - this.t * 42;
    CREDITS.forEach(([a, b], i) => {
      const y = y0 + i * 110;
      if (i === 0) { title(ctx, a, 640, y, 84, '#c41818'); return; }
      ctx.font = `bold 26px ${SERIF}`; ctx.fillStyle = '#d9b87a'; ctx.fillText(a, 640, y);
      ctx.font = `italic 22px ${SERIF}`; ctx.fillStyle = '#ece2cc'; ctx.fillText(b, 640, y + 34);
    });
    const endY = y0 + CREDITS.length * 110 + 120;
    title(ctx, 'THE END', 640, Math.max(360, endY), 64);
  }
}
