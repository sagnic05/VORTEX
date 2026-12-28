const TAU = Math.PI * 2;
const R = w => Math.min(w.width, w.height);
const tagged = w => w.particles.list.filter(p => p.tag);

function place(w, n, material, x, y, radius, speed) {
  for (let i = 0; i < n; i++) {
    const a = w.random() * TAU, d = Math.sqrt(w.random()) * radius, b = w.random() * TAU;
    const p = w.spawn(material, x + Math.cos(a) * d, y + Math.sin(a) * d, Math.cos(b) * speed, Math.sin(b) * speed);
    if (p) p.tag = 1;
  }
}

/** Every goal is measured from live world state. evaluate() returns { value: 0..1, ok, text }. */
export const CHALLENGES = [
  { id: 'orbit', name: 'Stable Orbit', hold: 10, tool: 'cannon',
    text: 'Use the Particle Cannon (set to 1 particle) to put a particle into orbit around the core. It must circle for 10 seconds, at least one full turn, with its farthest distance under 1.8× its nearest.',
    setup(w, s) {
      Object.assign(w.settings, { air: 0, collisions: false, boundary: 'absorb' });
      s.well = w.addField('gravity', w.width / 2, w.height / 2, { strength: 8, radius: Math.max(w.width, w.height), locked: true });
      s.tracks = new Map();
    },
    evaluate(w, s, dt) {
      let best = 0, ok = false;
      const seen = new Map();
      // Only a lone launched stream is tracked, so crowds cannot win by chance.
      if (w.particles.count <= 10 && w.fields.includes(s.well)) for (const p of w.particles.list) {
        const d = Math.hypot(p.x - s.well.x, p.y - s.well.y), a = Math.atan2(p.y - s.well.y, p.x - s.well.x);
        let t = s.tracks.get(p.id) || { min: d, max: d, a, sweep: 0, time: 0 };
        t.sweep += Math.atan2(Math.sin(a - t.a), Math.cos(a - t.a)); t.a = a; t.time += dt;
        t.min = Math.min(t.min, d); t.max = Math.max(t.max, d);
        if (t.max > t.min * 1.8 || d < 25) t = { min: d, max: d, a, sweep: 0, time: 0 };
        seen.set(p.id, t);
        const turns = Math.min(1, Math.abs(t.sweep) / TAU), score = Math.min(t.time / 10, 0.5 + turns / 2);
        best = Math.max(best, score);
        if (t.time >= 10 && turns >= 1) ok = true;
      }
      s.tracks = seen;
      return { value: ok ? 1 : Math.min(best, 0.99), ok, instant: true, text: `Orbit progress ${Math.round(best * 100)}%` };
    } },
  { id: 'containment', name: 'Perfect Containment', hold: 8, tool: 'wall',
    text: 'Keep at least 80% of the original 160 particles moving inside the marked chamber for 8 seconds. Draw walls or add fields. Frozen particles do not count.',
    setup(w, s) {
      Object.assign(w.settings, { air: 0.1, elasticity: 1, collisions: false });
      s.zone = { x: w.width / 2, y: w.height / 2, r: R(w) * 0.28 };
      place(w, 160, 'plasma', s.zone.x, s.zone.y, s.zone.r * 0.5, 110);
    },
    evaluate(w, s) {
      const z = s.zone, n = tagged(w).filter(p => !p.frozen && Math.hypot(p.x - z.x, p.y - z.y) <= z.r).length;
      return { value: n / 160, ok: n >= 128, text: `${Math.round(n / 1.6)}% inside (need 80%)` };
    } },
  { id: 'collapse', name: 'Controlled Collapse', hold: 0, tool: 'wind',
    text: 'Guide 150 of the 250 original particles into the locked singularity. Its reach is short: use Wind, Gravity Wells or Vortices.',
    setup(w, s) {
      Object.assign(w.settings, { air: 0.5 });
      s.hole = w.addField('blackhole', w.width * 0.75, w.height * 0.5, { strength: 10, radius: R(w) * 0.2, locked: true });
      place(w, 250, 'plasma', w.width * 0.25, w.height * 0.5, R(w) * 0.2, 0);
    },
    evaluate(w, s) {
      const n = s.hole.absorbedTagged || 0;
      return { value: Math.min(1, n / 150), ok: n >= 150, text: `${n} / 150 absorbed` };
    } },
  { id: 'separation', name: 'Magnetic Separation', hold: 3, tool: 'magnetic',
    text: 'Move positive ions into the left (+) region and negative ions into the right (−) region: 75% of each, for 3 seconds. Opposite polarities attract.',
    setup(w, s) {
      Object.assign(w.settings, { air: 1.2, elasticity: 0.4 });
      place(w, 200, 'ion', w.width / 2, w.height / 2, R(w) * 0.18, 30);
      tagged(w).forEach((p, i) => { p.charge = i % 2 ? 1 : -1; });
      s.split = [0.35, 0.65];
    },
    evaluate(w, s) {
      let pos = 0, neg = 0;
      for (const p of tagged(w)) {
        if (p.charge > 0 && p.x < w.width * s.split[0]) pos++;
        if (p.charge < 0 && p.x > w.width * s.split[1]) neg++;
      }
      const low = Math.min(pos, neg);
      return { value: Math.min(1, low / 75), ok: low >= 75, text: `+ ${pos}%  ·  − ${neg}% (need 75% each)` };
    } },
  { id: 'vortex', name: 'Vortex Master', hold: 10, tool: 'vortex',
    text: 'Make at least 70% of the original 200 particles rotate the same way around the centre (faster than 40 px/s) for 10 seconds.',
    setup(w) {
      Object.assign(w.settings, { air: 0.3 });
      place(w, 200, 'plasma', w.width / 2, w.height / 2, R(w) * 0.3, 20);
    },
    evaluate(w) {
      let net = 0;
      for (const p of tagged(w)) {
        if (Math.hypot(p.vx, p.vy) < 40) continue;
        const cross = (p.x - w.width / 2) * p.vy - (p.y - w.height / 2) * p.vx;
        net += Math.sign(cross);
      }
      const c = Math.abs(net) / 200;
      return { value: Math.min(1, c / 0.7), ok: c >= 0.7, text: `${Math.round(c * 100)}% coherent rotation (need 70%)` };
    } },
  { id: 'burst', name: 'Energy Burst', hold: 0.25, tool: 'explosion',
    text: 'Use an explosion to scatter the core so that 50% of the original particles are inside the outer target ring at once.',
    setup(w, s) {
      Object.assign(w.settings, { air: 1.1, collisions: false });
      s.ring = { x: w.width / 2, y: w.height / 2, inner: R(w) * 0.22, outer: R(w) * 0.48 };
      s.bursts = 0;
      place(w, 200, 'ember', s.ring.x, s.ring.y, R(w) * 0.08, 0);
      tagged(w).forEach(p => { p.life = 0; });
    },
    evaluate(w, s) {
      const z = s.ring;
      const n = tagged(w).filter(p => { const d = Math.hypot(p.x - z.x, p.y - z.y); return d >= z.inner && d <= z.outer; }).length;
      return { value: Math.min(1, n / 100), ok: s.bursts > 0 && n >= 100, text: `${n / 2}% in ring (need 50%) · bursts ${s.bursts}` };
    } },
];

export class ChallengeRun {
  constructor(id, world) {
    this.def = CHALLENGES.find(c => c.id === id);
    world.reset();
    this.state = {};
    this.def.setup(world, this.state);
    this.held = 0; this.elapsed = 0; this.done = false;
    this.status = { value: 0, ok: false, text: 'Ready' };
  }

  /** Call once per physics step, so paused time never counts. */
  update(world, dt) {
    if (this.done) return false;
    this.elapsed += dt;
    this.status = this.def.evaluate(world, this.state, dt);
    this.held = this.status.ok ? this.held + dt : 0;
    if (this.status.ok && (this.status.instant || this.held >= this.def.hold)) { this.done = true; return true; }
    return false;
  }
}
