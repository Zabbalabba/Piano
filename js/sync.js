// Optional backup to the Claude artifact store. When the page runs as a
// Claude artifact, each contraction is also saved in the viewer's private
// space (data/users/<id>/...), so it survives a cleared browser and shows up
// on the same person's other devices. Anywhere else this does nothing and
// the app works from localStorage alone.

export async function startSync({ getItems, applyRemote, onStatus }) {
  const use = window.claude && window.claude.use;
  if (typeof use !== 'function') return null;
  let db, user, uid;
  try {
    [db, user] = await Promise.all([use('db'), use('user')]);
    uid = db && user ? await user.id() : null;
  } catch { return null; }
  if (!db || !uid) return null;

  const col = db.doc(`data/users/${uid}/tracker`).collection('contractions');
  const known = new Map(); // id -> `updated` the store has confirmed
  let ready = false, busy = false, again = false, retry = null, dead = false;

  onStatus('connecting');
  const slow = setTimeout(() => onStatus('slow'), 10000);

  col.onSnapshot(snap => {
    const remote = [];
    for (const d of snap.docs) {
      const body = d.data();
      if (!body) continue;
      remote.push({ ...body, id: d.id });
      if (typeof body.updated === 'number') known.set(d.id, Math.max(known.get(d.id) || 0, body.updated));
    }
    applyRemote(remote);
    if (!snap.metadata.fromCache && !ready) {
      ready = true;
      clearTimeout(slow);
      onStatus('on');
      flush();
    }
  }, () => {
    dead = true;
    clearTimeout(slow);
    onStatus('off');
  });

  async function flush() {
    if (!ready || dead) return;
    if (busy) { again = true; return; }
    busy = true;
    try {
      do {
        again = false;
        for (const c of getItems()) {
          if ((known.get(c.id) || 0) >= c.updated) continue;
          // One write at a time, awaited, so no document has overlapping writes.
          await col.doc(c.id).set({
            start: c.start, end: c.end, intensity: c.intensity, note: c.note,
            updated: c.updated, deleted: c.deleted,
          });
          known.set(c.id, c.updated);
        }
      } while (again);
      onStatus('on');
    } catch (e) {
      const code = e && e.code;
      if (code === 'quota_exceeded') onStatus('full');
      else if (code === 'revoked' || code === 'invalid_argument' || code === 'not_granted') { dead = true; onStatus('off'); }
      else {
        onStatus('retrying');
        clearTimeout(retry);
        retry = setTimeout(flush, 5000 + Math.random() * 3000);
      }
    } finally {
      busy = false;
    }
  }

  return { flush };
}
