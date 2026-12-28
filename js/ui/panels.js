/** Modal dialogs (native <dialog> supplies focus trapping and Escape) and side panels. */
export const openDialog = id => { const d = document.getElementById(id); if (!d.open) d.showModal(); return d; };

export function confirmDialog(message, okLabel = 'Confirm') {
  const d = document.getElementById('confirm');
  d.querySelector('p').textContent = message;
  d.querySelector('[value=ok]').textContent = okLabel;
  d.returnValue = '';
  d.showModal();
  return new Promise(resolve => d.addEventListener('close', () => resolve(d.returnValue === 'ok'), { once: true }));
}

export function initDialogs(signal) {
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => {
    if (e.target === d || e.target.closest('[data-close]')) d.close();
  }, { signal }));
}

export const isMobile = () => matchMedia('(max-width: 820px), (max-height: 500px)').matches;

export function setPanel(name, open) {
  const el = document.getElementById(name);
  document.body.classList.toggle(`no-${name}`, !open);
  el.inert = !open;
  document.querySelector(`[data-panel="${name}"]`)?.setAttribute('aria-expanded', String(open));
}
