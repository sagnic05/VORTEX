let last = '', lastAt = 0;
export function notify(message, kind = 'info') {
  const now = performance.now();
  if (message === last && now - lastAt < 2500) return;
  last = message; lastAt = now;
  const host = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = (kind === 'warn' ? '⚠ ' : kind === 'success' ? '✓ ' : '') + message;
  host.append(el);
  while (host.children.length > 3) host.firstChild.remove();
  setTimeout(() => el.remove(), 3200);
}
