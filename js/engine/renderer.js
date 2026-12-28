import { PALETTE, LIMITS, PERFORMANCE_MODES } from '../config.js';
import { horizon } from './forces.js';

const TAU = Math.PI * 2;
const RAMPS = {
  ultraviolet: ['#5B21D6', '#8B00FF', '#A855F7', '#C4A1FF'],
  spectral: ['#FF4D6D', '#FF9F45', '#FFE066', '#5CFFB0', '#4DD8FF', '#6C7BFF', '#B066FF', '#FF5CD6'],
  thermal: ['#6B0F1A', '#B3171D', '#FF4A1C', '#FF9B21', '#FFD84D', '#FFF6D6'],
  velocity: ['#6D4BC4', '#C4A1FF', '#FF66CC', '#FF007F', '#F5EFFF'],
};

export function particleColor(p, mode, materials) {
  if (mode === 'plasma') {
    const fast = p.vx * p.vx + p.vy * p.vy > 90000;
    const base = p.color || materials[p.material].color;
    return fast && p.material === 'plasma' ? PALETTE.pink : base;
  }
  if (mode === 'charge') return p.charge > 0 ? '#FF007F' : p.charge < 0 ? '#5B8CFF' : '#8D8599';
  if (mode === 'monochrome') return PALETTE.white;
  const ramp = RAMPS[mode] || RAMPS.velocity;
  if (mode === 'spectral' || mode === 'ultraviolet') return ramp[p.id % ramp.length];
  return ramp[Math.min(ramp.length - 1, Math.floor(Math.hypot(p.vx, p.vy) / 70))];
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.bg = document.createElement('canvas');
    this.sprites = new Map();
    this.dpr = 1; this.width = 0; this.height = 0;
    this.grid = true; this.colorMode = 'plasma'; this.mode = 'balanced'; this.reduced = 0; this.still = false;
  }

  resize(width, height) {
    const dpr = Math.min(window.devicePixelRatio || 1, PERFORMANCE_MODES[this.mode].dpr);
    if (width === this.width && height === this.height && dpr === this.dpr) return;
    this.width = width; this.height = height; this.dpr = dpr;
    this.canvas.width = Math.round(width * dpr); this.canvas.height = Math.round(height * dpr);
    this.paintBackground();
  }

  /** Gradients, grid and vignette are painted once and blitted every frame. */
  paintBackground() {
    const { width: w, height: h, dpr } = this, b = this.bg;
    b.width = this.canvas.width; b.height = this.canvas.height;
    const c = b.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = PALETTE.void; c.fillRect(0, 0, w, h);
    const glow = (x, y, r, color) => {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color); g.addColorStop(1, 'rgba(9,7,15,0)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    };
    glow(w * 0.5, h * 0.5, Math.max(w, h) * 0.62, 'rgba(37,17,61,0.8)');
    glow(w * 0.12, h * 0.9, Math.max(w, h) * 0.45, 'rgba(139,0,255,0.10)');
    glow(w * 0.9, h * 0.08, Math.max(w, h) * 0.4, 'rgba(255,0,127,0.07)');
    if (this.grid) {
      c.lineWidth = 1;
      for (let x = (w / 2) % 40, i = 0; x < w; x += 40, i++) line(c, x, 0, x, h, 'rgba(196,161,255,0.055)');
      for (let y = (h / 2) % 40; y < h; y += 40) line(c, 0, y, w, y, 'rgba(196,161,255,0.055)');
      c.strokeStyle = 'rgba(196,161,255,0.09)';
      for (let r = 100; r < Math.min(w, h) * 0.55; r += 100) { c.beginPath(); c.arc(w / 2, h / 2, r, 0, TAU); c.stroke(); }
      for (let x = 0; x < w; x += 10) line(c, x, h, x, h - (x % 50 ? 4 : 9), 'rgba(196,161,255,0.25)');
      for (let y = 0; y < h; y += 10) line(c, 0, y, y % 50 ? 4 : 9, y, 'rgba(196,161,255,0.25)');
    }
    const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.55)');
    c.fillStyle = v; c.fillRect(0, 0, w, h);
  }

  sprite(color) {
    let s = this.sprites.get(color);
    if (s) return s;
    if (this.sprites.size > 80) this.sprites.clear();
    s = document.createElement('canvas'); s.width = s.height = 64;
    const c = s.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, color); g.addColorStop(0.16, color); g.addColorStop(0.3, color + '55'); g.addColorStop(1, color + '00');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    this.sprites.set(color, s);
    return s;
  }

  draw(world, ui = {}) {
    const c = this.ctx, perf = PERFORMANCE_MODES[this.mode];
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    c.drawImage(this.bg, 0, 0);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const t = this.still ? 0 : world.time;
    for (const f of world.fields) this.field(c, f, t, world, ui.selected === f);

    const list = world.particles.list;
    const s = world.settings;
    const trail = Math.round(s.trail * perf.trail * (this.reduced ? 0.4 : 1));
    const groups = new Map();
    for (const p of list) {
      const color = particleColor(p, this.colorMode, world.materials);
      let g = groups.get(color);
      if (!g) groups.set(color, g = []);
      g.push(p);
    }

    c.globalCompositeOperation = 'lighter';
    c.lineCap = 'round';
    if (trail > 1) for (const [color, g] of groups) {
      // Two passes per colour: a faint long tail and a brighter head.
      for (let pass = 0; pass < 2; pass++) {
        c.beginPath();
        for (const p of g) {
          const len = Math.min(p.len, Math.round(trail * world.materials[p.material].trail * (pass ? 0.45 : 1)), LIMITS.maxTrail);
          if (len < 1) continue;
          c.moveTo(p.x, p.y);
          let lx = p.x, ly = p.y;
          for (let k = 1; k <= len; k++) {
            const i = ((p.head - k + LIMITS.maxTrail) % LIMITS.maxTrail) * 2, x = p.trail[i], y = p.trail[i + 1];
            if (Math.abs(x - lx) + Math.abs(y - ly) > 80) break;
            c.lineTo(x, y); lx = x; ly = y;
          }
        }
        c.strokeStyle = color; c.lineWidth = pass ? 1.4 : 1; c.globalAlpha = pass ? 0.3 : 0.14;
        c.stroke();
      }
    }

    const glow = s.glow * perf.glow * (this.reduced > 1 ? 0 : 1);
    for (const [color, g] of groups) {
      if (glow > 0.05) {
        const sprite = this.sprite(color);
        c.globalAlpha = Math.min(1, 0.55 * glow);
        for (const p of g) { const d = p.r * (5 + glow * 2); c.drawImage(sprite, p.x - d / 2, p.y - d / 2, d, d); }
      }
      c.globalAlpha = 0.95; c.fillStyle = color;
      c.beginPath();
      for (const p of g) { c.moveTo(p.x + p.r, p.y); c.arc(p.x, p.y, p.r, 0, TAU); }
      c.fill();
    }

    c.globalAlpha = 1;
    for (const e of world.effects) {
      const k = 1 - e.age / e.ttl;
      c.globalAlpha = Math.max(0, k) * 0.8;
      if (e.type === 'ring') {
        c.strokeStyle = PALETTE.pink; c.lineWidth = 1 + 4 * k;
        c.beginPath(); c.arc(e.x, e.y, e.radius * (1 - k * k), 0, TAU); c.stroke();
      } else line(c, e.x, e.y, e.x - e.vx * 0.04, e.y - e.vy * 0.04, PALETTE.white);
    }

    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    c.lineWidth = 1.5;
    c.strokeStyle = PALETTE.lavender;
    c.beginPath();
    for (const p of list) if (p.frozen) { c.moveTo(p.x + p.r + 2.5, p.y); c.arc(p.x, p.y, p.r + 2.5, 0, TAU); }
    c.stroke();
    for (const f of world.fields) if (f.type === 'blackhole') this.core(c, f, t);
    for (const w of world.walls) {
      c.lineCap = 'round';
      c.lineWidth = w.thickness + 4; line(c, w.x1, w.y1, w.x2, w.y2, ui.selected === w ? 'rgba(245,239,255,0.6)' : 'rgba(139,0,255,0.3)');
      c.lineWidth = w.thickness; line(c, w.x1, w.y1, w.x2, w.y2, '#4A2378');
      c.lineWidth = 1; line(c, w.x1, w.y1, w.x2, w.y2, PALETTE.lavender);
    }
    if (ui.overlay) ui.overlay(c);
  }

  core(c, f, t) {
    const h = horizon(f);
    c.save(); c.translate(f.x, f.y);
    c.fillStyle = '#030206'; c.beginPath(); c.arc(0, 0, h, 0, TAU); c.fill();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = PALETTE.white; c.lineWidth = 1; c.globalAlpha = 0.8;
    c.beginPath(); c.arc(0, 0, h + 2, 0, TAU); c.stroke();
    // Lensing-inspired arc bent over the top of the core.
    c.strokeStyle = PALETTE.magenta; c.lineWidth = 3;
    c.beginPath(); c.ellipse(0, -2, h * 1.45, h * 1.35, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
    for (let i = 0; i < 4; i++) {
      c.strokeStyle = i % 2 ? PALETTE.ultra : PALETTE.magenta;
      c.lineWidth = 3 - i * 0.5; c.globalAlpha = 0.75 - i * 0.14;
      c.setLineDash([18 + i * 7, 7 + i * 4]); c.lineDashOffset = -t * (45 - i * 8);
      c.beginPath(); c.ellipse(0, 0, h * (1.9 + i * 0.55), h * (0.55 + i * 0.2), -0.22, 0, TAU); c.stroke();
    }
    c.restore();
  }

  field(c, f, t, world, selected) {
    const colors = { gravity: PALETTE.ultra, blackhole: PALETTE.magenta, magnetic: f.polarity > 0 ? PALETTE.magenta : '#5B8CFF', vortex: PALETTE.pink, wind: PALETTE.lavender, freeze: PALETTE.lavender, repulse: PALETTE.pink };
    const color = colors[f.type];
    c.save();
    c.translate(f.x, f.y);
    const halo = f.type === 'blackhole' ? horizon(f) * 5 : 46;
    c.globalAlpha = 0.45; c.drawImage(this.sprite(color.toUpperCase()), -halo, -halo, halo * 2, halo * 2);
    c.strokeStyle = color; c.lineWidth = 1;
    if (selected || f.type === 'freeze' || f.type === 'wind') {
      c.globalAlpha = selected ? 0.7 : 0.35; c.setLineDash([4, 8]);
      c.beginPath(); c.arc(0, 0, f.radius, 0, TAU); c.stroke(); c.setLineDash([]);
    }
    c.globalAlpha = 0.7;
    if (f.type === 'gravity') {
      for (let i = 0; i < 3; i++) { const k = 1 - ((t * 0.4 + i / 3) % 1); c.globalAlpha = 0.6 * (1 - k); c.beginPath(); c.arc(0, 0, 8 + k * 60, 0, TAU); c.stroke(); }
      c.globalAlpha = 1; dot(c, 0, 0, 5, PALETTE.lavender);
    } else if (f.type === 'vortex') {
      c.rotate(t * 2 * f.direction);
      for (let i = 0; i < 3; i++) { c.rotate(TAU / 3); c.beginPath(); for (let k = 0; k <= 20; k++) { const a = k / 20 * 2.6 * f.direction, r = 6 + k * 2.6; k ? c.lineTo(Math.cos(a) * r, Math.sin(a) * r) : c.moveTo(Math.cos(a) * r, Math.sin(a) * r); } c.stroke(); }
    } else if (f.type === 'magnetic') {
      c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.stroke();
      line(c, -5, 0, 5, 0, PALETTE.white); if (f.polarity > 0) line(c, 0, -5, 0, 5, PALETTE.white);
      c.translate(-f.x, -f.y);
      this.fieldLines(c, f, world, color);
    } else if (f.type === 'wind') {
      const a = Math.atan2(f.dy, f.dx); c.rotate(a);
      for (let y = -2; y <= 2; y++) {
        const x = ((t * 90 + y * 37) % (f.radius * 1.4) + f.radius * 1.4) % (f.radius * 1.4) - f.radius * 0.7;
        const yy = y * f.radius * 0.28;
        line(c, x, yy, x + 22, yy, color); line(c, x + 22, yy, x + 16, yy - 4, color); line(c, x + 22, yy, x + 16, yy + 4, color);
      }
    } else if (f.type === 'freeze') {
      for (let i = 0; i < 6; i++) { c.rotate(TAU / 6); line(c, 0, 0, 0, 15, color); line(c, 0, 9, 4, 13, color); line(c, 0, 9, -4, 13, color); }
    } else if (f.type === 'repulse') {
      for (let i = 0; i < 2; i++) { const k = (t * 1.6 + i / 2) % 1; c.globalAlpha = 1 - k; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, k * f.radius, 0, TAU); c.stroke(); }
    }
    c.restore();
  }

  /** Trace streamlines of the summed magnetic sources, starting around source f. */
  fieldLines(c, f, world, color) {
    const sources = world.fields.filter(s => s.type === 'magnetic');
    c.globalAlpha = 0.22; c.strokeStyle = color;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      let x = f.x + Math.cos(i / 10 * TAU) * 16, y = f.y + Math.sin(i / 10 * TAU) * 16;
      c.moveTo(x, y);
      for (let k = 0; k < 40; k++) {
        let bx = 0, by = 0;
        for (const s of sources) { const dx = x - s.x, dy = y - s.y, d2 = dx * dx + dy * dy + 1, m = s.polarity * s.strength / (d2 * Math.sqrt(d2)); bx += dx * m; by += dy * m; }
        const len = Math.hypot(bx, by);
        if (!len) break;
        x += bx / len * f.polarity * 9; y += by / len * f.polarity * 9;
        c.lineTo(x, y);
        if (sources.some(s => s !== f && Math.hypot(x - s.x, y - s.y) < 14)) break;
      }
    }
    c.stroke();
  }

  /** PNG of the simulation canvas only, optionally with a wordmark. */
  snapshot(brand) {
    const out = document.createElement('canvas');
    out.width = this.canvas.width; out.height = this.canvas.height;
    const c = out.getContext('2d');
    c.drawImage(this.canvas, 0, 0);
    if (brand) {
      const s = this.dpr;
      c.textAlign = 'right';
      c.fillStyle = PALETTE.white; c.font = `600 ${18 * s}px system-ui, sans-serif`; c.fillText('V O R T E X', out.width - 20 * s, out.height - 32 * s);
      c.fillStyle = PALETTE.muted; c.font = `${11 * s}px system-ui, sans-serif`; c.fillText('Manipulate the invisible.', out.width - 20 * s, out.height - 16 * s);
    }
    return new Promise(resolve => out.toBlob(resolve, 'image/png'));
  }
}

function line(c, x1, y1, x2, y2, color) { c.strokeStyle = color; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
function dot(c, x, y, r, color) { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
