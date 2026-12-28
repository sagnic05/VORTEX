import { LIMITS } from '../config.js';

/** Semi-implicit Euler with damping, acceleration/speed clamps and NaN recovery. */
export function integrate(p, damping, dt) {
  const a = Math.hypot(p.ax, p.ay);
  if (a > LIMITS.maxAccel) { p.ax *= LIMITS.maxAccel / a; p.ay *= LIMITS.maxAccel / a; }
  const k = Math.exp(-damping * dt);
  p.vx = (p.vx + p.ax * dt) * k;
  p.vy = (p.vy + p.ay * dt) * k;
  const v = Math.hypot(p.vx, p.vy);
  if (v > LIMITS.maxSpeed) { p.vx *= LIMITS.maxSpeed / v; p.vy *= LIMITS.maxSpeed / v; }
  if (!Number.isFinite(p.vx) || !Number.isFinite(p.vy)) { p.vx = 0; p.vy = 0; }
  p.px = p.x; p.py = p.y;
  p.x += p.vx * dt; p.y += p.vy * dt;
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) { p.x = p.px; p.y = p.py; p.vx = 0; p.vy = 0; }
}

export const kineticEnergy = p => 0.5 * p.mass * (p.vx * p.vx + p.vy * p.vy);
