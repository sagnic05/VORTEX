import { h, slider, select } from './controls.js';
import { kineticEnergy } from '../engine/physics.js';

const fmt = (v, d = 0) => v.toLocaleString('en-US', { maximumFractionDigits: d });
const NAMES = { gravity: 'Gravity well', blackhole: 'Black hole', magnetic: 'Magnetic source', vortex: 'Vortex', wind: 'Wind zone', freeze: 'Freeze field' };

function rows(host, pairs) {
  if (host.children.length !== pairs.length) host.replaceChildren(...pairs.map(() => { const d = h('div'); d.append(h('dt'), h('dd')); return d; }));
  pairs.forEach(([k, v], i) => {
    const [dt, dd] = host.children[i].children;
    if (dt.textContent !== k) dt.textContent = k;
    if (dd.textContent !== v) dd.textContent = v;
  });
}

export class Inspector {
  constructor(app) {
    this.app = app;
    this.stats = document.getElementById('stats');
    this.details = document.getElementById('details');
    this.editor = document.getElementById('editor');
    this.empty = document.getElementById('nothing');
    this.shown = undefined;
  }

  update() {
    const { app } = this, s = app.world.stats();
    rows(this.stats, [
      ['Particles', fmt(s.count)], ['Force fields', fmt(s.fields)], ['Walls', fmt(s.walls)],
      ['Average speed', `${fmt(s.avgSpeed)} px/s`], ['Simulation speed', `${app.world.settings.speed}×`],
      ['Kinetic energy (approx.)', fmt(s.energy / 1000) + ' k'], ['FPS', fmt(app.fps)],
      ['Preset', app.presetName], ['Performance', app.prefs.performance[0].toUpperCase() + app.prefs.performance.slice(1) + (app.renderer.reduced ? ' (reduced)' : '')],
    ]);
    const sel = app.selected;
    if (sel && (sel.dead || (sel.trail ? !app.world.particles.list.includes(sel) : !app.world.fields.includes(sel) && !app.world.walls.includes(sel)))) app.selected = null;
    if (app.selected !== this.shown) this.build(app.selected);
    const p = app.selected;
    if (p?.trail) rows(this.details, [
      ['ID', `#${p.id}`], ['Material', app.world.materials[p.material].name], ['Position', `${fmt(p.x)}, ${fmt(p.y)}`],
      ['Velocity', `${fmt(p.vx)}, ${fmt(p.vy)}`], ['Speed', `${fmt(Math.hypot(p.vx, p.vy))} px/s`],
      ['Mass', fmt(p.mass, 2)], ['Charge', fmt(p.charge, 1)], ['Kinetic energy', fmt(kineticEnergy(p))],
    ]);
  }

  build(sel) {
    this.shown = sel;
    this.details.replaceChildren(); this.editor.replaceChildren();
    this.empty.hidden = !!sel;
    if (!sel) return;
    const app = this.app, ed = this.editor;
    const edit = (label, key, min, max, step) => slider(ed, { label, min, max, step, value: sel[key], onInput: v => { sel[key] = v; app.changed(); } });
    const button = (text, fn) => { const b = h('button', { type: 'button', class: 'wide' }, text); b.addEventListener('click', fn); ed.append(b); };
    if (sel.trail) return button('Deselect particle', () => app.select(null));
    if (sel.type) {
      ed.append(h('h3', {}, NAMES[sel.type] || sel.type));
      if (sel.locked) { ed.append(h('p', { class: 'muted' }, 'Locked by the active challenge.')); return; }
      if (sel.type === 'wind') edit('Strength', 'strength', 50, 900, 10);
      else if (sel.type === 'vortex') { edit('Angular strength', 'strength', 40, 600, 10); edit('Inward pull', 'pull', 0, 200, 5); }
      else if (sel.type === 'magnetic') edit('Strength', 'strength', 0.2, 5, 0.1);
      else if (sel.type !== 'freeze') edit('Mass', 'strength', 1, 30, 1);
      edit('Radius', 'radius', 40, Math.max(900, Math.ceil(sel.radius)), 1);
      if (sel.type === 'magnetic') select(ed, { label: 'Polarity', options: [[1, 'Positive (+)'], [-1, 'Negative (−)']], value: sel.polarity, onChange: v => { sel.polarity = v; app.changed(); } });
      if (sel.type === 'vortex') select(ed, { label: 'Rotation', options: [[1, 'Clockwise'], [-1, 'Counterclockwise']], value: sel.direction, onChange: v => { sel.direction = v; app.changed(); } });
    } else {
      ed.append(h('h3', {}, 'Wall'));
      edit('Thickness', 'thickness', 2, 30, 1); edit('Elasticity', 'elasticity', 0, 1, 0.05);
    }
    button('Delete selected', () => app.deleteSelected());
  }

  /** Highlight ring and velocity vector for the selected particle. */
  draw(c) {
    const p = this.app.selected;
    if (!p?.trail) return;
    c.save();
    c.strokeStyle = '#F5EFFF'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(p.x, p.y, p.r + 7, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + p.vx * 0.2, p.y + p.vy * 0.2); c.stroke();
    c.restore();
  }
}
