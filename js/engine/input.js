// Mouse / keyboard / touch input mapped into the 1280x720 logical canvas space.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.x = canvas.width / 2;
    this.y = canvas.height / 2;
    this.down = false;        // primary fire held
    this.clicked = false;     // primary fire pressed this frame
    this.coverMouse = false;  // right mouse held
    this.keys = new Set();
    this.pressed = new Set(); // keys pressed this frame
    this.wheel = 0;
    this.touchCover = false;
    this.hasTouch = false;
    this.vrCover = false;     // set by the XR view (ducking or grip)

    const toLocal = (cx, cy) => {
      const r = canvas.getBoundingClientRect();
      this.x = ((cx - r.left) / r.width) * canvas.width;
      this.y = ((cy - r.top) / r.height) * canvas.height;
    };
    canvas.addEventListener('mousemove', (e) => toLocal(e.clientX, e.clientY));
    canvas.addEventListener('mousedown', (e) => {
      toLocal(e.clientX, e.clientY);
      if (e.button === 0) { this.down = true; this.clicked = true; }
      if (e.button === 2) this.coverMouse = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.down = false;
      if (e.button === 2) this.coverMouse = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.down = false; this.coverMouse = false; });

    // Touch: tap/drag to aim and fire; the lower-left zone is a hold-to-cover pedal.
    const coverZone = (x, y) => x < 230 && y > canvas.height - 230;
    const handleTouches = (e) => {
      e.preventDefault();
      this.hasTouch = true;
      let fire = false, cover = false;
      for (const t of e.touches) {
        const r = canvas.getBoundingClientRect();
        const lx = ((t.clientX - r.left) / r.width) * canvas.width;
        const ly = ((t.clientY - r.top) / r.height) * canvas.height;
        if (coverZone(lx, ly)) cover = true;
        else { fire = true; this.x = lx; this.y = ly; }
      }
      if (fire && !this.down) this.clicked = true;
      this.down = fire;
      this.touchCover = cover;
    };
    canvas.addEventListener('touchstart', handleTouches, { passive: false });
    canvas.addEventListener('touchmove', handleTouches, { passive: false });
    canvas.addEventListener('touchend', handleTouches, { passive: false });
  }

  get cover() {
    return this.vrCover || this.coverMouse || this.touchCover || this.keys.has('Space') || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  hit(code) { return this.pressed.has(code); }
  anyConfirm() { return this.clicked || this.hit('Enter') || this.hit('Space') || this.hit('KeyE'); }

  endFrame() {
    this.clicked = false;
    this.pressed.clear();
    this.wheel = 0;
  }
}
