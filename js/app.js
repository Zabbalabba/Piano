import {
  RULES, active, annotate, visible, windowStats, evaluate,
  clock, dur, timeOfDay, summary, csv, INTENSITY, MIN, SEC, splitDuration, parseDuration,
} from './labour.js';
import { load, save, merge, clean, newId, fixOverlaps, storageAvailable, STORAGE_KEY } from './store.js';
import { startSync } from './sync.js';

{
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inClaude = typeof window.claude?.use === 'function';

  const STUCK_AFTER = 3 * MIN;       // offer to stop a forgotten timer
  const DOUBLE_TAP = 700;            // ignore a second tap this soon
  const SHORT = 5 * SEC;             // warn that a contraction was very short

  let state = load();
  let undoStack = [];
  let lastToggle = 0;
  let sync = null;
  let wakeLock = null;
  const canSave = storageAvailable();

  // ---------- changing data ----------

  const list = () => state.contractions;
  const same = (a, b) => a.start === b.start && a.end === b.end && a.intensity === b.intensity &&
    a.note === b.note && a.deleted === b.deleted;

  function persist() {
    const ok = save(state);
    if (!ok && canSave) setSaved('Couldn\u2019t save. Storage may be full.', true);
    sync?.flush();
  }

  function commit(next, label) {
    undoStack.push({ label, before: list() });
    if (undoStack.length > 50) undoStack.shift();
    state.contractions = next;
    persist();
    render();
  }

  // Undo restores the earlier list but stamps the restored items as new
  // edits, so the change also wins on other devices.
  function undo() {
    const step = undoStack.pop();
    if (!step) return;
    const now = Date.now();
    const before = new Map(step.before.map(c => [c.id, c]));
    const next = list().map(c => {
      const b = before.get(c.id);
      if (!b) return { ...c, deleted: true, updated: now };
      before.delete(c.id);
      return same(b, c) ? c : { ...b, updated: now };
    });
    for (const b of before.values()) next.push({ ...b, updated: now });
    state.contractions = next.sort((a, b) => a.start - b.start);
    persist();
    render();
    toast(`Undid ${step.label}`);
  }

  function update(id, patch, label) {
    const now = Date.now();
    commit(list().map(c => (c.id === id ? { ...c, ...patch, updated: now } : c)), label);
  }

  function toggle() {
    const now = Date.now();
    if (now - lastToggle < DOUBLE_TAP) return;
    lastToggle = now;
    const run = active(list());
    if (run) {
      update(run.id, { end: now }, 'stop');
      buzz(30);
      if (now - run.start < SHORT) toast('That one was very short.', true);
    } else {
      commit([...list(), { id: newId(now), start: now, end: null, intensity: 0, note: '', updated: now, deleted: false }], 'start');
      buzz([40, 60, 40]);
    }
  }

  function buzz(p) {
    if (state.settings.vibrate) try { navigator.vibrate?.(p); } catch {}
  }

  // ---------- rendering ----------

  function render() {
    renderTimer();
    renderStatus();
    renderStats();
    renderChart();
    renderList();
    $('undo').hidden = !undoStack.length;
    $('undo').textContent = undoStack.length ? `Undo ${undoStack[undoStack.length - 1].label}` : 'Undo';
  }

  function renderTimer() {
    const now = Date.now();
    const run = active(list());
    const btn = $('btn');
    const done = annotate(list()).filter(c => c.end != null);
    const last = done[done.length - 1];
    btn.classList.toggle('on', !!run);
    if (run) {
      const t = now - run.start;
      $('btnLabel').textContent = 'Stop';
      $('btnTime').textContent = clock(t);
      $('btnSub').textContent = 'tap when it fades';
      btn.style.setProperty('--p', Math.min(1, t / MIN).toFixed(3));
      btn.setAttribute('aria-label', `Stop contraction, running for ${dur(t)}`);
      $('since').textContent = last ? `${dur(run.start - last.start)} since the previous one started` : 'First contraction';
      $('stuck').hidden = t < STUCK_AFTER;
    } else {
      $('btnLabel').textContent = 'Start';
      $('btnTime').textContent = '';
      $('btnSub').textContent = 'contraction';
      btn.style.setProperty('--p', 0);
      btn.setAttribute('aria-label', 'Start contraction');
      $('since').textContent = last ? `Last one lasted ${dur(last.duration)} \u00b7 started ${dur(now - last.start)} ago` : '';
      $('stuck').hidden = true;
    }
    const showAfter = !run && last && now - last.end < 15 * MIN;
    $('after').hidden = !showAfter;
    if (showAfter) {
      for (const b of document.querySelectorAll('#after [data-int]')) {
        b.setAttribute('aria-pressed', String(Number(b.dataset.int) === last.intensity));
      }
    }
  }

  function renderStatus() {
    const ev = evaluate(list(), Date.now(), state.settings.rule);
    const r = ev.rule;
    const h = ev.hour;
    $('ruleBtn').textContent = r.label;
    const el = $('status');
    el.classList.toggle('met', ev.state === 'met');
    let title, text;
    const gap = `every ${dur(h.avgInterval)}, lasting ${dur(h.avgDuration)}`;
    switch (ev.state) {
      case 'none':
        title = list().some(c => !c.deleted) ? 'Keep timing' : 'Start timing when a contraction begins';
        text = list().some(c => !c.deleted)
          ? 'A pattern shows after a few contractions.'
          : 'Tap the button as a tightening starts, and again as it fades.';
        break;
      case 'not-yet': {
        title = `Not ${r.label} yet`;
        const need = [];
        if (ev.tooFarApart) need.push(`${r.intervalMin} minutes apart or closer`);
        if (ev.tooShort) need.push('lasting about a minute');
        text = `Last hour: ${gap}. For ${r.label} they need to be ${need.join(' and ')}.`;
        break;
      }
      case 'lapsed':
        title = 'Contractions have spaced out';
        text = `None for ${dur(ev.since)}. Keep timing if they come back.`;
        break;
      case 'building':
        title = `${r.label} pattern for ${dur(ev.span)}`;
        text = `Contractions ${gap}. It needs to keep up for ${r.sustainMin} minutes.`;
        break;
      case 'met':
        title = `${r.label} reached: active labour may have started`;
        text = `Contractions ${gap} for over an hour. Call your midwife or birth unit and follow their advice.`;
        break;
    }
    $('statusTitle').textContent = title;
    $('statusText').textContent = text;
    $('bar').hidden = ev.state !== 'building';
    $('barFill').style.width = `${Math.round(ev.progress * 100)}%`;
  }

  function renderStats() {
    const h = windowStats(list(), Date.now());
    $('sInt').textContent = h.avgInterval != null ? dur(h.avgInterval) : '–';
    $('sDur').textContent = h.avgDuration != null ? dur(h.avgDuration) : '–';
    $('sCount').textContent = h.count;
  }

  const color = i => ['var(--muted)', 'var(--mild)', 'var(--mod)', 'var(--strong)'][i || 0];

  function renderChart() {
    const svg = $('chart');
    const W = svg.clientWidth || 600, H = svg.clientHeight || 170;
    const now = Date.now();
    const left = 34, bottom = 22, top = 8;
    const t1 = now, t0 = now - 120 * MIN;
    const x = t => left + ((t - t0) / (t1 - t0)) * (W - left - 4);
    const yMax = 120 * SEC;
    const y = d => H - bottom - (Math.min(d, yMax) / yMax) * (H - bottom - top);
    let out = '';
    for (const [d, lab] of [[0, '0'], [60 * SEC, '1m'], [120 * SEC, '2m']]) {
      out += `<line class="${d === 60 * SEC ? 'goal' : 'grid'}" x1="${left}" x2="${W - 4}" y1="${y(d)}" y2="${y(d)}"/>`;
      out += `<text x="${left - 6}" y="${y(d) + 4}" text-anchor="end">${lab}</text>`;
    }
    // Hour and half-hour ticks.
    const step = 30 * MIN;
    const first = Math.ceil(t0 / step) * step;
    for (let t = first; t <= t1; t += step) {
      const px = x(t);
      if (px < left + 20 || px > W - 64) continue;
      out += `<text x="${px}" y="${H - 4}" text-anchor="middle">${esc(timeOfDay(t))}</text>`;
    }
    out += `<text x="${W - 4}" y="${H - 4}" text-anchor="end">now</text>`;
    for (const c of visible(list())) {
      const end = c.end ?? now;
      if (end < t0) continue;
      const d = end - c.start;
      const xa = Math.max(left, x(c.start));
      const w = Math.max(4, x(end) - xa);
      out += `<rect x="${xa}" y="${y(d)}" width="${w}" height="${H - bottom - y(d)}" rx="2" fill="${color(c.intensity)}"${c.end == null ? ' opacity=".7"' : ''}/>`;
    }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = out;
  }

  let listSig = '';
  function renderList() {
    const rows = annotate(list()).reverse();
    const sig = JSON.stringify(rows.map(r => [r.id, r.start, r.end, r.intensity, r.note]));
    $('empty').hidden = rows.length > 0;
    $('list').hidden = rows.length === 0;
    if (sig === listSig) return;
    listSig = sig;
    $('rows').innerHTML = rows.map(c => {
      const strength = c.intensity
        ? `<span class="dot" style="background:${color(c.intensity)}"></span>${INTENSITY[c.intensity]}` : '';
      const main = `<tr data-id="${esc(c.id)}"${c.note ? ' class="hasNote"' : ''}>
        <td><button class="link" type="button" data-edit="${esc(c.id)}" aria-label="Edit contraction at ${esc(timeOfDay(c.start))}">${esc(timeOfDay(c.start))}</button></td>
        ${c.end == null ? '<td class="live">timing\u2026</td>' : `<td>${dur(c.duration)}</td>`}
        <td>${c.interval != null ? dur(c.interval) : '–'}</td>
        <td>${strength}</td></tr>`;
      return c.note ? main + `<tr data-id="${esc(c.id)}"><td class="note" colspan="4">${esc(c.note)}</td></tr>` : main;
    }).join('');
  }

  function setSaved(text, bad = false) {
    $('saved').textContent = text;
    $('saved').classList.toggle('bad', bad);
  }

  let toastTimer;
  function toast(text, withUndo = false) {
    $('toastText').textContent = text;
    $('toastUndo').hidden = !withUndo;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, withUndo ? 6000 : 2500);
  }

  // ---------- edit dialog ----------

  const pad = n => String(n).padStart(2, '0');
  const toInput = ms => {
    if (ms == null) return '';
    const d = new Date(ms);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  // "YYYY-MM-DDTHH:MM(:SS)" without a zone parses as local time.
  const fromInput = v => (v ? new Date(v).getTime() : null);

  // The form shows a start time and a duration in minutes and seconds.
  // Underneath, a contraction is still stored as exact start and end
  // timestamps. Fields left untouched keep their exact original values, so
  // opening and saving never rounds anything.
  let editing = null; // { id, isNew, running, orig: { startText, start, mText, sText, duration } }

  function openEdit(id, isNew = false) {
    const now = Date.now();
    const c = isNew
      ? { id: newId(now), start: now - 2 * MIN, end: now - MIN, intensity: 0, note: '' }
      : list().find(x => x.id === id);
    if (!c) return;
    const duration = c.end != null ? c.end - c.start : null;
    const parts = splitDuration(duration);
    editing = {
      id: c.id, isNew, running: !isNew && c.end == null,
      orig: { startText: toInput(c.start), start: c.start, mText: parts.m, sText: parts.s, duration },
    };
    $('editTitle').textContent = isNew ? 'Add a missed contraction' : 'Edit contraction';
    $('eStart').value = editing.orig.startText;
    $('eMin').value = parts.m;
    $('eSec').value = parts.s;
    $(`eInt${c.intensity || 0}`).checked = true;
    $('eNote').value = c.note || '';
    $('eDelete').hidden = isNew;
    $('eErr').textContent = '';
    showLen();
    $('editDlg').showModal();
  }

  // Reads the form, keeping exact original values for untouched fields.
  function readTimes() {
    const o = editing.orig;
    const startText = $('eStart').value;
    const start = startText === o.startText ? o.start : fromInput(startText);
    const mText = $('eMin').value, sText = $('eSec').value;
    const duration = mText.trim() === o.mText && sText.trim() === o.sText ? o.duration : parseDuration(mText, sText);
    return { start, duration };
  }

  const timeWithSeconds = ms => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });

  function showLen() {
    const { start, duration } = readTimes();
    let text = '';
    if (duration == null) text = editing.running ? 'Still being timed. Leave empty to keep timing.' : '';
    else if (typeof duration === 'number' && start && !isNaN(start)) text = `Started ${timeWithSeconds(start)}, ended ${timeWithSeconds(start + duration)}`;
    $('eLen').textContent = text;
  }

  function saveEdit(ev) {
    ev.preventDefault();
    const now = Date.now();
    const { start, duration } = readTimes();
    const err = msg => { $('eErr').textContent = msg; };
    if (!start || isNaN(start)) return err('Enter when it started.');
    if (start > now + MIN) return err('The start time is in the future.');
    if (typeof duration === 'string') return err(duration);
    if (duration == null && !editing.running) return err('Enter how long it lasted.');
    const end = duration == null ? null : start + duration;
    if (end != null && end > now + MIN) return err('That would end in the future. Check the start time and duration.');
    const others = visible(list()).filter(c => c.id !== editing.id);
    const clash = others.find(c => start < (c.end ?? now) && (end ?? now) > c.start);
    if (clash) return err(`That overlaps the contraction at ${timeOfDay(clash.start)}.`);
    const intensity = Number(document.querySelector('input[name=eInt]:checked')?.value || 0);
    const patch = { start, end, intensity, note: $('eNote').value.trim().slice(0, 300) };
    if (editing.isNew) {
      commit([...list(), clean({ id: editing.id, ...patch, updated: now, deleted: false })], 'add');
    } else {
      update(editing.id, patch, 'edit');
    }
    $('editDlg').close();
  }

  // ---------- settings ----------

  function renderSettings() {
    $('rules').innerHTML = Object.values(RULES).map(r => `
      <label class="radio"><input type="radio" name="rule" id="rule${r.id}" value="${r.id}"${r.id === state.settings.rule ? ' checked' : ''}>
      <span><b>${r.label}</b>: ${r.intervalMin} minutes apart, lasting 1 minute, for 1 hour<small>${esc(r.hint)}</small></span></label>`).join('');
    $('keepAwake').checked = !!state.settings.keepAwake;
    $('vibrate').checked = !!state.settings.vibrate;
  }

  function setSetting(k, v) {
    state.settings = { ...state.settings, [k]: v };
    save(state);
    render();
  }

  // ---------- screen wake lock ----------

  async function wake() {
    const note = $('wakeNote');
    if (!state.settings.keepAwake || document.visibilityState !== 'visible') {
      wakeLock?.release?.().catch(() => {});
      wakeLock = null;
      note.textContent = '';
      return;
    }
    if (wakeLock) return;
    if (!('wakeLock' in navigator)) {
      note.textContent = 'This browser can\u2019t keep the screen on. The timer still keeps counting while the screen is off.';
      return;
    }
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
      note.textContent = 'The screen will stay on while this page is open.';
    } catch {
      note.textContent = 'The screen may still turn off here. That\u2019s fine: the timer keeps counting.';
    }
  }

  // ---------- export ----------

  async function copyText(text, done) {
    try {
      await navigator.clipboard.writeText(text);
      toast(done);
    } catch {
      // Fallback for browsers without clipboard access.
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.append(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch {}
      ta.remove();
      toast(ok ? done : 'Couldn\u2019t copy here.');
    }
  }

  let downloads = null;
  async function exportCsv() {
    const data = csv(list());
    const d = new Date();
    const filename = `contractions-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.csv`;
    if (downloads) {
      try { await downloads.save({ filename, data }); } catch { /* the viewer declined */ }
      return;
    }
    if (inClaude) return copyText(data, 'CSV copied');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'text/csv' }));
    a.download = filename;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- events ----------

  $('btn').addEventListener('click', toggle);
  document.addEventListener('keydown', e => {
    if (e.code !== 'Space' || e.repeat || document.querySelector('dialog[open]')) return;
    if (e.target.closest('input, textarea, select, button, a')) return;
    e.preventDefault();
    toggle();
  });
  $('undo').addEventListener('click', undo);
  $('toastUndo').addEventListener('click', () => { $('toast').hidden = true; undo(); });

  $('after').addEventListener('click', e => {
    const b = e.target.closest('[data-int]');
    if (!b) return;
    const done = visible(list()).filter(c => c.end != null);
    const last = done[done.length - 1];
    if (!last) return;
    const v = Number(b.dataset.int);
    update(last.id, { intensity: last.intensity === v ? 0 : v }, 'strength');
  });

  $('stuckStop').addEventListener('click', () => { lastToggle = 0; toggle(); });
  $('stuckEdit').addEventListener('click', () => { const r = active(list()); if (r) openEdit(r.id); });

  $('rows').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-id]');
    if (tr) openEdit(tr.dataset.id);
  });
  $('add').addEventListener('click', () => openEdit(null, true));
  $('editForm').addEventListener('submit', saveEdit);
  $('eStart').addEventListener('input', showLen);
  $('eMin').addEventListener('input', showLen);
  $('eSec').addEventListener('input', showLen);
  $('eCancel').addEventListener('click', () => $('editDlg').close());
  $('eDelete').addEventListener('click', () => {
    update(editing.id, { deleted: true }, 'delete');
    $('editDlg').close();
    toast('Contraction deleted', true);
  });

  $('copy').addEventListener('click', () => copyText(summary(list(), Date.now(), state.settings.rule), 'Summary copied'));
  $('csv').addEventListener('click', exportCsv);
  $('clear').addEventListener('click', () => {
    if (!visible(list()).length) return;
    $('confirmDlg').returnValue = '';
    $('confirmDlg').showModal();
  });
  $('confirmDlg').addEventListener('close', () => {
    if ($('confirmDlg').returnValue !== 'yes') return;
    const now = Date.now();
    commit(list().map(c => (c.deleted ? c : { ...c, deleted: true, updated: now })), 'clear');
    toast('List cleared', true);
  });

  const openSettings = () => { renderSettings(); $('settingsDlg').showModal(); };
  $('settingsBtn').addEventListener('click', openSettings);
  $('ruleBtn').addEventListener('click', openSettings);
  $('rules').addEventListener('change', e => setSetting('rule', e.target.value));
  $('keepAwake').addEventListener('change', e => { setSetting('keepAwake', e.target.checked); wake(); });
  $('vibrate').addEventListener('change', e => setSetting('vibrate', e.target.checked));

  // Another tab or window changed the data.
  addEventListener('storage', e => {
    if (e.key !== STORAGE_KEY) return;
    const fresh = load();
    state.contractions = merge(state.contractions, fresh.contractions).list;
    state.settings = fresh.settings;
    render();
  });
  document.addEventListener('visibilitychange', () => { render(); wake(); });
  const ro = new ResizeObserver(() => renderChart());
  ro.observe($('chart'));

  // ---------- start ----------

  function start(hot = {}) {
    if (Array.isArray(hot.c)) state.contractions = merge(state.contractions, hot.c).list;
    state.contractions = fixOverlaps(state.contractions, Date.now());
    if (!canSave) { $('noStore').hidden = false; setSaved('Not saving', true); }
    render();
    wake();
    setInterval(renderTimer, 250);
    setInterval(() => { renderStatus(); renderStats(); renderChart(); }, 5000);
    window.claude?.hot?.snapshot?.(() => ({ c: state.contractions }));

    if (inClaude) {
      window.claude.use('downloads').then(d => { downloads = d; }).catch(() => {});
      startSync({
        getItems: () => state.contractions,
        applyRemote: remote => {
          const m = merge(state.contractions, remote);
          if (!m.changed) return;
          state.contractions = fixOverlaps(m.list, Date.now());
          save(state);
          render();
        },
        onStatus: s => {
          const map = {
            connecting: ['Saved on this device', false],
            slow: ['Saved on this device; backup not reachable yet', false],
            on: ['Saved and backed up', false],
            retrying: ['Saved on this device; backup will retry', false],
            full: ['Saved on this device; backup is full', true],
            off: [canSave ? 'Saved on this device' : 'Not saving', !canSave],
          }[s];
          if (map) setSaved(...map);
        },
      }).then(s => { sync = s; }).catch(() => {});
    } else if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }

  const hot = window.claude?.hot;
  if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
}
