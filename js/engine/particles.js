import { MATERIALS, LIMITS } from '../config.js';

const TRAIL = LIMITS.maxTrail;

/** Pooled particle storage. Trails are fixed-size typed ring buffers. */
export class ParticleStore {
  constructor() { this.list = []; this.pool = []; this.nextId = 1; }
  get count() { return this.list.length; }

  add(material, x, y, vx, vy, settings, materials = MATERIALS, random = Math.random) {
    if (this.list.length >= LIMITS.maxParticles) return null;
    const m = materials[material] || materials.plasma;
    const p = this.pool.pop() || { trail: new Float32Array(TRAIL * 2) };
    p.id = this.nextId++;
    p.material = materials[material] ? material : 'plasma';
    p.x = x; p.y = y; p.px = x; p.py = y; p.vx = vx; p.vy = vy; p.ax = 0; p.ay = 0;
    p.baseR = m.rMin + random() * (m.rMax - m.rMin);
    p.baseM = m.mass;
    p.r = p.baseR * settings.size;
    p.mass = p.baseM * settings.mass;
    p.charge = material === 'ion' ? (random() < 0.5 ? -m.charge : m.charge) : m.charge;
    p.color = null;
    p.age = 0;
    p.life = m.life ? m.life * (0.6 + random() * 0.8) : 0;
    p.frozen = false; p.dead = false; p.tag = 0;
    p.head = 0; p.len = 0;
    this.list.push(p);
    return p;
  }

  /** Remove dead particles with swap-remove and return them to the pool. */
  sweep() {
    const a = this.list;
    for (let i = a.length - 1; i >= 0; i--) {
      if (!a[i].dead) continue;
      const p = a[i], last = a.pop();
      if (i < a.length) a[i] = last;
      if (this.pool.length < LIMITS.maxParticles) this.pool.push(p);
    }
  }

  trim(n) { while (this.list.length > n) this.pool.push(this.list.pop()); }
  clear() { this.trim(0); }
}

export function record(p) {
  p.trail[p.head * 2] = p.x; p.trail[p.head * 2 + 1] = p.y;
  p.head = (p.head + 1) % TRAIL;
  if (p.len < TRAIL) p.len++;
}
