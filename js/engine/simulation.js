import { FIXED_DT, DEFAULT_PHYSICS, MATERIALS, LIMITS } from '../config.js';
import { ParticleStore, record } from './particles.js';
import { SpatialGrid } from './spatial-grid.js';
import { applyField, explode, orbitSpeed } from './forces.js';
import { collideParticles, collideWall, collideBounds } from './collisions.js';
import { integrate, kineticEnergy } from './physics.js';

export const cloneMaterials = () => Object.fromEntries(Object.entries(MATERIALS).map(([k, v]) => [k, { ...v }]));

export class World {
  constructor(width = 800, height = 600, random = Math.random) {
    this.width = width; this.height = height; this.random = random;
    this.settings = { ...DEFAULT_PHYSICS };
    this.materials = cloneMaterials();
    this.particles = new ParticleStore();
    this.grid = new SpatialGrid();
    this.fields = []; this.walls = []; this.effects = [];
    this.time = 0; this.acc = 0; this.stepCount = 0; this.nextObject = 1;
  }

  reset() {
    this.particles.clear(); this.fields = []; this.walls = []; this.effects = [];
    this.settings = { ...DEFAULT_PHYSICS }; this.materials = cloneMaterials();
    this.time = 0; this.acc = 0; this.stepCount = 0;
  }

  spawn(material, x, y, vx = 0, vy = 0) {
    return this.particles.add(material, x, y, vx, vy, this.settings, this.materials, this.random);
  }

  addField(type, x, y, props = {}) {
    const permanent = this.fields.filter(f => !f.temporary).length;
    if (!props.temporary && permanent >= LIMITS.maxFields) return null;
    const f = { id: this.nextObject++, type, x, y, strength: 5, radius: 400, polarity: 1, direction: 1, pull: 40, dx: 1, dy: 0, ttl: 0, driftX: 0, driftY: 0, ...props };
    this.fields.push(f);
    return f;
  }

  addWall(x1, y1, x2, y2, thickness = 8, elasticity = 0.9) {
    if (this.walls.length >= LIMITS.maxWalls) return null;
    const w = { id: this.nextObject++, x1, y1, x2, y2, thickness, elasticity };
    this.walls.push(w);
    return w;
  }

  remove(obj) {
    this.fields = this.fields.filter(f => f !== obj);
    this.walls = this.walls.filter(w => w !== obj);
  }

  addEffect(type, x, y, props = {}) {
    if (this.effects.length < 300) this.effects.push({ type, x, y, age: 0, ttl: 0.6, radius: 60, vx: 0, vy: 0, ...props });
  }

  burst(x, y, force, radius) {
    const hit = explode(this.particles.list, x, y, force, radius);
    this.addEffect('ring', x, y, { radius, ttl: 0.7 });
    for (let i = 0; i < 24; i++) {
      const a = this.random() * Math.PI * 2, v = force * (0.2 + this.random() * 0.6);
      this.addEffect('spark', x, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, ttl: 0.3 + this.random() * 0.4 });
    }
    return hit;
  }

  /** Change the world size, keeping the scene centred. */
  resize(width, height) {
    const dx = (width - this.width) / 2, dy = (height - this.height) / 2;
    for (const p of this.particles.list) {
      p.x = Math.min(width, Math.max(0, p.x + dx)); p.y = Math.min(height, Math.max(0, p.y + dy));
      p.px = p.x; p.py = p.y; p.len = 0;
    }
    for (const f of this.fields) { f.x += dx; f.y += dy; }
    for (const w of this.walls) { w.x1 += dx; w.x2 += dx; w.y1 += dy; w.y2 += dy; }
    this.width = width; this.height = height;
  }

  /** Feed real frame time into the fixed-step accumulator. */
  advance(frameSeconds, onStep) {
    this.acc += Math.min(Math.max(frameSeconds, 0), 0.1) * this.settings.speed;
    let steps = 0;
    while (this.acc >= FIXED_DT && steps < 5) { this.step(FIXED_DT); onStep?.(); this.acc -= FIXED_DT; steps++; }
    if (steps === 5) this.acc = 0;
    return steps;
  }

  step(dt = FIXED_DT) {
    const s = this.settings, list = this.particles.list;
    const ga = s.gravityAngle * Math.PI / 180;
    const gx = Math.cos(ga) * s.gravity, gy = Math.sin(ga) * s.gravity;
    this.stepCount++; this.time += dt;

    for (let i = this.fields.length - 1; i >= 0; i--) {
      const f = this.fields[i];
      if (f.ttl > 0 && (f.ttl -= dt) <= 0) { this.fields.splice(i, 1); continue; }
      if (f.driftX || f.driftY) {
        f.x += f.driftX * dt; f.y += f.driftY * dt;
        if (f.x < 0 || f.x > this.width) { f.driftX *= -1; f.x = Math.min(this.width, Math.max(0, f.x)); }
        if (f.y < 0 || f.y > this.height) { f.driftY *= -1; f.y = Math.min(this.height, Math.max(0, f.y)); }
      }
    }
    const freezers = this.fields.filter(f => f.type === 'freeze');

    for (const p of list) {
      p.age += dt;
      const life = s.lifetime || p.life;
      if (life && p.age > life) { p.dead = true; continue; }
      p.frozen = false;
      for (const f of freezers) if ((p.x - f.x) ** 2 + (p.y - f.y) ** 2 < f.radius ** 2) p.frozen = true;
      if (p.frozen) { p.vx = 0; p.vy = 0; p.px = p.x; p.py = p.y; continue; }
      const m = this.materials[p.material];
      p.ax = gx; p.ay = gy;
      if (m.jitter) { p.ax += (this.random() - 0.5) * 2 * m.jitter; p.ay += (this.random() - 0.5) * 2 * m.jitter; }
      for (const f of this.fields) { applyField(p, f, s, dt); if (p.dead) break; }
      if (!p.dead) integrate(p, s.air + m.damping, dt);
    }
    this.particles.sweep();
    for (const f of this.fields) if (f.feed) this.feed(f);

    if (s.collisions) {
      let sparks = 0;
      collideParticles(list, this.grid, this.width, this.height, s.elasticity, (x, y) => {
        if (sparks++ < 3) this.addEffect('spark', x, y, { ttl: 0.25, vx: (this.random() - 0.5) * 120, vy: (this.random() - 0.5) * 120 });
      });
    }
    const trail = this.stepCount % 2 === 0;
    for (const p of list) {
      for (const w of this.walls) collideWall(p, w);
      collideBounds(p, this.width, this.height, s.boundary, s.elasticity);
      if (trail) record(p);
    }
    this.particles.sweep();

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.age += dt; e.x += e.vx * dt; e.y += e.vy * dt;
      if (e.age >= e.ttl) this.effects.splice(i, 1);
    }
  }

  /** Keep an accretion disk supplied: one new outer-orbit particle per absorbed one. */
  feed(f) {
    while ((f.fed || 0) < (f.absorbed || 0)) {
      f.fed = (f.fed || 0) + 1;
      const R = Math.min(this.width, this.height), a = this.random() * Math.PI * 2, d = R * (0.32 + this.random() * 0.14), v = orbitSpeed(f, d);
      this.spawn('plasma', f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, -Math.sin(a) * v, Math.cos(a) * v);
    }
  }

  stats() {
    let speed = 0, energy = 0;
    for (const p of this.particles.list) { speed += Math.hypot(p.vx, p.vy); energy += kineticEnergy(p); }
    const n = this.particles.count;
    return { count: n, fields: this.fields.filter(f => !f.temporary).length, walls: this.walls.length, avgSpeed: n ? speed / n : 0, energy, time: this.time };
  }
}
