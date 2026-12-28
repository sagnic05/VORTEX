import { DEFAULT_PREFS, DEFAULT_PHYSICS, PHYSICS_RANGES, PERFORMANCE_MODES, COUNT_PRESETS, COLOR_MODES, BOUNDARY_MODES, FIXED_DT, LIMITS, MATERIALS } from './config.js';
import { World } from './engine/simulation.js';
import { Renderer } from './engine/renderer.js';
import { TOOLS, ToolManager } from './tools/tool-manager.js';
import { Interaction } from './tools/interaction.js';
import { PRESETS, loadPreset } from './presets/environments.js';
import { CHALLENGES, ChallengeRun } from './challenges/challenge-manager.js';
import { storage, scenes } from './storage/scene-manager.js';
import { serialize, parseScene, applyScene, download } from './storage/import-export.js';
import { h, slider, select } from './ui/controls.js';
import { openDialog, confirmDialog, initDialogs, setPanel, isMobile } from './ui/panels.js';
import { notify } from './ui/notifications.js';
import { Inspector } from './ui/inspector.js';
import { initShortcuts, SHORTCUTS } from './ui/shortcuts.js';
import { playIntro } from './ui/intro.js';

const $ = id => document.getElementById(id);
const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
const weakDevice = () => (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4 || isMobile();

class App {
  constructor() {
    this.abort = new AbortController();
    const signal = this.abort.signal;
    const saved = storage.get('prefs', null);
    this.prefs = { ...DEFAULT_PREFS };
    for (const k in DEFAULT_PREFS) if (saved && typeof saved[k] === typeof DEFAULT_PREFS[k]) this.prefs[k] = saved[k];
    if (!PERFORMANCE_MODES[this.prefs.performance]) this.prefs.performance = 'balanced';
    if (!COLOR_MODES.includes(this.prefs.colorMode)) this.prefs.colorMode = 'plasma';
    if (!saved && weakDevice()) Object.assign(this.prefs, { count: 250, performance: 'performance' });

    this.canvas = $('sim');
    const box = this.canvas.parentElement.getBoundingClientRect();
    this.world = new World(Math.max(200, box.width), Math.max(200, box.height));
    this.renderer = new Renderer(this.canvas);
    this.tools = new ToolManager();
    this.interaction = new Interaction(this.canvas, this, signal);
    this.inspector = new Inspector(this);
    this.paused = false; this.presenting = false; this.introActive = false;
    this.selected = null; this.dirty = false; this.run = null; this.restore = null;
    this.fps = 60; this.lastTime = 0; this.uiClock = 0; this.slow = 0; this.fast = 0; this.frameId = 0;
    this.sync = [];
    this.notify = notify;

    initDialogs(signal);
    this.buildUI(signal);
    initShortcuts(this, signal);
    this.applyPrefs();
    setPanel('dock', this.prefs.dock && !isMobile());
    setPanel('inspector', this.prefs.inspector && !isMobile() && innerWidth > 1100);
    this.fit();
    this.loadPresetNow(this.prefs.preset);

    this.observer = new ResizeObserver(() => this.fit());
    this.observer.observe(this.canvas.parentElement);
    document.addEventListener('visibilitychange', () => {
      cancelAnimationFrame(this.frameId);
      this.lastTime = 0; this.world.acc = 0;
      if (!document.hidden) this.frameId = requestAnimationFrame(t => this.frame(t));
    }, { signal });
    document.addEventListener('fullscreenchange', () => $('fullscreen').setAttribute('aria-pressed', String(!!document.fullscreenElement)), { signal });
    window.addEventListener('pagehide', () => this.savePrefs(), { signal });
    this.frameId = requestAnimationFrame(t => this.frame(t));
    if (!this.prefs.introSeen && !this.reducedMotion) this.intro();
    if (!storage.persistent) notify('Browser storage is unavailable; settings will not persist', 'warn');
  }

  get reducedMotion() { return this.prefs.reducedMotion || reducedQuery.matches; }
  get cap() { return PERFORMANCE_MODES[this.prefs.performance].cap; }
  get presetName() { return this.run ? this.run.def.name : PRESETS.find(p => p.id === this.prefs.preset)?.name || 'Custom'; }

  intro() {
    this.introActive = true;
    playIntro(() => { this.introActive = false; this.prefs.introSeen = true; this.savePrefs(); });
  }

  /* ---------- loop ---------- */
  frame(now) {
    this.frameId = requestAnimationFrame(t => this.frame(t));
    const dt = this.lastTime ? Math.min(0.1, (now - this.lastTime) / 1000) : FIXED_DT;
    this.lastTime = now;
    this.fps += (1 / Math.max(dt, 0.001) - this.fps) * 0.05;
    if (!this.paused && !this.introActive) {
      this.world.advance(dt, () => this.afterStep());
    }
    this.interaction.update(dt);
    this.renderer.draw(this.world, { selected: this.selected, overlay: c => { this.drawChallenge(c); this.inspector.draw(c); this.interaction.draw(c); } });
    this.uiClock += dt;
    if (this.uiClock > 0.2) { this.adapt(this.uiClock); this.uiClock = 0; this.updateReadouts(); }
  }

  afterStep() {
    if (this.run?.update(this.world, FIXED_DT)) this.completeChallenge();
  }

  /** Lower quality after sustained low FPS, and restore it after sustained headroom. */
  adapt(dt) {
    if (this.prefs.performance === 'performance' || this.paused || this.introActive) return;
    this.slow = this.fps < 45 ? this.slow + dt : 0;
    this.fast = this.fps > 56 ? this.fast + dt : 0;
    const r = this.renderer;
    if (this.slow > 3) {
      this.slow = 0;
      if (r.reduced < 2) { r.reduced++; notify('Visual quality reduced to keep the frame rate up', 'warn'); }
      else if (!this.run && this.world.particles.count > 250) {
        this.world.particles.trim(Math.max(250, Math.floor(this.world.particles.count * 0.8)));
        notify('Particle count reduced to keep the frame rate up', 'warn');
      }
    } else if (this.fast > 8 && r.reduced) { this.fast = 0; r.reduced--; }
  }

  updateReadouts() {
    $('fps').textContent = `${Math.round(this.fps)} FPS`;
    const t = this.world.time;
    $('clock').textContent = `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(1).padStart(4, '0')}`;
    $('progress').style.transform = `scaleX(${(t % 10) / 10})`;
    this.inspector.update();
    if (this.run) {
      $('challenge-status').textContent = this.run.done ? `Completed in ${this.run.elapsed.toFixed(1)} s` : this.run.status.text;
      const v = this.run.done ? 1 : this.run.status.value;
      $('challenge-bar').value = v;
      $('challenge-hold').textContent = !this.run.done && this.run.held > 0 && this.run.def.hold >= 1 ? `Holding ${this.run.held.toFixed(1)} / ${this.run.def.hold} s` : '';
    }
  }

  fit() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    const w = Math.round(box.width), height = Math.round(box.height);
    if (w < 50 || height < 50) return;
    const moved = w !== Math.round(this.world.width) || height !== Math.round(this.world.height);
    if (moved) {
      this.interaction.cancel();
      // Keep challenge target areas centred with the rest of the scene.
      for (const zone of [this.run?.state.zone, this.run?.state.ring]) if (zone) { zone.x += (w - this.world.width) / 2; zone.y += (height - this.world.height) / 2; }
      this.world.resize(w, height);
    }
    this.renderer.resize(w, height);
  }

  /* ---------- simulation actions ---------- */
  setPaused(paused) {
    this.paused = paused;
    this.world.acc = 0;
    $('state').textContent = paused ? '❚❚ Paused' : '● Running';
    $('state').classList.toggle('paused', paused);
    $('play').setAttribute('aria-pressed', String(!paused));
    $('pause').setAttribute('aria-pressed', String(paused));
  }
  singleStep() { this.setPaused(true); this.world.step(FIXED_DT); this.afterStep(); this.updateReadouts(); }
  changed() { if (!this.run) this.dirty = true; }
  select(obj) { this.selected = obj; if (obj && this.tools.active === 'inspect' && !isMobile()) setPanel('inspector', true); this.inspector.update(); }
  deleteSelected() {
    const s = this.selected;
    if (!s || s.locked) return;
    if (s.trail) { s.dead = true; this.world.particles.sweep(); } else this.world.remove(s);
    this.select(null); this.changed();
  }

  async confirmReplace() { return !this.dirty || confirmDialog('Replace the current experiment? Unsaved changes will be lost.', 'Replace'); }

  endChallenge() {
    if (this.cannonBefore) { Object.assign(this.tools.values.cannon, this.cannonBefore); this.cannonBefore = null; }
    this.lockControls(false);
    this.run = null;
    $('challenge').hidden = true;
  }

  /** Physics edits are locked during challenges so goals cannot be trivialised. */
  lockControls(locked) {
    for (const id of ['gravity-controls', 'field-controls', 'motion-controls', 'particle-controls', 'count-presets', 'material-picker', 'material-controls', 'reset-physics', 'collisions', 'random']) {
      $(id).inert = locked;
      $(id).classList.toggle('locked', locked);
    }
  }

  loadPresetNow(id) {
    this.endChallenge();
    const count = Math.min(this.prefs.count, this.cap);
    const preset = loadPreset(this.world, id, count);
    if (this.world.settings.trail === DEFAULT_PHYSICS.trail) this.world.settings.trail = this.prefs.trail;
    this.world.settings.glow = this.prefs.glow;
    this.prefs.preset = preset.id;
    this.restore = null;
    this.afterLoad(preset.name);
  }

  async loadPreset(id) {
    if (!(await this.confirmReplace())) return;
    this.loadPresetNow(id);
    this.savePrefs();
    notify(`${this.presetName} initialised`);
  }

  afterLoad(name) {
    this.selected = null; this.dirty = false; this.world.acc = 0;
    $('scene-name').value = name;
    this.syncControls();
    this.inspector.update();
  }

  reset() {
    this.interaction.cancel();
    if (this.run) return this.startChallenge(this.run.def.id);
    if (this.restore) { applyScene(this.world, this.restore); this.afterLoad(this.restore.name); }
    else this.loadPresetNow(this.prefs.preset);
    notify('Scene reset');
  }

  clearParticles() { this.world.particles.clear(); this.selected = null; this.changed(); this.updateReadouts(); }

  randomize() {
    const w = this.world;
    if (!w.particles.count) this.setCount(Math.min(this.prefs.count, this.cap));
    for (const p of w.particles.list) {
      p.x = Math.random() * w.width; p.y = Math.random() * w.height; p.px = p.x; p.py = p.y; p.len = 0;
      const a = Math.random() * Math.PI * 2, v = Math.random() * 200;
      p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
    }
    if (!this.run && Math.random() < 0.7) {
      const type = Math.random() < 0.5 ? 'vortex' : 'gravity';
      w.addField(type, w.width * (0.2 + Math.random() * 0.6), w.height * (0.2 + Math.random() * 0.6), { strength: type === 'vortex' ? 240 : 6, radius: 300 });
    }
    this.changed();
    notify('Particle positions and velocities randomised');
  }

  setCount(n) {
    const list = this.world.particles, target = Math.min(n, this.cap);
    if (list.count > target) list.trim(target);
    else {
      const w = this.world;
      while (list.count < target && w.spawn(list.count % 4 === 3 ? 'ion' : 'plasma', Math.random() * w.width, Math.random() * w.height, (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 80));
    }
  }

  /* ---------- scenes ---------- */
  data() { return serialize(this.world, $('scene-name').value.trim().slice(0, 60) || 'Untitled experiment', this.renderer.colorMode); }

  async saveScene() {
    if (this.run) return notify('Exit the challenge before saving a scene', 'warn');
    const data = this.data();
    if (scenes.all().some(s => s.name === data.name) && !(await confirmDialog(`Overwrite the saved scene “${data.name}”?`, 'Overwrite'))) return;
    if (scenes.save(data)) { this.dirty = false; notify(`Saved “${data.name}”`, 'success'); }
    else notify('Could not save: storage is full or blocked. Use Export JSON instead.', 'warn');
  }

  openScenes() {
    const list = $('scene-list');
    const items = scenes.all().map(s => {
      const li = h('li');
      const load = h('button', { type: 'button', class: 'grow' }, s.name);
      load.addEventListener('click', () => this.loadScene(JSON.stringify(s)));
      const del = h('button', { type: 'button', 'aria-label': `Delete ${s.name}` }, 'Delete');
      del.addEventListener('click', async () => { if (await confirmDialog(`Delete “${s.name}”?`, 'Delete')) { scenes.remove(s.name); this.openScenes(); } });
      li.append(load, del);
      return li;
    });
    list.replaceChildren(...(items.length ? items : [h('li', { class: 'muted' }, 'No saved scenes yet.')]));
    openDialog('scenes');
  }

  async loadScene(text) {
    let scene;
    try { scene = parseScene(text); } catch (e) { return notify(e.message, 'warn'); }
    if (!(await this.confirmReplace())) return;
    this.endChallenge();
    applyScene(this.world, scene);
    this.restore = scene;
    this.prefs.colorMode = this.renderer.colorMode = scene.colorMode;
    this.afterLoad(scene.name);
    $('scenes').close();
    notify(`Loaded “${scene.name}”`, 'success');
  }

  async importFile(file) {
    if (!file) return;
    if (file.size > LIMITS.maxSceneBytes) return notify('File is too large (2 MB limit)', 'warn');
    try { await this.loadScene(await file.text()); } catch { notify('Could not read that file', 'warn'); }
  }

  exportScene() {
    const data = this.data();
    download(`${data.name.replace(/[^\p{L}\p{N} _-]/gu, '') || 'vortex'}.vortex.json`, new Blob([JSON.stringify(data)], { type: 'application/json' }));
  }

  async screenshot() {
    this.renderer.draw(this.world, {});
    const blob = await this.renderer.snapshot(this.prefs.brand);
    if (!blob) return notify('Screenshot failed', 'warn');
    download(`vortex-${Date.now()}.png`, blob);
    notify('Screenshot saved', 'success');
  }

  /* ---------- challenges ---------- */
  async startChallenge(id) {
    if (!this.run && !(await this.confirmReplace())) return;
    this.interaction.cancel();
    this.run = new ChallengeRun(id, this.world);
    this.selected = null; this.dirty = false;
    const def = this.run.def;
    this.tools.select(def.tool);
    if (id === 'orbit') {
      const c = this.tools.values.cannon;
      this.cannonBefore ||= { count: c.count, speed: c.speed };
      Object.assign(c, { count: 1, speed: 140 });
      this.tools.select('cannon');
    }
    this.lockControls(true);
    $('challenge').hidden = false;
    $('challenge-title').textContent = def.name;
    $('challenge-text').textContent = def.text;
    const best = storage.get('best', {})[id];
    $('challenge-best').textContent = best ? `Best: ${best.toFixed(1)} s` : 'No best time yet';
    $('scene-name').value = def.name;
    this.syncControls();
    this.setPaused(false);
  }

  completeChallenge() {
    const best = storage.get('best', {}), id = this.run.def.id, time = this.run.elapsed;
    if (!best[id] || time < best[id]) { best[id] = time; storage.set('best', best); $('challenge-best').textContent = `New best: ${time.toFixed(1)} s`; }
    notify(`${this.run.def.name} complete in ${time.toFixed(1)} s`, 'success');
    this.world.addEffect('ring', this.world.width / 2, this.world.height / 2, { radius: Math.min(this.world.width, this.world.height) / 2, ttl: 1.2 });
  }

  drawChallenge(c) {
    const s = this.run?.state;
    if (!s) return;
    const W = this.world.width, H = this.world.height;
    c.save(); c.setLineDash([8, 8]); c.lineWidth = 1.5; c.strokeStyle = '#C4A1FF'; c.fillStyle = '#F5EFFF'; c.font = '600 28px system-ui'; c.textAlign = 'center';
    const circle = (x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); };
    if (s.zone) circle(s.zone.x, s.zone.y, s.zone.r);
    if (s.ring) { circle(s.ring.x, s.ring.y, s.ring.inner); circle(s.ring.x, s.ring.y, s.ring.outer); }
    if (s.split) {
      c.fillStyle = 'rgba(255,0,127,0.07)'; c.fillRect(0, 0, W * s.split[0], H);
      c.fillStyle = 'rgba(91,140,255,0.07)'; c.fillRect(W * s.split[1], 0, W * (1 - s.split[1]), H);
      c.fillStyle = '#F5EFFF'; c.fillText('+', W * s.split[0] / 2, 46); c.fillText('−', W * (1 + s.split[1]) / 2, 46);
    }
    c.restore();
  }

  /* ---------- window ---------- */
  async fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { notify('Fullscreen is not available on this device', 'warn'); }
  }
  presentation(on) {
    this.presenting = on;
    this.interaction.cancel();
    document.body.classList.toggle('presenting', on);
    $('exit-presentation').hidden = !on;
    (on ? $('exit-presentation') : $('present')).focus();
  }
  openShortcuts() { openDialog('shortcuts'); }
  escape() {
    if (this.interaction.cancel()) return;
    if (this.presenting) return this.presentation(false);
    if (this.selected) return this.select(null);
    if (isMobile()) { setPanel('dock', false); setPanel('inspector', false); }
  }

  /* ---------- preferences ---------- */
  applyPrefs() {
    const r = this.renderer, p = this.prefs;
    r.mode = p.performance; r.reduced = 0; r.colorMode = p.colorMode; r.still = this.reducedMotion;
    const gridChanged = r.grid !== p.grid;
    r.grid = p.grid;
    document.body.classList.toggle('calm', this.reducedMotion);
    if (r.width) { r.resize(r.width, r.height); if (gridChanged) r.paintBackground(); }
    if (this.world.particles.count > this.cap) this.world.particles.trim(this.cap);
  }
  savePrefs() { if (!this.wiped) storage.set('prefs', this.prefs); }

  /* ---------- UI construction ---------- */
  syncControls() { this.sync.forEach(fn => fn()); }

  buildUI(signal) {
    const on = (id, fn, type = 'click') => $(id).addEventListener(type, fn, { signal });

    const grid = $('tool-grid');
    for (const t of TOOLS) {
      const b = h('button', { type: 'button', class: 'tool', 'data-tool': t.id, 'aria-label': `${t.name}, shortcut ${t.key.toUpperCase()}`, 'data-tip': `${t.name} (${t.key.toUpperCase()})` });
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${t.icon}</svg><span>${t.name.replace('Particle ', '')}</span>`;
      b.addEventListener('click', () => { this.tools.select(t.id); }, { signal });
      grid.append(b);
    }
    const showTool = tool => {
      grid.querySelectorAll('.tool').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === tool.id)));
      $('tool-name').textContent = tool.name;
      $('tool-hint').textContent = tool.hint;
      $('mobile-tool').textContent = tool.name;
      const host = $('tool-params'), values = this.tools.values[tool.id];
      host.replaceChildren();
      for (const p of tool.params) {
        if (p.options) select(host, { label: p.label, options: p.options, value: values[p.key], onChange: v => { values[p.key] = v; } });
        else slider(host, { label: p.label, min: p.min, max: p.max, step: p.step, value: values[p.key], reset: p.value, onInput: v => { values[p.key] = v; } });
      }
    };
    this.tools.listeners.push(showTool);
    showTool(this.tools.tool);

    const physics = (host, key, label, step, format, after) => {
      const [min, max] = PHYSICS_RANGES[key];
      const show = slider($(host), { label, min, max, step, value: this.world.settings[key], reset: DEFAULT_PHYSICS[key], format, onInput: v => {
        this.world.settings[key] = v; after?.(v); this.changed();
      } });
      this.sync.push(() => show(this.world.settings[key]));
    };
    const times = v => `${v.toFixed(2)}×`;
    physics('gravity-controls', 'gravity', 'Gravity strength', 10, v => `${v} px/s²`);
    physics('gravity-controls', 'gravityAngle', 'Gravity direction', 1, v => `${v}°`);
    physics('field-controls', 'magnetic', 'Magnetic strength', 0.1, times);
    physics('field-controls', 'vortex', 'Vortex strength', 0.1, times);
    physics('motion-controls', 'speed', 'Simulation speed', 0.25, times, () => this.syncControls());
    physics('motion-controls', 'elasticity', 'Collision elasticity', 0.05, v => v.toFixed(2));
    physics('motion-controls', 'air', 'Air resistance', 0.05, v => v.toFixed(2));

    const count = slider($('particle-controls'), { label: 'Particle count', min: 0, max: 4000, step: 50, value: this.prefs.count, reset: 750, onInput: v => {
      this.prefs.count = Math.min(v, this.cap); this.setCount(this.prefs.count); this.changed(); this.savePrefs();
    } });
    this.sync.push(() => count(Math.min(this.cap, Math.round(this.world.particles.count / 50) * 50)));
    const chips = $('count-presets');
    for (const [name, n] of COUNT_PRESETS) {
      const b = h('button', { type: 'button', 'data-count': n }, `${name} ${n}`);
      b.addEventListener('click', () => { this.prefs.count = n; this.setCount(n); this.syncControls(); this.changed(); this.savePrefs(); }, { signal });
      chips.append(b);
    }
    this.sync.push(() => chips.querySelectorAll('button').forEach(b => {
      const n = Number(b.dataset.count);
      b.disabled = n > this.cap || (n === 3000 && weakDevice());
      b.title = b.disabled ? 'Requires Cinematic mode on capable hardware' : '';
      b.setAttribute('aria-pressed', String(n === this.prefs.count));
    }));
    const resize = () => { for (const p of this.world.particles.list) { p.r = p.baseR * this.world.settings.size; p.mass = p.baseM * this.world.settings.mass; } };
    physics('particle-controls', 'size', 'Particle size', 0.1, times, resize);
    physics('particle-controls', 'mass', 'Particle mass', 0.25, times, resize);
    physics('particle-controls', 'lifetime', 'Particle lifetime', 1, v => (v ? `${v} s` : 'Material'));
    physics('particle-controls', 'trail', 'Trail length', 1, v => String(v), v => { this.prefs.trail = v; this.savePrefs(); });
    physics('particle-controls', 'glow', 'Glow intensity', 0.1, v => v.toFixed(1), v => { this.prefs.glow = v; this.savePrefs(); });
    const boundary = select($('motion-controls'), { label: 'Boundary behaviour', options: BOUNDARY_MODES.map(m => [m, m === 'wrap' ? 'Wrap around' : m[0].toUpperCase() + m.slice(1)]), value: 'bounce', onChange: v => { this.world.settings.boundary = v; this.changed(); } });
    this.sync.push(() => boundary(this.world.settings.boundary));
    const collide = $('collisions');
    collide.addEventListener('change', () => { this.world.settings.collisions = collide.checked; this.changed(); }, { signal });
    this.sync.push(() => { collide.checked = this.world.settings.collisions; });
    on('reset-physics', () => {
      Object.assign(this.world.settings, DEFAULT_PHYSICS);
      this.prefs.glow = 1; this.prefs.trail = 12; resize(); this.syncControls(); this.changed(); notify('Physics settings reset');
    });

    // Material editor changes both future and live particles of that material.
    let material = 'plasma';
    const buildMaterial = () => {
      const host = $('material-controls'), m = this.world.materials[material], d = MATERIALS[material];
      host.replaceChildren();
      const live = () => this.world.particles.list.filter(p => p.material === material);
      const add = (key, label, min, max, step, apply) => slider(host, { label, min, max, step, value: m[key], reset: d[key], onInput: v => { m[key] = v; apply?.(v); this.changed(); } });
      const radii = () => live().forEach(p => { p.baseR = m.rMin + ((p.id * 0.618) % 1) * Math.max(0, m.rMax - m.rMin); p.r = p.baseR * this.world.settings.size; });
      add('mass', 'Default mass', 0.1, 20, 0.1, v => live().forEach(p => { p.baseM = v; p.mass = v * this.world.settings.mass; }));
      add('rMin', 'Minimum radius', 0.5, 10, 0.1, radii);
      add('rMax', 'Maximum radius', 0.5, 12, 0.1, radii);
      add('charge', 'Charge', -1, 1, 0.1, v => live().forEach(p => { p.charge = material === 'ion' && p.id % 2 ? -v : v; }));
      add('damping', 'Damping', 0, 2, 0.01);
      add('trail', 'Trail behaviour', 0, 1.5, 0.05);
      add('life', 'Lifetime (s, 0 = endless)', 0, 60, 1, v => live().forEach(p => { p.life = v; p.age = 0; }));
      const row = h('div', { class: 'field' }), input = h('input', { type: 'color', id: 'material-color', value: m.color });
      input.addEventListener('input', () => { m.color = input.value.toUpperCase(); this.changed(); });
      row.append(h('label', { for: 'material-color' }, 'Colour (Plasma mode)'), input);
      host.append(row);
    };
    select($('material-picker'), { label: 'Material', options: Object.entries(MATERIALS).map(([k, m]) => [k, m.name]), value: material, onChange: v => { material = v; buildMaterial(); } });
    this.sync.push(buildMaterial);

    on('play', () => this.setPaused(false));
    on('pause', () => this.setPaused(true));
    on('step', () => this.singleStep());
    on('reset', () => this.reset());
    on('clear', () => this.clearParticles());
    on('random', () => this.randomize());
    on('shot', () => this.screenshot());
    on('save', () => this.saveScene());
    on('load', () => this.openScenes());
    on('export', () => this.exportScene());
    on('import', () => $('file').click());
    on('file', e => { this.importFile(e.target.files[0]); e.target.value = ''; }, 'change');
    on('scene-name', () => this.changed(), 'input');
    const speeds = $('speeds');
    for (const v of [0.25, 0.5, 1, 1.5, 2]) {
      const b = h('button', { type: 'button', 'data-speed': v }, `${v}×`);
      b.addEventListener('click', () => { this.world.settings.speed = v; this.syncControls(); }, { signal });
      speeds.append(b);
    }
    this.sync.push(() => speeds.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === this.world.settings.speed))));

    document.querySelectorAll('[data-panel]').forEach(b => b.addEventListener('click', () => {
      const name = b.dataset.panel, open = document.body.classList.contains(`no-${name}`);
      setPanel(name, open);
      if (isMobile()) { if (open) setPanel(name === 'dock' ? 'inspector' : 'dock', false); }
      else { this.prefs[name] = open; this.savePrefs(); }
    }, { signal }));
    on('fullscreen', () => this.fullscreen());
    on('present', () => this.presentation(true));
    on('exit-presentation', () => this.presentation(false));
    on('settings-button', () => openDialog('settings'));
    on('help', () => this.openShortcuts());
    $('shortcut-list').append(...SHORTCUTS.map(([k, v]) => { const d = h('div'); d.append(h('dt', {}, k), h('dd', {}, v)); return d; }));

    on('presets-button', () => { this.buildPreviews(); openDialog('presets'); });
    on('challenges-button', () => {
      const best = storage.get('best', {});
      $('challenge-list').replaceChildren(...CHALLENGES.map(c => {
        const b = h('button', { type: 'button', class: 'card' });
        b.append(h('strong', {}, c.name), h('span', {}, c.text), h('em', {}, best[c.id] ? `✓ Best ${best[c.id].toFixed(1)} s` : 'Not completed'));
        b.addEventListener('click', () => { $('challenges').close(); setPanel('dock', !isMobile()); this.startChallenge(c.id); });
        return b;
      }));
      openDialog('challenges');
    });
    on('challenge-restart', () => this.startChallenge(this.run.def.id));
    on('challenge-exit', () => { this.endChallenge(); this.loadPresetNow(this.prefs.preset); });

    const settings = $('settings-body');
    const colorSelect = select(settings, { label: 'Colour mode', options: COLOR_MODES.map(m => [m, m[0].toUpperCase() + m.slice(1)]), value: this.prefs.colorMode, onChange: v => { this.prefs.colorMode = v; this.applyPrefs(); this.savePrefs(); } });
    const perfSelect = select(settings, { label: 'Performance mode', options: Object.entries(PERFORMANCE_MODES).map(([k, m]) => [k, m.name]), value: this.prefs.performance, onChange: v => { this.prefs.performance = v; this.prefs.count = Math.min(this.prefs.count, this.cap); this.applyPrefs(); this.syncControls(); this.savePrefs(); } });
    this.sync.push(() => { colorSelect(this.renderer.colorMode); perfSelect(this.prefs.performance); });
    for (const [key, label] of [['grid', 'Measurement grid'], ['reducedMotion', 'Reduce motion'], ['brand', 'Branding on screenshots']]) {
      const row = h('label', { class: 'check' }), box = h('input', { type: 'checkbox' });
      box.checked = this.prefs[key];
      box.addEventListener('change', () => { this.prefs[key] = box.checked; this.applyPrefs(); this.savePrefs(); });
      this.sync.push(() => { box.checked = this.prefs[key]; });
      row.append(box, label);
      settings.append(row);
    }
    on('replay', () => { $('settings').close(); this.intro(); });
    on('restore', async () => {
      if (!(await confirmDialog('Restore all preferences to their defaults?', 'Restore'))) return;
      Object.assign(this.prefs, DEFAULT_PREFS, { introSeen: true });
      this.applyPrefs(); setPanel('dock', !isMobile()); setPanel('inspector', !isMobile()); this.syncControls(); this.savePrefs();
    });
    on('clear-scenes', async () => { if (await confirmDialog('Delete every saved scene?', 'Delete')) { scenes.clear(); notify('Saved scenes cleared'); } });
    on('clear-data', async () => {
      if (!(await confirmDialog('Delete all VORTEX data: settings, scenes and best times?', 'Delete everything'))) return;
      this.wiped = true; storage.clearAll(); location.reload();
    });
  }

  /** Preview art is a short real simulation of each preset, drawn once. */
  buildPreviews() {
    const host = $('preset-list');
    if (!host.children.length) for (const preset of PRESETS) {
      const b = h('button', { type: 'button', class: 'card', 'data-preset': preset.id });
      const canvas = h('canvas', { width: 320, height: 180, role: 'img', 'aria-label': `Preview of ${preset.name}: ${preset.desc}` });
      const tags = h('span', { class: 'tags' });
      preset.tags.forEach(t => tags.append(h('i', {}, t)));
      b.append(canvas, h('strong', {}, preset.name), h('span', {}, preset.desc), tags);
      b.addEventListener('click', () => { $('presets').close(); if (isMobile()) setPanel('dock', false); this.loadPreset(preset.id); });
      host.append(b);
      const mini = new World(640, 360), r = new Renderer(canvas);
      loadPreset(mini, preset.id, 220);
      for (let i = 0; i < 60; i++) mini.step();
      r.width = 640; r.height = 360; r.dpr = 0.5; r.mode = 'balanced'; r.grid = preset.id === 'empty';
      r.paintBackground(); r.draw(mini);
    }
    host.querySelectorAll('[data-preset]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.preset === this.prefs.preset)));
  }

  destroy() {
    cancelAnimationFrame(this.frameId);
    this.observer.disconnect();
    this.abort.abort();
  }
}

window.vortex = new App();
