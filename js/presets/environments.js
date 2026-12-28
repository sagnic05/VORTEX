import { orbitSpeed } from '../engine/forces.js';

const TAU = Math.PI * 2;

/** Place particles on softened circular orbits around field f. */
function orbit(w, f, n, rMin, rMax, material, dir = 1) {
  for (let i = 0; i < n; i++) {
    const a = w.random() * TAU, d = rMin + Math.sqrt(w.random()) * (rMax - rMin), v = orbitSpeed(f, d) * dir;
    w.spawn(material, f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, -Math.sin(a) * v, Math.cos(a) * v);
  }
}
function scatter(w, n, material, speed = 0, box = [0, 0, 1, 1]) {
  for (let i = 0; i < n; i++) {
    const m = typeof material === 'function' ? material(i) : material;
    w.spawn(m, (box[0] + w.random() * (box[2] - box[0])) * w.width, (box[1] + w.random() * (box[3] - box[1])) * w.height,
      (w.random() - 0.5) * speed, (w.random() - 0.5) * speed);
  }
}
const set = (w, o) => Object.assign(w.settings, o);

export const PRESETS = [
  { id: 'singularity', name: 'Singularity', desc: 'A black hole fed by orbiting plasma.', tags: ['Black hole', 'Plasma'],
    build(w, n) {
      set(w, { air: 0, collisions: false, trail: 16 });
      const cx = w.width / 2, cy = w.height / 2, R = Math.min(w.width, w.height);
      const f = w.addField('blackhole', cx, cy, { strength: 12, radius: Math.max(w.width, w.height) });
      f.feed = 1;
      orbit(w, f, Math.round(n * 0.85), R * 0.13, R * 0.45, 'plasma');
      orbit(w, f, Math.round(n * 0.15), R * 0.2, R * 0.48, 'dust');
    } },
  { id: 'galaxy', name: 'Neon Galaxy', desc: 'Twin cores pulling stars into spiral orbits.', tags: ['Gravity', 'Dust'],
    build(w, n) {
      set(w, { air: 0, collisions: false, trail: 14, boundary: 'contain' });
      const R = Math.min(w.width, w.height), cy = w.height / 2;
      [[0.32, 1, 'plasma'], [0.68, -1, 'ion']].forEach(([x, dir, m]) => {
        const f = w.addField('gravity', w.width * x, cy, { strength: 6, radius: R * 0.75 });
        orbit(w, f, Math.round(n * 0.35), 30, R * 0.27, m, dir);
        orbit(w, f, Math.round(n * 0.15), 40, R * 0.34, 'dust', dir);
      });
    } },
  { id: 'storm', name: 'Magnetic Storm', desc: 'Opposing poles bend charged ions.', tags: ['Magnetic', 'Ion'],
    build(w, n) {
      set(w, { air: 0.15, trail: 14 });
      [[0.25, 0.3, 1], [0.75, 0.3, -1], [0.25, 0.72, -1], [0.75, 0.72, 1]].forEach(([x, y, polarity]) =>
        w.addField('magnetic', w.width * x, w.height * y, { strength: 1.4, polarity, radius: Math.min(w.width, w.height) * 0.6 }));
      scatter(w, n, 'ion', 240);
    } },
  { id: 'reactor', name: 'Plasma Reactor', desc: 'A walled chamber with a driven core.', tags: ['Walls', 'Vortex'],
    build(w, n) {
      set(w, { elasticity: 1, air: 0.05 });
      const cx = w.width / 2, cy = w.height / 2, R = Math.min(w.width, w.height) * 0.43;
      for (let i = 0; i < 8; i++) {
        const a = TAU * (i + 0.5) / 8, b = TAU * (i + 1.5) / 8;
        w.addWall(cx + Math.cos(a) * R, cy + Math.sin(a) * R, cx + Math.cos(b) * R, cy + Math.sin(b) * R, 8, 1);
      }
      w.addField('vortex', cx, cy, { strength: 230, pull: 15, radius: R * 0.8 });
      for (let i = 0; i < n; i++) {
        const a = w.random() * TAU, d = Math.sqrt(w.random()) * R * 0.85;
        w.spawn(i % 5 ? 'plasma' : 'ion', cx + Math.cos(a) * d, cy + Math.sin(a) * d, (w.random() - 0.5) * 200, (w.random() - 0.5) * 200);
      }
    } },
  { id: 'chaos', name: 'Quantum Chaos', desc: 'Jittering quanta among drifting fields.', tags: ['Quantum', 'Dynamic'],
    build(w, n) {
      set(w, { air: 0.25, boundary: 'wrap' });
      ['vortex', 'magnetic', 'vortex', 'magnetic', 'gravity'].forEach((t, i) =>
        w.addField(t, w.random() * w.width, w.random() * w.height, {
          strength: t === 'vortex' ? 220 : t === 'gravity' ? 4 : 1.5, radius: 260, polarity: i % 4 ? -1 : 1, direction: i ? -1 : 1,
          driftX: (w.random() - 0.5) * 120, driftY: (w.random() - 0.5) * 120 }));
      scatter(w, n, 'quantum', 200);
    } },
  { id: 'chamber', name: 'Gravity Chamber', desc: 'Matter cascading down angled baffles.', tags: ['Gravity', 'Walls'],
    build(w, n) {
      set(w, { gravity: 420, elasticity: 0.65, trail: 5 });
      const W = w.width, H = w.height;
      w.addWall(W * 0.08, H * 0.3, W * 0.46, H * 0.45, 10, 0.8);
      w.addWall(W * 0.92, H * 0.48, W * 0.54, H * 0.64, 10, 0.8);
      w.addWall(W * 0.1, H * 0.7, W * 0.44, H * 0.82, 10, 0.8);
      scatter(w, n, i => (i % 12 ? 'plasma' : 'heavy'), 80, [0.05, 0.02, 0.95, 0.25]);
    } },
  { id: 'collision', name: 'Cosmic Collision', desc: 'Two clusters meet and disperse.', tags: ['Impact', 'Heavy'],
    build(w, n) {
      set(w, { air: 0, elasticity: 0.85, trail: 18 });
      const R = Math.min(w.width, w.height) * 0.17;
      [[0.22, 0.44, 170, 'plasma'], [0.78, 0.56, -170, 'ion']].forEach(([x, y, vx, m]) => {
        for (let i = 0; i < n / 2; i++) {
          const a = w.random() * TAU, d = Math.sqrt(w.random()) * R;
          w.spawn(i % 20 ? m : 'heavy', w.width * x + Math.cos(a) * d, w.height * y + Math.sin(a) * d, vx, 0);
        }
      });
    } },
  { id: 'tunnel', name: 'Vortex Tunnel', desc: 'Counter-rotating fields weave spirals.', tags: ['Vortex', 'Flow'],
    build(w, n) {
      set(w, { air: 0, boundary: 'wrap', collisions: false, trail: 22 });
      const horizontal = w.width >= w.height;
      for (let i = 0; i < 4; i++) {
        const t = (i + 0.5) / 4;
        w.addField('vortex', horizontal ? w.width * t : w.width / 2, horizontal ? w.height / 2 : w.height * t,
          { strength: 260, pull: 25, direction: i % 2 ? -1 : 1, radius: (horizontal ? w.width : w.height) / 5 });
      }
      scatter(w, n, i => (i % 3 ? 'plasma' : 'quantum'), 60);
    } },
  { id: 'zero', name: 'Zero Gravity', desc: 'Free-floating matter, no global pull.', tags: ['Drift', 'Mixed'],
    build(w, n) {
      set(w, { air: 0, elasticity: 1 });
      const kinds = ['plasma', 'ion', 'dust', 'dust', 'heavy'];
      scatter(w, n, i => (i % 25 === 4 ? 'heavy' : kinds[i % 4]), 70);
    } },
  { id: 'empty', name: 'Empty Laboratory', desc: 'A blank chamber for your experiments.', tags: ['Custom'], build() {} },
];

export function loadPreset(world, id, count) {
  const preset = PRESETS.find(p => p.id === id) || PRESETS[0];
  world.reset();
  preset.build(world, count);
  return preset;
}
