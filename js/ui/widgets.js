// Menu widget and shared text drawing for front-end screens.
export const SERIF = 'Georgia, "Times New Roman", serif';

export class Menu {
  constructor(items, x, y, opt = {}) {
    this.items = items; // {label, action, disabled?, hint?}
    this.x = x; this.y = y;
    this.gap = opt.gap ?? 52;
    this.size = opt.size ?? 30;
    this.align = opt.align ?? 'left';
    this.sel = items.findIndex((i) => !i.disabled);
    this.t = 0;
  }

  bounds(i, ctx) {
    ctx.font = `bold ${this.size}px ${SERIF}`;
    const w = ctx.measureText(this.items[i].label).width;
    const x0 = this.align === 'center' ? this.x - w / 2 : this.x;
    return { x0: x0 - 16, x1: x0 + w + 16, y0: this.y + i * this.gap - this.size, y1: this.y + i * this.gap + 12 };
  }

  update(dt, input, audio, ctx) {
    this.t += dt;
    const n = this.items.length;
    const move = (d) => {
      let k = this.sel;
      for (let s = 0; s < n; s++) { k = (k + d + n) % n; if (!this.items[k].disabled) break; }
      if (k !== this.sel) { this.sel = k; audio.play('ui'); }
    };
    if (input.hit('ArrowDown') || input.hit('KeyS')) move(1);
    if (input.hit('ArrowUp') || input.hit('KeyW')) move(-1);
    let hover = -1;
    for (let i = 0; i < n; i++) {
      const b = this.bounds(i, ctx);
      if (input.x >= b.x0 && input.x <= b.x1 && input.y >= b.y0 && input.y <= b.y1) hover = i;
    }
    if (hover >= 0 && hover !== this.sel && !this.items[hover].disabled && (this.lastMx !== input.x || this.lastMy !== input.y)) { this.sel = hover; audio.play('ui'); }
    this.lastMx = input.x; this.lastMy = input.y;
    const item = this.items[this.sel];
    const click = input.clicked && hover === this.sel;
    if (item && !item.disabled && (click || input.hit('Enter') || input.hit('Space'))) {
      audio.play('select');
      item.action();
      return true;
    }
    return false;
  }

  draw(ctx) {
    ctx.textAlign = this.align;
    this.items.forEach((it, i) => {
      const y = this.y + i * this.gap;
      const sel = i === this.sel;
      ctx.font = `bold ${this.size}px ${SERIF}`;
      if (sel) {
        const b = this.bounds(i, ctx);
        const g = ctx.createLinearGradient(b.x0, 0, b.x1, 0);
        g.addColorStop(0, 'rgba(140,20,20,0)'); g.addColorStop(0.2, 'rgba(140,20,20,0.55)'); g.addColorStop(0.8, 'rgba(140,20,20,0.55)'); g.addColorStop(1, 'rgba(140,20,20,0)');
        ctx.fillStyle = g; ctx.fillRect(b.x0 - 20, b.y0 + 2, b.x1 - b.x0 + 40, b.y1 - b.y0);
      }
      ctx.fillStyle = it.disabled ? '#5a5048' : sel ? '#fff4e0' : '#c8b898';
      ctx.fillText(it.label, this.x, y);
      if (sel && it.hint) {
        ctx.font = `italic 16px ${SERIF}`; ctx.fillStyle = '#a89878';
        ctx.fillText(it.hint, this.x, y + 22);
      }
    });
  }
}

export function title(ctx, text, x, y, size, col = '#f1e4c8') {
  ctx.font = `bold ${size}px ${SERIF}`;
  ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillText(text, x + 3, y + 3);
  ctx.fillStyle = col; ctx.fillText(text, x, y);
}

export function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,8,6,0.88)'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#6b5434'; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
}

export function cursor(ctx, input) {
  ctx.save();
  ctx.translate(input.x, input.y);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ff3a2a'; ctx.beginPath(); ctx.arc(0, 0, 2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
