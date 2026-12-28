/** Particle pairs (via spatial grid), static wall segments and world boundaries. */
export function collideParticles(list, grid, width, height, elasticity, onImpact) {
  let maxR = 2;
  for (const p of list) if (p.r > maxR) maxR = p.r;
  grid.build(list, width, height, Math.max(6, maxR * 2));
  let i = 0, a = null;
  const test = j => {
    if (j <= i) return;
    const b = list[j];
    const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r, d2 = dx * dx + dy * dy;
    if (d2 >= min * min) return;
    const ia = a.frozen ? 0 : 1 / a.mass, ib = b.frozen ? 0 : 1 / b.mass, sum = ia + ib;
    if (!sum) return;
    const d = Math.sqrt(d2);
    const nx = d > 1e-6 ? dx / d : 1, ny = d > 1e-6 ? dy / d : 0;
    const corr = (min - d) * 0.8 / sum;
    a.x -= nx * corr * ia; a.y -= ny * corr * ia; b.x += nx * corr * ib; b.y += ny * corr * ib;
    const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rel >= 0) return;
    const imp = -(1 + elasticity) * rel / sum;
    a.vx -= nx * imp * ia; a.vy -= ny * imp * ia; b.vx += nx * imp * ib; b.vy += ny * imp * ib;
    if (onImpact && rel < -220) onImpact(a.x + nx * a.r, a.y + ny * a.r);
  };
  for (; i < list.length; i++) { a = list[i]; grid.neighbours(a.x, a.y, test); }
}

export function closestOnSegment(px, py, w) {
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((px - w.x1) * dx + (py - w.y1) * dy) / len)) : 0;
  return { x: w.x1 + dx * t, y: w.y1 + dy * t };
}

const side = (w, x, y) => (w.x2 - w.x1) * (y - w.y1) - (w.y2 - w.y1) * (x - w.x1);

/** Swept test (previous to current position) so fast particles cannot tunnel through. */
export function collideWall(p, w) {
  const min = p.r + w.thickness / 2;
  if (Math.max(p.x, p.px) < Math.min(w.x1, w.x2) - min || Math.min(p.x, p.px) > Math.max(w.x1, w.x2) + min ||
      Math.max(p.y, p.py) < Math.min(w.y1, w.y2) - min || Math.min(p.y, p.py) > Math.max(w.y1, w.y2) + min) return;
  const before = side(w, p.px, p.py), after = side(w, p.x, p.y);
  let crossed = false;
  if (before * after < 0) {
    const mx = p.x - p.px, my = p.y - p.py;
    const s1 = mx * (w.y1 - p.py) - my * (w.x1 - p.px), s2 = mx * (w.y2 - p.py) - my * (w.x2 - p.px);
    crossed = s1 * s2 <= 0;
  }
  const c = closestOnSegment(p.x, p.y, w);
  let nx = p.x - c.x, ny = p.y - c.y;
  const d = Math.hypot(nx, ny);
  if (!crossed && d >= min) return;
  if (crossed || d < 1e-6) {
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, s = before >= 0 ? 1 : -1;
    nx = -(w.y2 - w.y1) / len * s; ny = (w.x2 - w.x1) / len * s;
  } else { nx /= d; ny /= d; }
  p.x = c.x + nx * min; p.y = c.y + ny * min;
  const vn = p.vx * nx + p.vy * ny;
  if (vn < 0) { p.vx -= (1 + w.elasticity) * vn * nx; p.vy -= (1 + w.elasticity) * vn * ny; }
}

export function collideBounds(p, width, height, mode, elasticity) {
  if (mode === 'wrap') {
    if (p.x < 0 || p.x > width || p.y < 0 || p.y > height) {
      p.x = ((p.x % width) + width) % width; p.y = ((p.y % height) + height) % height;
      p.px = p.x; p.py = p.y; p.len = 0;
    }
    return;
  }
  if (mode === 'absorb') {
    if (p.x < 0 || p.x > width || p.y < 0 || p.y > height) p.dead = true;
    return;
  }
  if (mode === 'contain') {
    const m = Math.min(width, height) * 0.08;
    if (p.x < m) p.vx += (m - p.x) * 0.25; else if (p.x > width - m) p.vx -= (p.x - width + m) * 0.25;
    if (p.y < m) p.vy += (m - p.y) * 0.25; else if (p.y > height - m) p.vy -= (p.y - height + m) * 0.25;
  }
  const e = mode === 'contain' ? 0.5 : elasticity, r = p.r;
  if (p.x < r) { p.x = r; if (p.vx < 0) p.vx *= -e; }
  else if (p.x > width - r) { p.x = width - r; if (p.vx > 0) p.vx *= -e; }
  if (p.y < r) { p.y = r; if (p.vy < 0) p.vy *= -e; }
  else if (p.y > height - r) { p.y = height - r; if (p.vy > 0) p.vy *= -e; }
}
