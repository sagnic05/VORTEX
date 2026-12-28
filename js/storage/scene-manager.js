/** localStorage wrapper that falls back to memory when storage is blocked or full. */
const PREFIX = 'vortex.';
const memory = new Map();

export const storage = {
  persistent: true,
  get(key, fallback) {
    try {
      const raw = memory.has(key) ? memory.get(key) : globalThis.localStorage.getItem(PREFIX + key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch { this.persistent = false; return fallback; }
  },
  set(key, value) {
    const raw = JSON.stringify(value);
    try { globalThis.localStorage.setItem(PREFIX + key, raw); memory.delete(key); return true; }
    catch { this.persistent = false; memory.set(key, raw); return false; }
  },
  remove(key) {
    memory.delete(key);
    try { globalThis.localStorage.removeItem(PREFIX + key); } catch { this.persistent = false; }
  },
  clearAll() { ['prefs', 'scenes', 'best'].forEach(k => this.remove(k)); },
};

export const scenes = {
  all() { const s = storage.get('scenes', []); return Array.isArray(s) ? s : []; },
  /** Saves (replacing same name). Returns false if the browser could not persist it. */
  save(data) {
    const rest = this.all().filter(s => s.name !== data.name);
    return storage.set('scenes', [data, ...rest].slice(0, 20));
  },
  remove(name) { storage.set('scenes', this.all().filter(s => s.name !== name)); },
  clear() { storage.remove('scenes'); },
};
