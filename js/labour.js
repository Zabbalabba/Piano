// Pure timing logic: no DOM, no storage. Everything here is unit-tested.
//
// A contraction is { id, start, end, intensity, note, updated, deleted }.
// start/end are epoch milliseconds; end is null while it is in progress.
// "Interval" (frequency) is measured start-to-start, the way midwives and
// hospitals ask for it.

export const SEC = 1000;
export const MIN = 60 * SEC;

// Small tolerances so that "about 5 minutes apart, lasting about a minute"
// is not missed by a few seconds of tapping latency. They err towards
// telling you sooner, never later.
export const INTERVAL_GRACE = 15 * SEC;
export const DURATION_GRACE = 5 * SEC;

export const RULES = {
  '511': { id: '511', label: '5-1-1', intervalMin: 5, durationSec: 60, sustainMin: 60,
    hint: 'Common guidance for many first labours.' },
  '411': { id: '411', label: '4-1-1', intervalMin: 4, durationSec: 60, sustainMin: 60,
    hint: 'Often suggested for first babies by hospitals that want you to wait a little longer.' },
  '311': { id: '311', label: '3-1-1', intervalMin: 3, durationSec: 60, sustainMin: 60,
    hint: 'Sometimes used when you live close to your birth place.' },
};

export function getRule(id) {
  return RULES[id] || RULES['511'];
}

export function visible(list) {
  return list.filter(c => !c.deleted).sort((a, b) => a.start - b.start);
}

export function active(list) {
  return visible(list).find(c => c.end == null) || null;
}

// Adds duration, interval (start to start) and rest (end to next start).
export function annotate(list) {
  const v = visible(list);
  return v.map((c, i) => {
    const prev = i ? v[i - 1] : null;
    return {
      ...c,
      duration: c.end != null ? c.end - c.start : null,
      interval: prev ? c.start - prev.start : null,
      rest: prev && prev.end != null ? c.start - prev.end : null,
    };
  });
}

const avg = xs => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

// Averages over completed contractions that started inside the window.
export function windowStats(list, now, windowMs = 60 * MIN) {
  const a = annotate(list).filter(c => c.end != null && c.start >= now - windowMs && c.start <= now);
  const intervals = a.map(c => c.interval).filter(x => x != null && x <= windowMs);
  return {
    count: a.length,
    avgDuration: avg(a.map(c => c.duration)),
    avgInterval: avg(intervals),
  };
}

// Where are we against a rule such as 5-1-1?
// Returns { state, ... } where state is one of:
//   'none'     fewer than two finished contractions
//   'not-yet'  contractions are further apart or shorter than the rule
//   'lapsed'   the pattern was there but no contraction for a while
//   'building' the pattern holds but not yet for the full hour
//   'met'      the pattern has held for the full hour
export function evaluate(list, now, ruleOrId) {
  const rule = typeof ruleOrId === 'string' ? getRule(ruleOrId) : ruleOrId;
  const maxInt = rule.intervalMin * MIN + INTERVAL_GRACE;
  const minDur = rule.durationSec * SEC - DURATION_GRACE;
  const sustain = rule.sustainMin * MIN;
  const a = annotate(list).filter(c => c.end != null);
  const hour = windowStats(list, now, sustain);
  const base = { rule, hour, span: 0, progress: 0 };

  if (a.length < 2) return { ...base, state: 'none' };

  const last = a[a.length - 1];
  // Two missed gaps in a row means the pattern has gone quiet.
  if (now - last.start > 2 * rule.intervalMin * MIN + INTERVAL_GRACE) {
    return { ...base, state: 'lapsed', since: now - last.start };
  }

  // Walk back from the latest contraction and find the earliest one from
  // which the averages still meet the rule, without any long gap.
  let earliest = -1;
  let durSum = 0, intSum = 0, intN = 0;
  for (let k = a.length - 1; k >= 0; k--) {
    durSum += a[k].duration;
    if (k < a.length - 1) {
      const gap = a[k + 1].interval;
      if (gap > 2 * rule.intervalMin * MIN) break;
      intSum += gap; intN++;
    }
    const n = a.length - k;
    if (intN > 0 && intSum / intN <= maxInt && durSum / n >= minDur) earliest = k;
  }

  const hourOk = hour.count >= 2 && hour.avgInterval != null &&
    hour.avgInterval <= maxInt && hour.avgDuration >= minDur;

  if (earliest < 0 || !hourOk) {
    return {
      ...base,
      state: 'not-yet',
      tooFarApart: hour.avgInterval == null || hour.avgInterval > maxInt,
      tooShort: hour.avgDuration == null || hour.avgDuration < minDur,
    };
  }

  const span = last.end - a[earliest].start;
  const progress = Math.min(1, span / sustain);
  return { ...base, state: span >= sustain ? 'met' : 'building', span, progress };
}

// ---------- formatting ----------

const pad = n => String(n).padStart(2, '0');

// 0:42, 1:05, 1:02:03 — for a running clock.
export function clock(ms) {
  const s = Math.max(0, Math.floor(ms / SEC));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

// 42s, 1m 05s, 1h 04m — for reading.
export function dur(ms) {
  if (ms == null || !isFinite(ms)) return '–';
  const s = Math.max(0, Math.round(ms / SEC));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60), r = s % 60;
  if (m < 60) return `${m}m ${pad(r)}s`;
  return `${Math.floor(m / 60)}h ${pad(m % 60)}m`;
}

export function timeOfDay(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export const INTENSITY = ['', 'Mild', 'Moderate', 'Strong'];

// Plain-text summary to read out or paste to a midwife.
export function summary(list, now, ruleId) {
  const ev = evaluate(list, now, ruleId);
  const h = ev.hour;
  const rows = annotate(list).filter(c => c.end != null).slice(-8).reverse();
  const status = {
    none: 'not enough contractions timed yet',
    'not-yet': 'not reached',
    lapsed: 'contractions have slowed down',
    building: `pattern holding for ${dur(ev.span)} of ${ev.rule.sustainMin}m`,
    met: `reached, pattern held for ${dur(ev.span)}`,
  }[ev.state];
  const lines = [
    `Contractions at ${timeOfDay(now)}`,
    `Last hour: ${h.count} contraction${h.count === 1 ? '' : 's'}` +
      (h.count ? `, about every ${dur(h.avgInterval)}, lasting ${dur(h.avgDuration)} on average` : ''),
    `${ev.rule.label}: ${status}`,
  ];
  if (rows.length) {
    lines.push('', 'Most recent:');
    for (const c of rows) {
      lines.push(`${timeOfDay(c.start)}  lasted ${dur(c.duration)}` +
        (c.interval != null ? `, ${dur(c.interval)} after the previous` : '') +
        (c.intensity ? `, ${INTENSITY[c.intensity].toLowerCase()}` : '') +
        (c.note ? ` (${c.note})` : ''));
    }
  }
  return lines.join('\n');
}

function localIso(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function csv(list) {
  const q = s => `"${String(s).replace(/"/g, '""')}"`;
  const rows = annotate(list).map(c => [
    localIso(c.start),
    c.end != null ? localIso(c.end) : '',
    c.duration != null ? Math.round(c.duration / SEC) : '',
    c.interval != null ? Math.round(c.interval / SEC) : '',
    INTENSITY[c.intensity || 0],
    q(c.note || ''),
  ].join(','));
  return ['start,end,duration_seconds,seconds_since_previous_start,intensity,note', ...rows].join('\n') + '\n';
}

// Duration <-> minutes and seconds fields, rounded to the nearest second.
export function splitDuration(ms) {
  if (ms == null || !isFinite(ms)) return { m: '', s: '' };
  const total = Math.max(0, Math.round(ms / SEC));
  return { m: String(Math.floor(total / 60)), s: String(total % 60).padStart(2, '0') };
}

// Returns milliseconds, null when both fields are empty, or an error string.
export function parseDuration(mText, sText) {
  const m = String(mText ?? '').trim(), s = String(sText ?? '').trim();
  if (!m && !s) return null;
  if ((m && !/^\d{1,2}$/.test(m)) || (s && !/^\d{1,2}$/.test(s))) return 'Use whole numbers for minutes and seconds.';
  const mins = Number(m || 0), secs = Number(s || 0);
  if (secs > 59) return 'Seconds go from 0 to 59.';
  const ms = (mins * 60 + secs) * SEC;
  if (ms <= 0) return 'It has to last at least a second.';
  if (ms > 15 * MIN) return 'That is over 15 minutes. Check the duration.';
  return ms;
}
