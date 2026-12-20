// Local persistence. Every change is written to localStorage immediately,
// so closing the tab, locking the phone or a crash loses nothing.

const KEY = 'contraction-timer.v1';

export const DEFAULT_SETTINGS = { rule: '511', keepAwake: true, vibrate: true };

export function newId(now = Date.now()) {
  return now.toString(36) + '-' + Math.random().toString(36).slice(2, 8);
}

const num = x => typeof x === 'number' && isFinite(x);

// Accepts anything (old saves, synced documents) and returns a clean
// contraction or null.
export function clean(c) {
  if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !/^[\w.~:@+-]{1,80}$/.test(c.id)) return null;
  if (!num(c.start)) return null;
  const end = num(c.end) && c.end >= c.start ? c.end : null;
  const intensity = [0, 1, 2, 3].includes(c.intensity) ? c.intensity : 0;
  return {
    id: c.id,
    start: c.start,
    end,
    intensity,
    note: typeof c.note === 'string' ? c.note.slice(0, 300) : '',
    updated: num(c.updated) ? c.updated : c.start,
    deleted: c.deleted === true,
  };
}

// Last edit wins, item by item. Deleted items are kept as tombstones so a
// deletion can travel to other devices.
export function merge(local, remote) {
  const byId = new Map();
  for (const c of local) byId.set(c.id, c);
  let changed = false;
  for (const r of remote) {
    const c = clean(r);
    if (!c) continue;
    const l = byId.get(c.id);
    if (!l || c.updated > l.updated) { byId.set(c.id, c); changed = true; }
  }
  return { list: [...byId.values()].sort((a, b) => a.start - b.start), changed };
}

// Only one contraction may be running. If two devices both started one,
// keep the latest running and close the others where it starts.
export function fixOverlaps(list, now) {
  const running = list.filter(c => !c.deleted && c.end == null).sort((a, b) => a.start - b.start);
  if (running.length < 2) return list;
  const keep = running[running.length - 1];
  return list.map(c => (c.end == null && !c.deleted && c !== keep)
    ? { ...c, end: Math.min(keep.start, now), updated: now } : c);
}

export function storageAvailable() {
  try {
    const k = KEY + '.probe';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch { return false; }
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { contractions: [], settings: { ...DEFAULT_SETTINGS } };
    const d = JSON.parse(raw);
    return {
      contractions: (Array.isArray(d.contractions) ? d.contractions : []).map(clean).filter(Boolean),
      settings: { ...DEFAULT_SETTINGS, ...(d.settings || {}) },
    };
  } catch {
    return { contractions: [], settings: { ...DEFAULT_SETTINGS } };
  }
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify({
      v: 1, contractions: state.contractions, settings: state.settings,
    }));
    return true;
  } catch { return false; }
}

export const STORAGE_KEY = KEY;
