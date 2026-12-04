// Draws the 2D overlay for a session: post effects, HUD, radio, dialogue and prompts.
// The world, enemies, weapon and cover are rendered in 3D by xr/view.js.

let grain = null, vignette = null;

export function renderSession(g, ctx) {
  if (!g.inVR) postFx(ctx, g);
  if (g.phase !== 'intro' && g.phase !== 'bossIntro' && g.phase !== 'outro') g.hud.draw(ctx, g);
  g.radioBox.draw(ctx);
  if (g.dialogue) g.dialogue.draw(ctx);
  if (g.phase === 'moving' && !g.inVR) drawMovingHint(ctx, g);
}

function drawMovingHint(ctx, g) {
  const a = 0.5 + Math.sin(g.world.time * 5) * 0.3;
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = '#e8dcc2'; ctx.font = 'italic bold 22px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('MOVING UP ▸', 640, 640);
  ctx.restore();
}

function postFx(ctx, g) {
  if (!vignette) {
    vignette = ctx.createRadialGradient(640, 360, 260, 640, 360, 820);
    vignette.addColorStop(0, 'rgba(0,0,0,0)'); vignette.addColorStop(1, 'rgba(0,0,0,0.7)');
  }
  ctx.fillStyle = vignette; ctx.fillRect(0, 0, 1280, 720);
  if (!grain) {
    grain = document.createElement('canvas'); grain.width = grain.height = 256;
    const x = grain.getContext('2d'), img = x.createImageData(256, 256);
    for (let i = 0; i < img.data.length; i += 4) { const v = Math.random() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 18; }
    x.putImageData(img, 0, 0);
  }
  const ox = Math.random() * 256, oy = Math.random() * 256;
  ctx.save();
  ctx.translate(-ox, -oy);
  ctx.fillStyle = ctx.createPattern(grain, 'repeat');
  ctx.fillRect(0, 0, 1280 + 256, 720 + 256);
  ctx.restore();
  if (g.timeScale < 1) { ctx.fillStyle = 'rgba(255,240,220,0.06)'; ctx.fillRect(0, 0, 1280, 720); }
}
