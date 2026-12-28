export const PALETTE = { void: '#09070F', space: '#10091C', reactor: '#25113D', magenta: '#FF007F', ultra: '#8B00FF', pink: '#FF66CC', lavender: '#C4A1FF', white: '#F5EFFF', muted: '#A99BB9' };

export const FIXED_DT = 1 / 60;
export const LIMITS = { maxSpeed: 900, maxAccel: 6000, maxParticles: 5000, maxFields: 40, maxWalls: 200, maxTrail: 30, maxSceneBytes: 2_000_000 };

export const MATERIALS = {
  plasma: { name: 'Plasma', mass: 1, rMin: 1.6, rMax: 2.8, charge: 0.4, damping: 0, color: '#FF007F', trail: 1, life: 0, jitter: 0 },
  ion: { name: 'Ion', mass: 1, rMin: 1.8, rMax: 2.8, charge: 1, damping: 0.02, color: '#C4A1FF', trail: 0.7, life: 0, jitter: 0 },
  dust: { name: 'Cosmic Dust', mass: 0.3, rMin: 0.8, rMax: 1.7, charge: 0, damping: 0.08, color: '#D9C8FF', trail: 0.35, life: 0, jitter: 0 },
  heavy: { name: 'Heavy Matter', mass: 6, rMin: 3.5, rMax: 6, charge: 0, damping: 0.02, color: '#8B00FF', trail: 0.4, life: 0, jitter: 0 },
  ember: { name: 'Ember', mass: 0.7, rMin: 1.4, rMax: 2.6, charge: 0.2, damping: 0.15, color: '#FF7A6B', trail: 0.8, life: 6, jitter: 30 },
  quantum: { name: 'Quantum', mass: 0.4, rMin: 1, rMax: 1.8, charge: -0.6, damping: 0.05, color: '#FF66CC', trail: 0.9, life: 0, jitter: 260 },
};

export const COUNT_PRESETS = [['Low', 250], ['Balanced', 750], ['High', 1500], ['Ultra', 3000]];
export const PERFORMANCE_MODES = {
  performance: { name: 'Performance', cap: 1000, dpr: 1, glow: 0.45, trail: 0.4 },
  balanced: { name: 'Balanced', cap: 2000, dpr: 1.5, glow: 1, trail: 1 },
  cinematic: { name: 'Cinematic', cap: 4000, dpr: 2, glow: 1.2, trail: 1.3 },
};
export const COLOR_MODES = ['plasma', 'ultraviolet', 'spectral', 'thermal', 'velocity', 'charge', 'monochrome'];
export const BOUNDARY_MODES = ['bounce', 'wrap', 'absorb', 'contain'];

export const DEFAULT_PHYSICS = {
  gravity: 0, gravityAngle: 90, speed: 1, elasticity: 0.9, air: 0.05, magnetic: 1, vortex: 1,
  size: 1, mass: 1, lifetime: 0, trail: 12, glow: 1, boundary: 'bounce', collisions: true,
};
export const PHYSICS_RANGES = {
  gravity: [0, 900], gravityAngle: [0, 359], speed: [0.25, 2], elasticity: [0, 1], air: [0, 2],
  magnetic: [0, 3], vortex: [0, 3], size: [0.5, 2.5], mass: [0.25, 4], lifetime: [0, 30], trail: [0, 30], glow: [0, 1.5],
};
export const DEFAULT_PREFS = {
  colorMode: 'plasma', performance: 'balanced', count: 750, glow: 1, trail: 12, grid: true,
  dock: true, inspector: true, introSeen: false, reducedMotion: false, preset: 'singularity', brand: true,
};
