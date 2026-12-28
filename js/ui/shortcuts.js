import { TOOLS } from '../tools/tool-manager.js';

export const SHORTCUTS = [
  ['Space', 'Play / pause'], ['.', 'Single step'], ['R', 'Reset scene'],
  ...TOOLS.map(t => [t.key.toUpperCase(), t.name]),
  ['S', 'Save scene'], ['F', 'Fullscreen'], ['H', 'Toggle interface'], ['Delete', 'Delete selected'],
  ['Arrows + Enter', 'Use tool from keyboard (canvas focused)'], ['Esc', 'Close or cancel'], ['?', 'This guide'],
];

export function initShortcuts(app, signal) {
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || app.introActive) return;
    if (document.querySelector('dialog[open]')) return;
    const t = e.target;
    if (t.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
    // Space and Enter must keep their native meaning on focused buttons.
    if ((e.key === ' ' || e.key === 'Enter') && /^(BUTTON|SUMMARY|A)$/.test(t.tagName)) return;
    const key = e.key.toLowerCase();
    const tool = TOOLS.find(x => x.key === key);
    if (tool) app.tools.select(tool.id);
    else if (key === ' ') app.setPaused(!app.paused);
    else if (key === '.') app.singleStep();
    else if (key === 'r') app.reset();
    else if (key === 's') app.saveScene();
    else if (key === 'f') app.fullscreen();
    else if (key === 'h') app.presentation(!app.presenting);
    else if (key === '?') app.openShortcuts();
    else if (key === 'delete' || key === 'backspace') app.deleteSelected();
    else if (key === 'escape') app.escape();
    else return;
    e.preventDefault();
  }, { signal });
}
