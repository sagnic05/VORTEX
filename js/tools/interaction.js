import { closestOnSegment } from '../engine/collisions.js';

const TAU = Math.PI * 2;
const FIELD_TOOLS = ['gravity', 'blackhole', 'magnetic', 'vortex', 'freeze'];

/** Pointer (mouse, touch, pen) and keyboard-cursor handling for every tool. */
export class Interaction {
  constructor(canvas, app, signal) {
    this.canvas = canvas; this.app = app;
    this.pointerId = null; this.action = null; this.hover = null;
    const on = (type, fn) => canvas.addEventListener(type, fn, { signal, passive: false });
    on('pointerdown', e => this.down(e));
    on('pointermove', e => this.move(e));
    on('pointerup', e => this.up(e));
    on('pointercancel', e => this.up(e, true));
    on('pointerleave', () => { if (!this.action) this.hover = null; });
    on('contextmenu', e => e.preventDefault());
    on('keydown', e => this.key(e));
    on('blur', () => { this.hover = null; });
  }

  point(e) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  fieldAt({ x, y }) { return [...this.app.world.fields].reverse().find(f => !f.temporary && !f.locked && Math.hypot(f.x - x, f.y - y) < 24); }
  wallAt({ x, y }) { return this.app.world.walls.find(w => { const c = closestOnSegment(x, y, w); return Math.hypot(c.x - x, c.y - y) < w.thickness / 2 + 10; }); }
  particleAt({ x, y }) {
    let best = null, bd = 18;
    for (const p of this.app.world.particles.list) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
    return best;
  }

  down(e) {
    if (this.pointerId !== null || e.button > 0) return;
    e.preventDefault();
    this.canvas.focus({ preventScroll: true });
    this.pointerId = e.pointerId;
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* capture is optional */ }
    const pt = this.point(e);
    this.hover = pt;
    this.begin(pt);
  }

  begin(pt) {
    const { app } = this, { world, tools } = app, t = tools.active, o = tools.params;
    const grabbed = (FIELD_TOOLS.includes(t) || t === 'inspect') && this.fieldAt(pt);
    if (grabbed) {
      app.select(grabbed);
      this.action = { type: 'drag', field: grabbed, ox: grabbed.x - pt.x, oy: grabbed.y - pt.y };
      return;
    }
    this.action = { type: t, start: pt, pos: pt, last: 0 };
    switch (t) {
      case 'gravity': case 'blackhole': case 'magnetic': case 'vortex': case 'freeze': {
        const f = world.addField(t, pt.x, pt.y, { ...o });
        if (!f) return app.notify('Force field limit reached', 'warn');
        app.select(f);
        app.changed();
        break;
      }
      case 'repulsor':
        this.action.field = world.addField('repulse', pt.x, pt.y, { strength: o.force, radius: o.radius, temporary: true });
        world.addEffect('ring', pt.x, pt.y, { radius: o.radius });
        break;
      case 'explosion':
        world.burst(pt.x, pt.y, o.force, o.radius);
        if (app.run?.state.bursts !== undefined) app.run.state.bursts++;
        app.changed();
        break;
      case 'brush': this.paint(pt); break;
      case 'eraser': this.erase(pt); break;
      case 'inspect': app.select(this.particleAt(pt) || this.wallAt(pt) || null); break;
    }
    if (app.paused) world.particles.sweep();
  }

  move(e) {
    const pt = this.point(e);
    this.hover = pt;
    if (e.pointerId === this.pointerId) { e.preventDefault(); this.drag(pt); }
  }

  drag(pt) {
    const a = this.action;
    if (!a) return;
    const { world, tools } = this.app;
    a.pos = pt;
    if (a.type === 'drag') {
      a.field.x = Math.min(world.width, Math.max(0, pt.x + a.ox));
      a.field.y = Math.min(world.height, Math.max(0, pt.y + a.oy));
      this.app.changed();
    } else if (a.type === 'repulsor' && a.field) { a.field.x = pt.x; a.field.y = pt.y; }
    else if (a.type === 'brush') this.paint(pt);
    else if (a.type === 'eraser') this.erase(pt);
    else if (a.type === 'wind') {
      const dx = pt.x - a.start.x, dy = pt.y - a.start.y, d = Math.hypot(dx, dy);
      if (d < 8) return;
      const o = tools.params;
      if (!a.field) a.field = world.addField('wind', a.start.x, a.start.y, { strength: o.strength, radius: o.radius, temporary: !o.persist });
      if (a.field) { a.field.dx = dx / d; a.field.dy = dy / d; this.app.changed(); }
    }
  }

  up(e, cancelled = false) {
    if (e.pointerId !== this.pointerId) return;
    this.finish(cancelled);
    this.pointerId = null;
    if (e.pointerType === 'touch') this.hover = null;
  }

  finish(cancelled = false) {
    const a = this.action;
    this.action = null;
    if (!a) return;
    const { world, tools } = this.app, o = tools.params;
    if (a.field?.temporary) world.remove(a.field);
    if (cancelled) return;
    if (a.type === 'cannon') this.fire(a);
    if (a.type === 'wall' && Math.hypot(a.pos.x - a.start.x, a.pos.y - a.start.y) > 8) {
      if (world.addWall(a.start.x, a.start.y, a.pos.x, a.pos.y, o.thickness, o.elasticity)) this.app.changed();
      else this.app.notify('Wall limit reached', 'warn');
    }
  }

  /** Called every frame so holding still keeps painting. */
  update(dt) {
    const a = this.action;
    if (a?.type !== 'brush' || this.app.paused) return;
    a.last += dt;
    if (a.last > 0.08) { a.last = 0; this.paint(a.pos); }
  }

  spawn(material, x, y, vx, vy) {
    if (this.app.world.particles.count >= this.app.cap) {
      this.app.notify(`Particle limit (${this.app.cap}) reached for this performance mode`, 'warn');
      return null;
    }
    return this.app.world.spawn(material, x, y, vx, vy);
  }

  paint({ x, y }) {
    const o = this.app.tools.params, { world } = this.app;
    for (let i = 0; i < o.density; i++) {
      const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * o.size;
      const p = this.spawn(o.material, x + Math.cos(a) * d, y + Math.sin(a) * d, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30);
      if (!p) break;
      p.baseM = o.mass * world.materials[o.material].mass; p.mass = p.baseM * world.settings.mass;
      if (o.charge !== 'auto') p.charge = Number(o.charge);
      p.color = o.tint || null;
    }
    this.app.changed();
  }

  fire(a) {
    const o = this.app.tools.params;
    let dx = a.pos.x - a.start.x, dy = a.pos.y - a.start.y;
    if (Math.hypot(dx, dy) < 8) { dx = 1; dy = 0; }
    const base = Math.atan2(dy, dx);
    for (let i = 0; i < o.count; i++) {
      const ang = base + (o.count > 1 ? (Math.random() - 0.5) * o.spread * Math.PI / 180 : 0);
      const v = o.speed * (o.count > 1 ? 0.85 + Math.random() * 0.3 : 1), back = i * 1.2;
      if (!this.spawn(o.material, a.start.x - Math.cos(ang) * back, a.start.y - Math.sin(ang) * back, Math.cos(ang) * v, Math.sin(ang) * v)) break;
    }
    this.app.changed();
  }

  erase(pt) {
    const { world, tools } = this.app, r = tools.params.radius;
    for (const p of world.particles.list) if (Math.hypot(p.x - pt.x, p.y - pt.y) < r) p.dead = true;
    world.particles.sweep();
    world.fields = world.fields.filter(f => f.locked || Math.hypot(f.x - pt.x, f.y - pt.y) >= r);
    world.walls = world.walls.filter(w => { const c = closestOnSegment(pt.x, pt.y, w); return Math.hypot(c.x - pt.x, c.y - pt.y) >= r; });
    this.app.changed();
  }

  /** Keyboard: arrows move a cursor (Shift = faster), Enter applies or completes the tool. */
  key(e) {
    const step = e.shiftKey ? 60 : 15, move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    const { world } = this.app;
    if (!this.hover) this.hover = { x: world.width / 2, y: world.height / 2 };
    if (move) {
      e.preventDefault();
      this.hover = { x: Math.min(world.width, Math.max(0, this.hover.x + move[0])), y: Math.min(world.height, Math.max(0, this.hover.y + move[1])) };
      this.drag(this.hover);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (this.action) this.finish();
      else {
        this.begin(this.hover);
        if (!['cannon', 'wall', 'wind'].includes(this.action?.type)) this.finish();
      }
    }
  }

  cancel() { if (!this.action) return false; this.finish(true); return true; }

  /** Tool cursor, aim lines and brush outlines. */
  draw(c) {
    const h = this.hover, a = this.action, t = this.app.tools.active, o = this.app.tools.params;
    if (!h) return;
    c.save();
    c.strokeStyle = '#F5EFFF'; c.lineWidth = 1; c.globalAlpha = 0.65; c.setLineDash([3, 5]);
    const r = t === 'brush' ? o.size : ['eraser', 'repulsor', 'explosion', 'freeze', 'wind'].includes(t) ? o.radius : 10;
    c.beginPath(); c.arc(h.x, h.y, r, 0, TAU); c.stroke();
    if (a && (a.type === 'cannon' || a.type === 'wall' || a.type === 'wind')) {
      const { start: s, pos: p } = a;
      c.setLineDash(a.type === 'wall' ? [] : [6, 5]); c.lineWidth = a.type === 'wall' ? o.thickness : 2; c.strokeStyle = '#FF66CC';
      c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(p.x, p.y); c.stroke();
      if (a.type !== 'wall') {
        const ang = Math.atan2(p.y - s.y, p.x - s.x);
        c.setLineDash([]); c.beginPath();
        c.moveTo(p.x - 11 * Math.cos(ang - 0.5), p.y - 11 * Math.sin(ang - 0.5)); c.lineTo(p.x, p.y); c.lineTo(p.x - 11 * Math.cos(ang + 0.5), p.y - 11 * Math.sin(ang + 0.5)); c.stroke();
      }
    }
    c.restore();
  }
}
