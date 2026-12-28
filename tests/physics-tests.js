import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../js/engine/simulation.js';
import { orbitSpeed, horizon } from '../js/engine/forces.js';
import { PRESETS, loadPreset } from '../js/presets/environments.js';
import { CHALLENGES, ChallengeRun } from '../js/challenges/challenge-manager.js';
import { LIMITS } from '../js/config.js';

export function seeded(seed = 7) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
const world = (w = 800, h = 600) => { const x = new World(w, h, seeded()); x.settings.air = 0; return x; };
const run = (w, seconds) => { for (let i = 0; i < seconds * 60; i++) w.step(); };
const finite = w => w.particles.list.every(p => [p.x, p.y, p.vx, p.vy].every(Number.isFinite));

test('gravity integrates deterministically', () => {
  const w = world(); w.settings.gravity = 100;
  const p = w.spawn('heavy', 400, 100); w.materials.heavy.damping = 0;
  run(w, 1);
  assert.ok(Math.abs(p.vy - 100) < 1e-6);
  assert.ok(Math.abs(p.y - (100 + 100 * 61 / 120)) < 1e-6);
});
test('elastic collision swaps velocities and conserves momentum', () => {
  const w = world(); w.settings.elasticity = 1; w.materials.heavy.damping = 0;
  const a = w.spawn('heavy', 390, 300, 100, 0), b = w.spawn('heavy', 410, 300, -100, 0);
  a.r = b.r = 5; run(w, 0.3);
  assert.ok(a.vx < -99 && b.vx > 99);
  assert.ok(Math.abs(a.vx + b.vx) < 1e-6);
});
test('inelastic collision loses energy', () => {
  const w = world(); w.settings.elasticity = 0; w.materials.heavy.damping = 0;
  const a = w.spawn('heavy', 390, 300, 100, 0); w.spawn('heavy', 410, 300, -100, 0);
  run(w, 0.3); assert.ok(Math.abs(a.vx) < 1);
});
test('fast particles do not tunnel through walls', () => {
  const w = world(); w.addWall(400, 0, 400, 600, 2, 1);
  const p = w.spawn('plasma', 390, 300, 900, 0); run(w, 0.2);
  assert.ok(p.x < 400);
});
test('speed is clamped and NaN is recovered', () => {
  const w = world();
  const a = w.spawn('plasma', 100, 100, 1e9, 0), b = w.spawn('plasma', 200, 200, NaN, 0); w.step();
  assert.ok(Math.hypot(a.vx, a.vy) <= LIMITS.maxSpeed + 1e-6);
  assert.ok(finite(w)); assert.equal(b.x, 200);
});
test('black hole absorbs particles inside its horizon', () => {
  const w = world(); const f = w.addField('blackhole', 400, 300, { strength: 10 });
  w.spawn('plasma', 400 + horizon(f) - 2, 300); w.step();
  assert.equal(w.particles.count, 0); assert.equal(f.absorbed, 1);
});
test('softened orbit stays near its radius', () => {
  const w = world(); w.settings.collisions = false; w.materials.plasma.damping = 0;
  const f = w.addField('gravity', 400, 300, { strength: 5, radius: 1000 });
  const p = w.spawn('plasma', 550, 300, 0, orbitSpeed(f, 150)); run(w, 10);
  const d = Math.hypot(p.x - 400, p.y - 300);
  assert.ok(d > 130 && d < 170, `distance ${d}`);
});
test('repulsor, wind, vortex, magnet and freeze act as described', () => {
  let w = world(); w.addField('repulse', 400, 300, { strength: 1000, radius: 200 });
  let p = w.spawn('plasma', 450, 300); w.step(); assert.ok(p.vx > 0);
  w = world(); w.addField('wind', 400, 300, { strength: 300, radius: 200, dx: 0, dy: -1 });
  p = w.spawn('plasma', 400, 300); w.step(); assert.ok(p.vy < 0);
  w = world(); w.addField('vortex', 400, 300, { strength: 200, radius: 300, direction: 1, pull: 0 });
  p = w.spawn('plasma', 500, 300); w.step(); assert.ok(p.vy > 0, 'clockwise on screen');
  w = world(); w.addField('magnetic', 400, 300, { strength: 2, radius: 400, polarity: 1 });
  p = w.spawn('ion', 500, 300); p.charge = -1;
  const q = w.spawn('ion', 300, 300); q.charge = 1; w.step();
  assert.ok(p.vx < 0 && q.vx < 0, 'opposite attracts, like repels');
  w = world(); w.addField('freeze', 400, 300, { radius: 50, ttl: 0.5 });
  p = w.spawn('plasma', 400, 300, 100, 0); run(w, 0.2); assert.equal(p.x, 400);
  run(w, 1); assert.equal(w.fields.length, 0);
});
test('boundary modes', () => {
  for (const mode of ['bounce', 'contain', 'wrap', 'absorb']) {
    const w = world(); w.settings.boundary = mode; w.spawn('plasma', 795, 300, 600, 0); run(w, 0.5);
    if (mode === 'absorb') assert.equal(w.particles.count, 0);
    else assert.ok(w.particles.list[0].x >= 0 && w.particles.list[0].x <= 800, mode);
  }
});
test('frame deltas are clamped', () => {
  const w = world(); assert.ok(w.advance(30) <= 5);
});
test('every preset builds and stays finite and in bounds for 8 seconds', () => {
  for (const preset of PRESETS) {
    const w = world(1100, 700); loadPreset(w, preset.id, 500); run(w, 8);
    assert.ok(finite(w), preset.id);
    assert.ok(w.particles.list.every(p => p.x >= 0 && p.x <= 1100 && p.y >= 0 && p.y <= 700), preset.id);
    if (preset.id !== 'empty') assert.ok(w.particles.count > 200, `${preset.id}: ${w.particles.count}`);
  }
});
test('no challenge completes without player action', () => {
  for (const c of CHALLENGES) {
    const w = world(1000, 650), r = new ChallengeRun(c.id, w);
    for (let i = 0; i < 20 * 60; i++) { w.step(); r.update(w, 1 / 60); }
    assert.equal(r.done, false, c.id);
  }
});
test('every challenge can be completed with in-app tools', () => {
  const solve = {
    orbit: (w, r) => { const f = r.state.well; w.spawn('plasma', f.x + 150, f.y, 0, orbitSpeed(f, 150)); },
    containment: (w, r) => { const z = r.state.zone, n = 16; for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI, b = (i + 1) / n * 2 * Math.PI; w.addWall(z.x + Math.cos(a) * z.r, z.y + Math.sin(a) * z.r, z.x + Math.cos(b) * z.r, z.y + Math.sin(b) * z.r, 8, 1); } },
    collapse: (w, r) => { const h = r.state.hole; w.addField('gravity', h.x, h.y, { strength: 20, radius: 900 }); },
    separation: w => { w.addField('magnetic', w.width * 0.18, w.height / 2, { strength: 3, polarity: -1, radius: 700 }); w.addField('magnetic', w.width * 0.82, w.height / 2, { strength: 3, polarity: 1, radius: 700 }); },
    vortex: w => { w.addField('vortex', w.width / 2, w.height / 2, { strength: 260, pull: 40, radius: 500 }); },
    burst: (w, r) => { r.state.bursts++; w.burst(r.state.ring.x, r.state.ring.y, 420, 260); },
  };
  for (const c of CHALLENGES) {
    const w = world(1000, 650), r = new ChallengeRun(c.id, w);
    solve[c.id](w, r);
    let best = 0;
    for (let i = 0; i < 60 * 60 && !r.done; i++) { w.step(); r.update(w, 1 / 60); best = Math.max(best, r.status.value); }
    assert.ok(r.done, `${c.id} best ${best.toFixed(2)} ${r.status.text}`);
  }
});
test('Vortex Master is winnable with the default tool settings', () => {
  for (const [wd, ht] of [[890, 750], [1400, 800], [390, 640]]) {
    const w = world(wd, ht), r = new ChallengeRun('vortex', w);
    w.addField('vortex', wd / 2, ht / 2, { strength: 260, pull: 40, radius: 280 });
    for (let i = 0; i < 40 * 60 && !r.done; i++) { w.step(); r.update(w, 1 / 60); }
    assert.ok(r.done, `${wd}x${ht} ${r.status.text}`);
  }
});
