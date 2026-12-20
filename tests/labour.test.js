import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, windowStats, annotate, active, clock, dur, csv, summary, MIN, SEC } from '../js/labour.js';
import { merge, clean, fixOverlaps } from '../js/store.js';

const T0 = Date.UTC(2026, 11, 20, 1, 0, 0);

// n contractions, `every` ms apart, each `len` ms long, starting at `from`.
function series(n, every, len, from = T0) {
  return Array.from({ length: n }, (_, i) => ({
    id: `c${from + i}`, start: from + i * every, end: from + i * every + len,
    intensity: 0, note: '', updated: 1, deleted: false,
  }));
}
const endOf = list => list[list.length - 1].end;

test('annotate measures interval start-to-start and rest end-to-start', () => {
  const a = annotate(series(3, 5 * MIN, 60 * SEC));
  assert.equal(a[0].interval, null);
  assert.equal(a[1].interval, 5 * MIN);
  assert.equal(a[1].duration, 60 * SEC);
  assert.equal(a[1].rest, 4 * MIN);
});

test('deleted contractions are ignored everywhere', () => {
  const l = series(3, 5 * MIN, 60 * SEC);
  l[1] = { ...l[1], deleted: true };
  const a = annotate(l);
  assert.equal(a.length, 2);
  assert.equal(a[1].interval, 10 * MIN);
});

test('window stats average the last hour only', () => {
  const old = series(5, 20 * MIN, 30 * SEC, T0 - 4 * 60 * MIN);
  const recent = series(7, 5 * MIN, 50 * SEC);
  const s = windowStats([...old, ...recent], endOf(recent));
  assert.equal(s.count, 7);
  assert.equal(s.avgDuration, 50 * SEC);
  assert.equal(s.avgInterval, 5 * MIN);
});

test('none with fewer than two contractions', () => {
  assert.equal(evaluate([], T0, '511').state, 'none');
  assert.equal(evaluate(series(1, 5 * MIN, 60 * SEC), T0 + MIN, '511').state, 'none');
});

test('5-1-1 met after an hour of 5-minute, 1-minute contractions', () => {
  const l = series(13, 5 * MIN, 62 * SEC); // spans 61 minutes
  const ev = evaluate(l, endOf(l) + 30 * SEC, '511');
  assert.equal(ev.state, 'met');
  assert.ok(ev.span >= 60 * MIN);
});

test('building when the pattern holds for less than an hour', () => {
  const l = series(6, 5 * MIN, 65 * SEC);
  const ev = evaluate(l, endOf(l) + 10 * SEC, '511');
  assert.equal(ev.state, 'building');
  assert.ok(ev.progress > 0.3 && ev.progress < 0.6);
});

test('not yet when too far apart, with the reason', () => {
  const l = series(10, 8 * MIN, 70 * SEC);
  const ev = evaluate(l, endOf(l) + 10 * SEC, '511');
  assert.equal(ev.state, 'not-yet');
  assert.equal(ev.tooFarApart, true);
  assert.equal(ev.tooShort, false);
});

test('not yet when too short', () => {
  const l = series(15, 4 * MIN, 35 * SEC);
  const ev = evaluate(l, endOf(l) + 10 * SEC, '511');
  assert.equal(ev.state, 'not-yet');
  assert.equal(ev.tooShort, true);
  assert.equal(ev.tooFarApart, false);
});

test('a few seconds of tapping slack still counts', () => {
  const l = series(13, 5 * MIN + 10 * SEC, 57 * SEC);
  assert.equal(evaluate(l, endOf(l) + 5 * SEC, '511').state, 'met');
});

test('4-1-1 is stricter than 5-1-1', () => {
  const l = series(14, 4 * MIN + 45 * SEC, 60 * SEC);
  const now = endOf(l) + 5 * SEC;
  assert.equal(evaluate(l, now, '511').state, 'met');
  assert.equal(evaluate(l, now, '411').state, 'not-yet');
});

test('the earlier sparse contractions do not delay a pattern that has since started', () => {
  const early = series(6, 15 * MIN, 40 * SEC, T0 - 3 * 60 * MIN);
  const l = [...early, ...series(13, 5 * MIN, 60 * SEC)];
  assert.equal(evaluate(l, endOf(l) + 5 * SEC, '511').state, 'met');
});

test('lapsed when contractions stop', () => {
  const l = series(13, 5 * MIN, 60 * SEC);
  assert.equal(evaluate(l, endOf(l) + 15 * MIN, '511').state, 'lapsed');
});

test('a running contraction is not counted until it ends', () => {
  const l = series(3, 5 * MIN, 60 * SEC);
  l.push({ id: 'run', start: endOf(l) + 4 * MIN, end: null, intensity: 0, note: '', updated: 1, deleted: false });
  assert.equal(active(l).id, 'run');
  assert.equal(windowStats(l, l[3].start + 10 * SEC).count, 3);
});

test('formatting', () => {
  assert.equal(clock(65 * SEC), '1:05');
  assert.equal(clock(3725 * SEC), '1:02:05');
  assert.equal(dur(42 * SEC), '42s');
  assert.equal(dur(65 * SEC), '1m 05s');
  assert.equal(dur(64 * MIN), '1h 04m');
  assert.equal(dur(null), '–');
});

test('csv and summary contain every contraction', () => {
  const l = series(3, 5 * MIN, 60 * SEC);
  l[2].note = 'waters "broke"';
  const out = csv(l).trim().split('\n');
  assert.equal(out.length, 4);
  assert.match(out[3], /,60,300,,"waters ""broke"""$/);
  assert.match(summary(l, endOf(l), '511'), /Last hour: 3 contractions/);
});

test('merge keeps the newest edit of each contraction', () => {
  const a = [{ id: 'x', start: 1, end: 2, intensity: 0, note: '', updated: 10, deleted: false }];
  const b = [{ id: 'x', start: 1, end: 3, intensity: 2, note: '', updated: 20, deleted: false },
    { id: 'y', start: 5, end: 6, updated: 5 }];
  const m = merge(a, b);
  assert.equal(m.changed, true);
  assert.equal(m.list.find(c => c.id === 'x').end, 3);
  assert.equal(m.list.length, 2);
  assert.equal(merge(m.list, a).changed, false, 'older edits never win');
});

test('merge carries deletions', () => {
  const a = [{ id: 'x', start: 1, end: 2, intensity: 0, note: '', updated: 10, deleted: false }];
  const m = merge(a, [{ ...a[0], deleted: true, updated: 11 }]);
  assert.equal(m.list[0].deleted, true);
});

test('clean rejects junk and repairs bad fields', () => {
  assert.equal(clean(null), null);
  assert.equal(clean({ id: 'a' }), null);
  assert.equal(clean({ id: '../x', start: 1 }), null);
  const c = clean({ id: 'a', start: 100, end: 50, intensity: 9, note: 3 });
  assert.equal(c.end, null);
  assert.equal(c.intensity, 0);
  assert.equal(c.note, '');
});

test('only one contraction can be running', () => {
  const l = [
    { id: 'a', start: 100, end: null, deleted: false, updated: 1 },
    { id: 'b', start: 200, end: null, deleted: false, updated: 1 },
  ];
  const f = fixOverlaps(l, 300);
  assert.equal(f.find(c => c.id === 'a').end, 200);
  assert.equal(f.find(c => c.id === 'b').end, null);
});

import { splitDuration, parseDuration } from '../js/labour.js';

test('duration fields round-trip in minutes and seconds', () => {
  assert.deepEqual(splitDuration(65 * SEC), { m: '1', s: '05' });
  assert.deepEqual(splitDuration(59.6 * SEC), { m: '1', s: '00' });
  assert.deepEqual(splitDuration(null), { m: '', s: '' });
  assert.equal(parseDuration('1', '5'), 65 * SEC);
  assert.equal(parseDuration('', '45'), 45 * SEC);
  assert.equal(parseDuration('2', ''), 2 * MIN);
  assert.equal(parseDuration(' ', ''), null);
});

test('duration fields reject nonsense', () => {
  assert.equal(typeof parseDuration('1', '75'), 'string');
  assert.equal(typeof parseDuration('0', '0'), 'string');
  assert.equal(typeof parseDuration('16', '0'), 'string');
  assert.equal(typeof parseDuration('1.5', ''), 'string');
  assert.equal(typeof parseDuration('-1', ''), 'string');
});
