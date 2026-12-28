const P = (key, label, min, max, value, step = 1) => ({ key, label, min, max, value, step });
const S = (key, label, options, value) => ({ key, label, options, value });
const MATERIAL_OPTIONS = [['plasma', 'Plasma'], ['ion', 'Ion'], ['dust', 'Cosmic Dust'], ['heavy', 'Heavy Matter'], ['ember', 'Ember'], ['quantum', 'Quantum']];

export const TOOLS = [
  { id: 'gravity', name: 'Gravity Well', key: 'g', hint: 'Click to place. Drag a core to move it.', icon: '<circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="10" stroke-dasharray="3 4"/>',
    params: [P('strength', 'Mass', 1, 20, 6), P('radius', 'Radius', 80, 900, 500, 10)] },
  { id: 'blackhole', name: 'Black Hole', key: 'b', hint: 'Click to open a singularity.', icon: '<circle cx="12" cy="12" r="4" fill="currentColor"/><ellipse cx="12" cy="12" rx="11" ry="4.5" transform="rotate(-18 12 12)"/>',
    params: [P('strength', 'Mass', 2, 30, 10), P('radius', 'Radius', 100, 900, 500, 10)] },
  { id: 'repulsor', name: 'Repulsor', key: 'q', hint: 'Hold to push particles away.', icon: '<circle cx="12" cy="12" r="3"/><path d="M12 7V2m0 20v-5M7 12H2m20 0h-5M9.5 4L12 1.8 14.5 4M9.5 20l2.5 2.2 2.5-2.2"/>',
    params: [P('force', 'Force', 200, 4000, 1600, 100), P('radius', 'Radius', 60, 400, 170, 10)] },
  { id: 'magnetic', name: 'Magnetic Field', key: 'm', hint: 'Click to place a pole. Affects charged particles.', icon: '<path d="M5 3v9a7 7 0 0014 0V3h-4v9a3 3 0 01-6 0V3zM5 7h4m6 0h4"/>',
    params: [S('polarity', 'Polarity', [[1, 'Positive (+)'], [-1, 'Negative (−)']], 1), P('strength', 'Strength', 0.2, 5, 1.8, 0.1), P('radius', 'Radius', 100, 900, 380, 10)] },
  { id: 'vortex', name: 'Vortex', key: 'v', hint: 'Click to spin up a rotating field.', icon: '<path d="M12 12c2-1 4 1 2 3s-6 1-6-3 5-7 9-4 3 11-4 13S2 16 3 10"/>',
    params: [S('direction', 'Rotation', [[1, 'Clockwise'], [-1, 'Counterclockwise']], 1), P('strength', 'Angular strength', 40, 600, 260, 10), P('pull', 'Inward pull', 0, 200, 40, 5), P('radius', 'Radius', 80, 600, 280, 10)] },
  { id: 'cannon', name: 'Particle Cannon', key: 'c', hint: 'Drag to aim, release to fire.', icon: '<path d="M4 20l10-10m-5-4l9 9 3-8-4-4zM3 17l4 4"/>',
    params: [P('speed', 'Launch speed', 60, 900, 340, 10), P('spread', 'Spread (°)', 0, 60, 8), P('count', 'Particles', 1, 120, 40), S('material', 'Material', MATERIAL_OPTIONS, 'plasma')] },
  { id: 'explosion', name: 'Explosion', key: 'e', hint: 'Click to detonate.', icon: '<path d="M12 2l2 6 6-3-3 6 5 2-6 2 2 6-5-4-4 5v-6l-6 1 5-5-5-4 7 1z"/>',
    params: [P('force', 'Force', 100, 900, 480, 10), P('radius', 'Radius', 80, 500, 240, 10)] },
  { id: 'brush', name: 'Particle Brush', key: 'p', hint: 'Drag to paint particles.', icon: '<path d="M14 4l6 6-8 8-6-6zM6 12c-4 2-1 6-4 9 5 1 9-1 10-3"/>',
    params: [S('material', 'Material', MATERIAL_OPTIONS, 'plasma'), P('size', 'Brush size', 4, 80, 24), P('density', 'Density', 1, 20, 5), S('tint', 'Colour', [['', 'Material default'], ['#FF007F', 'Magenta'], ['#8B00FF', 'Ultraviolet'], ['#F5EFFF', 'White'], ['#5CFFB0', 'Aurora']], ''), P('mass', 'Mass', 0.2, 10, 1, 0.2), S('charge', 'Charge', [['auto', 'Material default'], [1, 'Positive'], [0, 'Neutral'], [-1, 'Negative']], 'auto')] },
  { id: 'eraser', name: 'Eraser', key: 'x', hint: 'Drag over particles, fields or walls.', icon: '<path d="M3 16L14 5l6 6-9 9H7zM9 10l6 6M12 20h9"/>',
    params: [P('radius', 'Brush radius', 10, 150, 40, 5)] },
  { id: 'wind', name: 'Wind Stream', key: 'w', hint: 'Drag to set wind direction.', icon: '<path d="M2 8h12a3 3 0 10-3-3M2 12h18a3 3 0 11-3 3M2 16h8a2.5 2.5 0 11-2.5 2.5"/>',
    params: [P('strength', 'Strength', 50, 900, 350, 10), P('radius', 'Radius', 60, 400, 160, 10), S('persist', 'Zone', [[1, 'Persistent'], [0, 'While dragging']], 1)] },
  { id: 'freeze', name: 'Freeze Field', key: 'z', hint: 'Click to immobilise a region.', icon: '<path d="M12 2v20M3.5 7l17 10M3.5 17l17-10M9 3l3 3 3-3M9 21l3-3 3 3"/>',
    params: [P('radius', 'Radius', 40, 300, 110, 10), P('ttl', 'Duration (s)', 1, 20, 5)] },
  { id: 'wall', name: 'Boundary Builder', key: 'l', hint: 'Drag to draw a wall.', icon: '<path d="M4 20L20 4"/><circle cx="4" cy="20" r="2"/><circle cx="20" cy="4" r="2"/>',
    params: [P('thickness', 'Thickness', 2, 30, 8), P('elasticity', 'Elasticity', 0, 1, 0.9, 0.05)] },
  { id: 'inspect', name: 'Particle Inspector', key: 'i', hint: 'Click a particle, field or wall. Drag fields to move.', icon: '<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M10 7v6M7 10h6"/>',
    params: [] },
];

export class ToolManager {
  constructor() {
    this.active = 'gravity';
    this.values = Object.fromEntries(TOOLS.map(t => [t.id, Object.fromEntries(t.params.map(p => [p.key, p.value]))]));
    this.listeners = [];
  }
  get tool() { return TOOLS.find(t => t.id === this.active); }
  get params() { return this.values[this.active]; }
  select(id) { if (TOOLS.some(t => t.id === id)) { this.active = id; this.listeners.forEach(fn => fn(this.tool)); } }
}
