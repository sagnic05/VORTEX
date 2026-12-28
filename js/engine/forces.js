/** Simplified, game-style force models. They are approximations, not accurate physics. */
export const GRAVITY_K = 4e5;
export const SOFTENING = 40;
export const MAGNET_K = 2.2e6;

export const horizon = f => 12 + f.strength * 1.2;
const edge = (d, R) => Math.max(0, Math.min(1, (R - d) / (R * 0.25)));

/** Softened inverse-square pull of a gravity well or black hole at distance d. */
export function wellAccel(f, d) {
  return (GRAVITY_K * f.strength) / (d * d + SOFTENING * SOFTENING) * edge(d, f.radius);
}
export const orbitSpeed = (f, d) => Math.sqrt(wellAccel(f, d) * d);

/** Accumulate the effect of one field into particle p (ax/ay; some also edit velocity). */
export function applyField(p, f, settings, dt) {
  const dx = f.x - p.x, dy = f.y - p.y;
  const d2 = dx * dx + dy * dy;
  if (d2 > f.radius * f.radius) return;
  const d = Math.sqrt(d2) || 0.001, nx = dx / d, ny = dy / d;
  const fall = 1 - d / f.radius;
  switch (f.type) {
    case 'gravity': {
      const a = wellAccel(f, d);
      p.ax += nx * a; p.ay += ny * a;
      break;
    }
    case 'blackhole': {
      const h = horizon(f);
      if (d < h) { p.dead = true; f.absorbed = (f.absorbed || 0) + 1; if (p.tag) f.absorbedTagged = (f.absorbedTagged || 0) + 1; return; }
      const a = wellAccel(f, d);
      p.ax += nx * a - ny * a * 0.02; p.ay += ny * a + nx * a * 0.02;
      if (d < h * 6) { const k = Math.exp(-0.12 * (1 - d / (h * 6)) * dt); p.vx *= k; p.vy *= k; }
      break;
    }
    case 'magnetic': {
      if (!p.charge) return;
      const s = f.strength * settings.magnetic;
      // Like polarity repels, opposite attracts.
      const a = -f.polarity * p.charge * MAGNET_K * s / (d2 + 6400) * edge(d, f.radius);
      p.ax += nx * a / p.mass; p.ay += ny * a / p.mass;
      // Lorentz-style deflection as a pure rotation, so it adds no energy.
      const ang = f.polarity * p.charge * s * fall * 1.2 * dt / p.mass;
      const c = Math.cos(ang), sn = Math.sin(ang), vx = p.vx;
      p.vx = vx * c - p.vy * sn; p.vy = vx * sn + p.vy * c;
      break;
    }
    case 'vortex': {
      const w = Math.min(1, fall * 2);
      const spin = f.strength * settings.vortex * f.direction;
      const tx = ny * spin + nx * f.pull, ty = -nx * spin + ny * f.pull;
      p.ax += (tx - p.vx) * 2.5 * w; p.ay += (ty - p.vy) * 2.5 * w;
      // Centripetal support, so fast particles spiral instead of being flung out.
      const vt = p.vx * ny - p.vy * nx, hold = vt * vt / Math.max(d, 40) * w;
      p.ax += nx * hold; p.ay += ny * hold;
      break;
    }
    case 'wind': {
      const w = Math.min(1, fall * 2);
      p.ax += f.dx * f.strength * w / Math.sqrt(p.mass);
      p.ay += f.dy * f.strength * w / Math.sqrt(p.mass);
      break;
    }
    case 'repulse': {
      const a = f.strength * fall / Math.sqrt(p.mass);
      p.ax -= nx * a; p.ay -= ny * a;
      break;
    }
  }
}

/** Radial velocity impulse used by explosions. Returns the number of particles hit. */
export function explode(list, x, y, force, radius) {
  let hit = 0;
  for (const p of list) {
    const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy);
    if (d >= radius || p.frozen) continue;
    const a = d > 0.001 ? Math.atan2(dy, dx) : p.id * 2.399;
    const v = force * (1 - 0.6 * d / radius) / Math.sqrt(Math.max(0.5, p.mass));
    p.vx += Math.cos(a) * v; p.vy += Math.sin(a) * v;
    hit++;
  }
  return hit;
}
