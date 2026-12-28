import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../js/engine/simulation.js';
import { serialize, parseScene, applyScene } from '../js/storage/import-export.js';
import { loadPreset } from '../js/presets/environments.js';

const scene = () => { const w = new World(900, 600); loadPreset(w, 'reactor', 100); return serialize(w, 'Test', 'thermal'); };
const bad = change => { const d = scene(); change(d); return () => parseScene(JSON.stringify(d)); };

test('round trip preserves particles, fields and walls', () => {
  const s = parseScene(JSON.stringify(scene())), w = new World(900, 600);
  applyScene(w, s);
  assert.equal(w.particles.count, 100); assert.equal(w.fields.length, 1); assert.equal(w.walls.length, 8);
  assert.equal(s.colorMode, 'thermal'); assert.equal(s.name, 'Test');
});
test('rejects malformed and oversized input', () => {
  assert.throws(() => parseScene('{nope'), /valid JSON/);
  assert.throws(() => parseScene('x'.repeat(2_000_001)), /too large/);
  assert.throws(() => parseScene('null'), /VORTEX/);
  assert.throws(bad(d => { d.version = 9; }), /VORTEX/);
  assert.throws(bad(d => { d.particles[0][1] = 'a'; }), /number/);
  assert.throws(bad(d => { d.particles[0][0] = '__proto__'; }), /particle/);
  assert.throws(bad(d => { d.fields[0].type = 'evil'; }), /field/);
  assert.throws(bad(d => { d.walls = Array(201).fill(d.walls[0]); }), /wall/);
});
test('clamps ranges and drops unknown keys', () => {
  const d = scene(); d.settings.gravity = 1e9; d.settings.injected = 'x'; d.materials.ion.color = 'url(x)';
  const s = parseScene(JSON.stringify(d));
  assert.equal(s.settings.gravity, 900); assert.ok(!('injected' in s.settings)); assert.equal(s.materials.ion.color, '#C4A1FF');
});
