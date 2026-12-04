// Software 3D for Canvas 2D: camera transform, near-plane clipping, projection.
// The world draws rooms far-to-near (portal painter's order), so this module only
// needs to transform, clip and fill; it holds no scene graph of its own.

export class Camera {
  constructor() {
    this.x = 0; this.y = 1.6; this.z = 0;
    this.yaw = 0; this.pitch = 0; this.roll = 0;
  }
}

export class Renderer {
  constructor(ctx, w, h) {
    this.ctx = ctx;
    this.w = w; this.h = h;
    this.cx = w / 2; this.cy = h / 2;
    this.f = h * 0.98;
    this.near = 0.08;
    this.cam = new Camera();
    this._a = new Float64Array(3);
    this._in = [];
    this._out = [];
  }

  setCamera(cam) {
    this.cam = cam;
    this.sy = Math.sin(cam.yaw); this.cyw = Math.cos(cam.yaw);
    this.sp = Math.sin(cam.pitch); this.cp = Math.cos(cam.pitch);
    this.sr = Math.sin(cam.roll); this.cr = Math.cos(cam.roll);
  }

  // World -> camera space. Forward is (sin yaw, 0, cos yaw), right is (cos yaw, 0, -sin yaw).
  toCam(x, y, z, out) {
    const c = this.cam;
    const dx = x - c.x, dy = y - c.y, dz = z - c.z;
    const rx = dx * this.cyw - dz * this.sy;
    const rz = dx * this.sy + dz * this.cyw;
    out[0] = rx;
    out[1] = dy * this.cp - rz * this.sp;
    out[2] = dy * this.sp + rz * this.cp;
    return out;
  }

  projX(x, y, z) {
    const u = x / z, v = y / z;
    return this.cx + (u * this.cr - v * this.sr) * this.f;
  }
  projY(x, y, z) {
    const u = x / z, v = y / z;
    return this.cy - (u * this.sr + v * this.cr) * this.f;
  }

  // Returns screen info for a world point, or null when behind the camera.
  point(x, y, z) {
    const a = this.toCam(x, y, z, this._a);
    if (a[2] < this.near) return null;
    return { x: this.projX(a[0], a[1], a[2]), y: this.projY(a[0], a[1], a[2]), z: a[2], s: this.f / a[2] };
  }

  depth(x, y, z) {
    return this.toCam(x, y, z, this._a)[2];
  }

  // Unit-length world ray through a screen pixel (for grenades hitting floors/walls).
  screenRay(sx, sy) {
    let u = (sx - this.cx) / this.f, v = -(sy - this.cy) / this.f;
    const uu = u * this.cr + v * this.sr, vv = -u * this.sr + v * this.cr;
    u = uu; v = vv;
    // camera space dir (u, v, 1) -> undo pitch -> undo yaw
    const cy = v * this.cp + 1 * this.sp;
    const cz = -v * this.sp + 1 * this.cp;
    const wx = u * this.cyw + cz * this.sy;
    const wz = -u * this.sy + cz * this.cyw;
    const len = Math.hypot(wx, cy, wz);
    return [wx / len, cy / len, wz / len];
  }

  // verts: flat world array [x,y,z, x,y,z, ...]. Fills the clipped polygon; returns true if drawn.
  fillWorldPoly(verts, fill, stroke = true) {
    const n = verts.length / 3;
    const inp = this._in;
    inp.length = 0;
    let anyFront = false;
    for (let i = 0; i < n; i++) {
      const a = this.toCam(verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2], [0, 0, 0]);
      if (a[2] >= this.near) anyFront = true;
      inp.push(a);
    }
    if (!anyFront) return false;
    const pts = this.clipNear(inp);
    if (pts.length < 3) return false;
    const ctx = this.ctx;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const x = this.projX(p[0], p[1], p[2]), y = this.projY(p[0], p[1], p[2]);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) { ctx.strokeStyle = fill; ctx.lineWidth = 1; ctx.stroke(); }
    return true;
  }

  clipNear(pts) {
    const out = this._out;
    out.length = 0;
    const near = this.near;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const ain = a[2] >= near, bin = b[2] >= near;
      if (ain) out.push(a);
      if (ain !== bin) {
        const t = (near - a[2]) / (b[2] - a[2]);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, near]);
      }
    }
    return out.slice();
  }

  // Draws a world-space line segment (used for beams, mullions, tendrils).
  line(x1, y1, z1, x2, y2, z2, style, width) {
    const a = this.toCam(x1, y1, z1, [0, 0, 0]);
    const b = this.toCam(x2, y2, z2, [0, 0, 0]);
    if (a[2] < this.near && b[2] < this.near) return;
    const pts = this.clipNear([a, b, b]);
    if (pts.length < 2) return;
    const p = pts[0], q = pts[pts.length - 1];
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(this.projX(p[0], p[1], p[2]), this.projY(p[0], p[1], p[2]));
    ctx.lineTo(this.projX(q[0], q[1], q[2]), this.projY(q[0], q[1], q[2]));
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}
