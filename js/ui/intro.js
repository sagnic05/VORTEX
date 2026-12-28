/** Procedural opening (about 3.6 s). Skippable by button, any key or click. */
export function playIntro(onDone) {
  const root = document.getElementById('intro'), canvas = root.querySelector('canvas'), c = canvas.getContext('2d');
  const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 1.5);
  canvas.width = w * dpr; canvas.height = h * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const parts = Array.from({ length: 420 }, (_, i) => ({ a: i * 2.39996, r: 40 + Math.random() * Math.min(w, h) * 0.55, d: Math.random() * 0.5 }));
  const abort = new AbortController();
  let raf = 0, start = 0;
  root.hidden = false; root.classList.remove('reveal', 'leaving');
  const finish = () => {
    if (abort.signal.aborted) return;
    abort.abort(); cancelAnimationFrame(raf);
    root.classList.add('leaving');
    setTimeout(() => { if (root.classList.contains('leaving')) root.hidden = true; }, 500);
    onDone();
  };
  addEventListener('keydown', e => { e.preventDefault(); e.stopImmediatePropagation(); finish(); }, { capture: true, signal: abort.signal });
  root.addEventListener('pointerdown', finish, { signal: abort.signal });
  root.querySelector('button').addEventListener('click', finish, { signal: abort.signal });
  const frame = now => {
    start ||= now;
    const t = (now - start) / 1000, cx = w / 2, cy = h / 2;
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = t < 0.1 ? '#000' : 'rgba(9,7,15,0.28)'; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = '#FF007F';
    c.beginPath(); c.arc(cx, cy, Math.min(4, t * 8), 0, 7); c.fill();
    for (const p of parts) {
      const k = (t - 0.35 - p.d) / 1.5;
      if (k <= 0 || k >= 1) continue;
      const r = p.r * (1 - k * k), a = p.a + k * k * 7;
      c.globalAlpha = Math.min(1, k * 4) * 0.9;
      c.fillStyle = p.a % 3 < 1 ? '#8B00FF' : p.a % 3 < 2 ? '#FF007F' : '#C4A1FF';
      c.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.7, 2.2, 2.2);
    }
    const pulse = (t - 2.1) / 1;
    if (pulse > 0 && pulse < 1) {
      c.globalAlpha = (1 - pulse) * 0.7; c.strokeStyle = '#FF66CC'; c.lineWidth = 2 + 14 * (1 - pulse);
      c.beginPath(); c.arc(cx, cy, pulse * Math.max(w, h) * 0.6, 0, 7); c.stroke();
    }
    c.globalAlpha = 1;
    if (t > 2.3) root.classList.add('reveal');
    if (t > 3.7) finish(); else raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
}
