// DeadHouse entry point: owns the canvas, input, audio, save data and the active screen.
import { Renderer } from './engine/renderer3d.js';
import { Input } from './engine/input.js';
import { audio } from './engine/audio.js';
import { loadSave, writeSave, loadoutCarry } from './game/save.js';
import { Session } from './game/session.js';
import { CHAPTERS } from './game/levels/index.js';
import { TitleScreen } from './ui/title.js';
import { View } from './xr/view.js';
import { PlayScreen, ResultsScreen, ShopScreen, EndingScreen, computeResults } from './ui/screens.js';

class App {
  constructor(canvas, glCanvas) {
    this.canvas = canvas;
    this.glCanvas = glCanvas;
    this.ctx = canvas.getContext('2d');
    this.r = new Renderer(this.ctx, 1280, 720);
    this.input = new Input(canvas);
    this.audio = audio;
    this.save = loadSave();
    this.applySettings();
    this.screen = new TitleScreen(this);
    this.error = null;
    this.view = new View(this, glCanvas, canvas);
    this.setupVRButton();
    canvas.addEventListener('mousedown', () => audio.unlock());
    canvas.addEventListener('touchstart', () => audio.unlock());
    window.addEventListener('resize', () => this.fit());
    this.fit();
    this.last = performance.now();
    this.view.renderer.setAnimationLoop((t) => this.frame(t));
  }

  async setupVRButton() {
    const btn = document.getElementById('vr'), note = document.getElementById('vrnote');
    if (!navigator.xr) {
      note.textContent = window.isSecureContext ? 'WebXR not available in this browser — desktop mode.' : 'VR needs https:// or localhost.';
      note.style.display = 'block';
      return;
    }
    const ok = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
    if (!ok) { note.textContent = 'No VR headset detected — desktop mode.'; note.style.display = 'block'; return; }
    btn.style.display = 'block';
    btn.onclick = () => { this.audio.unlock(); this.view.enterVR().catch((e) => { note.textContent = 'Could not start VR: ' + e.message; note.style.display = 'block'; }); };
    // Installed as a Quest app (immersive PWA): launching the app counts as the user gesture,
    // so go straight into VR. If the browser refuses, the ENTER VR button stays available.
    const installed = window.getDigitalGoodsService !== undefined || window.matchMedia('(display-mode: standalone)').matches;
    if (installed) this.view.enterVR().catch(() => {});
  }

  get settings() { return this.save.settings; }

  fit() {
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    const w = Math.floor(1280 * s), h = Math.floor(720 * s);
    for (const c of [this.canvas, this.glCanvas]) { c.style.width = `${w}px`; c.style.height = `${h}px`; }
    const stage = this.canvas.parentElement;
    stage.style.width = `${w}px`; stage.style.height = `${h}px`;
    if (this.view) this.view.resize(w, h);
  }

  applySettings() { this.audio.setVolumes(this.settings.sfx, this.settings.music); this.persist(); }
  persist() { writeSave(this.save); }

  newGame(difficulty) {
    this.save.difficulty = difficulty;
    this.save.next = 0;
    this.save.carry = {};
    this.persist();
    this.startChapter(0);
  }

  startChapter(i) {
    this.audio.unlock();
    const carry = { ...loadoutCarry(this.save.upgrades) };
    if (i === this.save.next) for (const [k, v] of Object.entries(this.save.carry || {})) carry[k] = (carry[k] || 0) + v;
    const session = new Session(this, i, { upgrades: this.save.upgrades, difficulty: this.save.difficulty, carry });
    this.screen = new PlayScreen(this, session);
  }

  onPlayerDied() { if (this.screen instanceof PlayScreen) this.screen.gameOver(); }

  onChapterComplete(session, res) {
    const i = session.index;
    const { rank, earned } = computeResults(res);
    const s = this.save;
    s.salvage += earned;
    if (!s.best[i] || s.best[i].score < res.score) s.best[i] = { score: res.score, rank };
    s.unlocked = Math.max(s.unlocked, Math.min(CHAPTERS.length, i + 2));
    if (i + 1 < CHAPTERS.length) { s.next = i + 1; s.carry = session.player.carry(); } else { s.next = 0; s.carry = {}; s.cleared = true; }
    this.persist();
    this.screen = new ResultsScreen(this, i, res, earned, rank);
  }

  openShop(onDone) { this.screen = new ShopScreen(this, onDone); }
  showResultsAgain(rs) { this.screen = rs; }
  showEnding() { this.screen = new EndingScreen(this); }

  goTitle() {
    this.audio.setMusic('menu', 45);
    const t = new TitleScreen(this);
    t.mode = 'main';
    this.screen = t;
  }

  frame(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    try {
      if (!this.error) {
        this.view.beginFrame();
        this.screen.update(dt);
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.globalAlpha = 1;
        this.ctx.globalCompositeOperation = 'source-over';
        this.ctx.clearRect(0, 0, 1280, 720);
        this.screen.draw(this.ctx);
        this.view.render();
      }
    } catch (e) {
      this.error = e;
      console.error(e);
    }
    if (this.error) this.drawError();
    this.input.endFrame();
    this.audio.update();
  }

  drawError() {
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = 'rgba(40,0,0,0.92)'; c.fillRect(0, 0, 1280, 720);
    c.fillStyle = '#fff'; c.font = '18px monospace'; c.textAlign = 'left';
    c.fillText('DeadHouse hit an error:', 40, 60);
    String(this.error.stack || this.error).split('\n').slice(0, 14).forEach((l, i) => c.fillText(l, 40, 100 + i * 24));
  }
}

window.deadhouse = new App(document.getElementById('game'), document.getElementById('gl'));
