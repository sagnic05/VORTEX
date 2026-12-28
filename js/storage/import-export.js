import { LIMITS, DEFAULT_PHYSICS, PHYSICS_RANGES, BOUNDARY_MODES, COLOR_MODES, MATERIALS } from '../config.js';

const FIELD_TYPES = ['gravity', 'blackhole', 'magnetic', 'vortex', 'wind', 'freeze'];

export function serialize(world, name, colorMode) {
  const r = v => Math.round(v * 100) / 100;
  return {
    app: 'VORTEX', version: 1, name, timestamp: new Date().toISOString(), colorMode,
    world: { width: r(world.width), height: r(world.height) },
    settings: { ...world.settings },
    materials: world.materials,
    particles: world.particles.list.map(p => [p.material, r(p.x), r(p.y), r(p.vx), r(p.vy), r(p.baseR), r(p.baseM), r(p.charge), r(p.age), r(p.life), p.color || 0]),
    fields: world.fields.filter(f => !f.temporary).map(f => ({ type: f.type, x: r(f.x), y: r(f.y), strength: f.strength, radius: r(f.radius), polarity: f.polarity, direction: f.direction, pull: f.pull, dx: f.dx, dy: f.dy, ttl: r(f.ttl), feed: f.feed ? 1 : 0, driftX: r(f.driftX), driftY: r(f.driftY) })),
    walls: world.walls.map(w => ({ x1: r(w.x1), y1: r(w.y1), x2: r(w.x2), y2: r(w.y2), thickness: w.thickness, elasticity: w.elasticity })),
  };
}

const fail = m => { throw new Error(m); };
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v, lo, hi, what) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fail(`Invalid number: ${what}`));
const list = (v, max, what) => (Array.isArray(v) && v.length <= max ? v : fail(`Invalid or oversized ${what} list`));
const hex = v => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null);

/** Parse untrusted JSON text into a freshly built, range-checked scene. Never evaluates code. */
export function parseScene(text) {
  if (typeof text !== 'string' || text.length > LIMITS.maxSceneBytes) fail('File is too large (2 MB limit)');
  let d;
  try { d = JSON.parse(text); } catch { fail('File is not valid JSON'); }
  if (!isObj(d) || d.app !== 'VORTEX' || d.version !== 1) fail('Not a VORTEX version 1 scene');
  if (!isObj(d.world) || !isObj(d.settings)) fail('Scene is missing world or settings');
  const C = 20000;
  const settings = { ...DEFAULT_PHYSICS };
  for (const [k, [lo, hi]] of Object.entries(PHYSICS_RANGES)) if (k in d.settings) settings[k] = num(d.settings[k], lo, hi, k);
  if (BOUNDARY_MODES.includes(d.settings.boundary)) settings.boundary = d.settings.boundary;
  if (typeof d.settings.collisions === 'boolean') settings.collisions = d.settings.collisions;

  const materials = {};
  for (const [k, base] of Object.entries(MATERIALS)) {
    const m = isObj(d.materials) && isObj(d.materials[k]) ? d.materials[k] : {};
    const pick = (key, lo, hi) => (key in m ? num(m[key], lo, hi, `${k}.${key}`) : base[key]);
    materials[k] = { name: base.name, mass: pick('mass', 0.1, 20), rMin: pick('rMin', 0.5, 10), rMax: pick('rMax', 0.5, 12), charge: pick('charge', -1, 1), damping: pick('damping', 0, 2), color: hex(m.color) || base.color, trail: pick('trail', 0, 1.5), life: pick('life', 0, 60), jitter: pick('jitter', 0, 600) };
  }

  return {
    name: typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 60) : 'Imported scene',
    colorMode: COLOR_MODES.includes(d.colorMode) ? d.colorMode : 'plasma',
    world: { width: num(d.world.width, 50, C, 'width'), height: num(d.world.height, 50, C, 'height') },
    settings, materials,
    particles: list(d.particles, LIMITS.maxParticles, 'particle').map(p => {
      if (!Array.isArray(p) || p.length < 10 || !Object.hasOwn(MATERIALS, p[0])) fail('Invalid particle');
      return { material: p[0], x: num(p[1], 0, C, 'x'), y: num(p[2], 0, C, 'y'), vx: num(p[3], -900, 900, 'vx'), vy: num(p[4], -900, 900, 'vy'), baseR: num(p[5], 0.5, 12, 'radius'), baseM: num(p[6], 0.1, 20, 'mass'), charge: num(p[7], -1, 1, 'charge'), age: num(p[8], 0, 1e6, 'age'), life: num(p[9], 0, 1e6, 'life'), color: hex(p[10]) };
    }),
    fields: list(d.fields, LIMITS.maxFields, 'field').map(f => {
      if (!isObj(f) || !FIELD_TYPES.includes(f.type)) fail('Invalid force field');
      const g = (k, lo, hi) => num(f[k], lo, hi, `field ${k}`);
      return { type: f.type, x: g('x', -C, C), y: g('y', -C, C), strength: g('strength', 0, 4000), radius: g('radius', 1, C), polarity: f.polarity < 0 ? -1 : 1, direction: f.direction < 0 ? -1 : 1, pull: g('pull', 0, 400), dx: g('dx', -1, 1), dy: g('dy', -1, 1), ttl: g('ttl', 0, 60), feed: f.feed === 1 ? 1 : 0, driftX: g('driftX', -300, 300), driftY: g('driftY', -300, 300) };
    }),
    walls: list(d.walls, LIMITS.maxWalls, 'wall').map(w => {
      if (!isObj(w)) fail('Invalid wall');
      const g = (k, lo, hi) => num(w[k], lo, hi, `wall ${k}`);
      return { x1: g('x1', -C, C), y1: g('y1', -C, C), x2: g('x2', -C, C), y2: g('y2', -C, C), thickness: g('thickness', 1, 40), elasticity: g('elasticity', 0, 1) };
    }),
  };
}

/** Load a parsed scene into the world, scaling it uniformly to fit the current size. */
export function applyScene(world, scene) {
  world.reset();
  Object.assign(world.settings, scene.settings);
  world.materials = scene.materials;
  const k = Math.min(world.width / scene.world.width, world.height / scene.world.height, 1);
  const ox = (world.width - scene.world.width * k) / 2, oy = (world.height - scene.world.height * k) / 2;
  for (const s of scene.particles) {
    const p = world.spawn(s.material, s.x * k + ox, s.y * k + oy, s.vx, s.vy);
    if (!p) break;
    Object.assign(p, { baseR: s.baseR, baseM: s.baseM, r: s.baseR * world.settings.size, mass: s.baseM * world.settings.mass, charge: s.charge, age: s.age, life: s.life, color: s.color });
  }
  for (const f of scene.fields) world.addField(f.type, f.x * k + ox, f.y * k + oy, { ...f, x: f.x * k + ox, y: f.y * k + oy, radius: f.radius * k });
  for (const w of scene.walls) world.addWall(w.x1 * k + ox, w.y1 * k + oy, w.x2 * k + ox, w.y2 * k + oy, w.thickness, w.elasticity);
}

export function download(filename, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
