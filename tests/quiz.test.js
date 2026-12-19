import test from 'node:test';
import assert from 'node:assert/strict';
import {
  levelDecision, levelStatus, readingQuestion, earQuestion, readingPool, earPool, recordAnswer, isSlow, reliable,
  keyName, progressNotes, balancedShare, INTERVALS, struggle, MAX_LEVEL, READ_LEVELS, EAR_LEVELS, READ_TIME_LIMIT,
} from '../js/quiz.js';

// Answers spread over a few question types, so the balanced score matches the raw share.
const log = (right, wrong) => {
  const out = [];
  for (let i = 0; i < right; i++) out.push({ k: `q${i % 4}`, s: 1 });
  for (let i = 0; i < wrong; i++) out.push({ k: `q${i % 4}`, s: 0 });
  // interleave so every type gets the same mix
  return out.map((x, i) => ({ ...x, k: `q${i % 4}` }));
};
const up = (lvl, l) => levelDecision('read', lvl, l) === 'up';

test('moving up: 90% after 20, 85% over 40, never before 20', () => {
  assert.equal(up(1, log(19, 0)), false);
  assert.equal(up(1, log(18, 2)), true);
  assert.equal(up(1, log(17, 3)), false);
  assert.equal(up(1, log(34, 6)), true);
  assert.equal(up(1, log(33, 7)), false);
  assert.equal(up(6, log(40, 0)), false);
  assert.equal(levelDecision('ear', 4, log(40, 0)), 'up');
  assert.equal(levelDecision('ear', 10, log(40, 0)), null);
});

test('moving back: the first 20 answers after a change are free', () => {
  assert.equal(levelDecision('read', 4, log(0, 20)), null);
  assert.equal(levelDecision('read', 4, log(5, 35), 40), 'offerDown');
});

test('moving back is automatic only when clearly lost, otherwise offered', () => {
  const lost = log(15, 45); // 25% over the last 40 judged, after a free 20
  assert.equal(levelDecision('read', 4, lost, 60), 'down');
  assert.equal(levelDecision('read', 4, [...log(10, 10), ...log(22, 18)], 60), 'offerDown'); // 55%
  assert.equal(levelDecision('read', 4, [...log(10, 10), ...log(26, 14)], 60), null); // 65%
  assert.equal(levelDecision('read', 1, lost, 60), null);
});

test('60% or more right is never moved back automatically, even if the balanced score is low', () => {
  // q0 asked 25 times, all right; 15 other types once each, all wrong: 62.5% right, but the
  // balanced score is at 50%
  const l = [...Array(25).fill({ k: 'q0', s: 1 }), ...Array.from({ length: 15 }, (_, i) => ({ k: `x${i}`, s: 0 }))];
  assert.ok(balancedShare(l) <= 0.5);
  const judged = [...Array(20).fill({ k: 'z', s: 1 }), ...l];
  assert.equal(levelDecision('read', 4, judged, 60), 'offerDown');
});

test('a declined offer stays quiet for 20 more answers', () => {
  const l = [...log(10, 10), ...log(22, 18)];
  assert.equal(levelDecision('read', 4, l, 60, 80), null);
  assert.equal(levelDecision('read', 4, l, 80, 80), 'offerDown');
});

test('a type seen only once does not swing the score', () => {
  // Your case: 70% right, where a few new types were each missed once.
  const l = [...Array(14).fill({ k: 'old', s: 1 }), ...Array(3).fill({ k: 'old', s: 0 }), { k: 'int:5', s: 0 }, { k: 'int:1', s: 0 }, { k: 'int:3', s: 1 }];
  assert.ok(balancedShare(l) > 0.6, String(balancedShare(l)));
  // Older answers without a type count towards the overall result, not as one type.
  const legacy = [...Array(14).fill(1), ...Array(6).fill(0)];
  assert.equal(balancedShare(legacy), 0.7);
});

test('smaller levels', () => {
  assert.equal(Object.keys(READ_LEVELS).length, MAX_LEVEL.read);
  assert.equal(Object.keys(EAR_LEVELS).length, MAX_LEVEL.ear);
  assert.ok(readingPool(2).every((q) => q.clef === 'treble'));
  assert.deepEqual(readingPool(3).map((q) => q.key), ['bass:F3', 'bass:G3', 'bass:A3', 'bass:B3', 'bass:C4'], 'half the bass clef first');
  assert.ok(readingPool(4).every((q) => q.clef === 'bass') && readingPool(4).length > 5);
  assert.ok(readingPool(5).some((q) => q.clef === 'bass') && readingPool(5).some((q) => q.clef === 'treble'));
  assert.equal(earPool(3).some((q) => q.type === 'chord'), false);
  assert.equal(earPool(4).some((q) => q.type === 'chord'), true);
});

test('questions you get wrong come up more often, but at most about half the round targets them', () => {
  let stats = {};
  for (let i = 0; i < 5; i++) stats = recordAnswer(stats, 'treble:F4', 0);
  const pool = readingPool(1);
  let f = 0;
  const N = 20000;
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < N; i++) if (readingQuestion(1, null, rnd, stats).key === 'treble:F4') f++;
  assert.ok(f / N > 1.5 / pool.length && f / N < 0.4, `share ${f / N}`);
});

test('a slow right answer counts as half a struggle', () => {
  assert.equal(isSlow(5000, [1000, 1100, 900, 1200, 1000]), true);
  assert.equal(isSlow(1500, [1000, 1100, 900, 1200, 1000]), false);
  assert.equal(isSlow(9000, [1000]), false);
  assert.equal(struggle([1, 0.5, 0]), 0.5);
});

test('history keeps the last ten answers per question; struggle looks at the last five', () => {
  let s = {};
  for (let i = 0; i < 14; i++) s = recordAnswer(s, 'int:7', i % 2);
  assert.equal(s['int:7'].length, 10);
  assert.equal(struggle([0, 0, 0, 0, 0, 1, 1, 1, 1, 1]), 0);
});

test('questions you reliably get right come up about half as often, never less', () => {
  assert.equal(reliable([1, 1, 1, 1, 1, 1, 1, 1, 1]), false); // needs ten answers
  assert.equal(reliable([1, 1, 1, 1, 0, 1, 1, 1, 1, 1]), true);
  assert.equal(reliable([1, 1, 1, 0.5, 0, 1, 1, 1, 1, 1]), false); // a slow answer is not reliable
  const pool = earPool(4);
  const N = 30000;
  const share = (stats) => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const n = {};
    let last = null;
    for (let i = 0; i < N; i++) { last = earQuestion(4, rnd, stats, last); n[last.key] = (n[last.key] || 0) + 1; }
    return (k) => (n[k] || 0) / N;
  };
  const before = share({});
  const stats = { 'int:12': Array(10).fill(1), 'int:5': [1, 1, 1, 1, 1, 1, 0, 0, 0, 1] };
  const after = share(stats);
  assert.ok(Math.abs(before('int:12') - 1 / pool.length) < 0.02);
  assert.ok(after('int:12') > 0.35 * before('int:12') && after('int:12') < 0.7 * before('int:12'), `octave ${after('int:12')}`);
  assert.ok(after('int:5') > 1.5 * after('int:12') * 2, `fourth ${after('int:5')}`);
});

test('readable names and progress notes', () => {
  assert.equal(keyName('treble:F5'), 'F, treble clef, top line');
  assert.equal(keyName('treble:C4'), 'C, treble clef, below the staff');
  assert.equal(keyName('bass:F3'), 'F, bass clef, 4th line');
  assert.equal(keyName('int:7'), 'Fifth');
  const stats = { 'treble:F4': [0, 0, 1, 1], 'treble:B4': [0, 1, 0], 'treble:C4': [1, 1] };
  assert.deepEqual(progressNotes(stats, ['treble:F4', 'treble:B4', 'treble:C4']), { stronger: ['treble:F4'], tricky: ['treble:B4'] });
});

test('every level has questions with their answer among the choices', () => {
  for (let level = 1; level <= MAX_LEVEL.read; level++) for (let i = 0; i < 100; i++) {
    const r = readingQuestion(level);
    assert.ok(r.choices.includes(r.answer));
  }
  for (let level = 1; level <= MAX_LEVEL.ear; level++) for (let i = 0; i < 100; i++) {
    const e = earQuestion(level);
    assert.ok(e.choices.includes(e.answer));
  }
});

test('level status', () => {
  assert.equal(levelStatus(log(30, 10)).right, 30);
});

const steps = (n) => 'CDEFGAB'.indexOf(n[0]) + 7 * Number(n.slice(-1));

test('consecutive notes are at least a third apart, and every note still comes up', () => {
  for (let level = 1; level <= MAX_LEVEL.read; level++) {
    let last = null;
    const seen = new Set();
    for (let i = 0; i < 3000; i++) {
      const q = readingQuestion(level, last);
      if (last && q.clef === last.clef) assert.ok(Math.abs(steps(q.note) - steps(last.note)) >= 2, `${last.note} then ${q.note}`);
      seen.add(q.key);
      last = q;
    }
    assert.equal(seen.size, readingPool(level).length, `level ${level}`);
  }
});

test('slow right answers count half towards the level', () => {
  const quick = Array.from({ length: 20 }, (_, i) => ({ k: `n${i % 5}`, s: 1 }));
  const slow = Array.from({ length: 20 }, (_, i) => ({ k: `n${i % 5}`, s: 0.5 }));
  assert.equal(balancedShare(quick), 1);
  assert.equal(balancedShare(slow), 0.5);
  assert.equal(levelStatus(slow).slow, 20);
  assert.ok(READ_TIME_LIMIT[1] > READ_TIME_LIMIT[5]);
});

test('ear questions start over a wide range and never on a note just heard', () => {
  let last = null;
  const starts = new Set();
  for (let i = 0; i < 3000; i++) {
    const q = earQuestion(3, Math.random, null, last);
    const first = q.notes[0][0];
    if (last) assert.ok(!last.notes.flat().includes(first));
    starts.add(first);
    last = q;
  }
  assert.ok(Math.min(...starts) <= 49 && Math.max(...starts) >= 71);
});

test('two notes never take turns, even when both are weak spots', () => {
  let stats = {};
  for (let i = 0; i < 5; i++) { stats = recordAnswer(stats, 'treble:F4', 0); stats = recordAnswer(stats, 'treble:D4', 0); }
  let a = null;
  let b = null;
  for (let i = 0; i < 2000; i++) {
    const q = readingQuestion(1, b, Math.random, stats);
    if (a) assert.ok(q.key !== a.key || i < 2, `${a.key} ${b.key} ${q.key}`);
    a = b;
    b = q;
  }
});

test('ear questions carry every answer from the same first note, for comparing after a miss', () => {
  for (const level of [2, 3, 4]) for (let i = 0; i < 200; i++) {
    const q = earQuestion(level);
    assert.deepEqual(Object.keys(q.alt).sort(), [...q.choices].sort());
    assert.deepEqual(q.alt[q.answer], q.notes);
    for (const c of q.choices) assert.equal(q.alt[c][0][0], q.notes[0][0]);
  }
});

test('ear levels 5-10 add sixths, then the rest of the intervals, chords, and other ways to play intervals', () => {
  const keys = (l) => earPool(l).map((q) => q.key);
  assert.ok(keys(5).includes('int:8') && keys(5).includes('int:9') && !keys(5).includes('int:6'));
  assert.equal(earPool(6).filter((q) => q.type === 'int').length, 12);
  assert.deepEqual(earPool(7).filter((q) => q.type === 'chord').map((q) => q.chord), ['major', 'minor', 'dim', 'aug']);
  assert.equal(earPool(8).filter((q) => q.type === 'chord').length, 7);
  const ways = (l) => new Set(Array.from({ length: 400 }, () => earQuestion(l)).filter((q) => q.way).map((q) => q.way));
  assert.deepEqual([...ways(8)], ['up']);
  assert.deepEqual([...ways(9)].sort(), ['down', 'up']);
  assert.deepEqual([...ways(10)].sort(), ['down', 'together', 'up']);
  for (let i = 0; i < 400; i++) {
    const q = earQuestion(10);
    if (!q.way) continue; // a chord
    const all = q.notes.flat();
    assert.ok(Math.min(...all) >= 48 && Math.max(...all) <= 84);
    assert.ok(q.choices.includes(q.answer));
    if (q.way === 'down') assert.ok(q.notes[0][0] > q.notes[1][0]);
    if (q.way === 'together') assert.equal(q.notes.length, 1);
    const span = q.way === 'together' ? q.notes[0][1] - q.notes[0][0] : Math.abs(q.notes[1][0] - q.notes[0][0]);
    assert.equal(q.answer, INTERVALS[span]);
  }
  for (let i = 0; i < 200; i++) {
    const q = earQuestion(8);
    if (!q.key.startsWith('chord:')) continue;
    assert.equal(q.choices.length, 7);
    assert.deepEqual(q.alt[q.answer], q.notes);
  }
  assert.equal(keyName('chord:dom7'), 'Dominant 7th chords');
});

test('ear log records what was picked, the lowest note, the way and the question before', async () => {
  const { earQuestion: eq, earLogEntry } = await import('../js/quiz.js');
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let sawWrong = false;
  for (let i = 0; i < 200; i++) {
    const q = eq(10, rnd);
    if (!q.keys) continue;
    const wrong = q.choices.find((c) => c !== q.answer);
    const e = earLogEntry(q, wrong, { level: 10, ms: 2345, prev: 'int:5', prevRight: false, now: 1e12 });
    assert.equal(e.k, q.key);
    assert.equal(e.c, q.keys[wrong]);
    assert.notEqual(e.c, e.k);
    assert.equal(e.lo, Math.min(...q.notes.flat()));
    assert.equal(e.ms, 2300);
    assert.equal(e.p, 'int:5');
    assert.equal(e.pr, 0);
    assert.equal(e.l, 10);
    if (q.key.startsWith('int:')) assert.ok(['up', 'down', 'together'].includes(e.w));
    const ok = earLogEntry(q, q.answer, { level: 10, ms: 900 });
    assert.ok(!('c' in ok) && !('p' in ok), 'a right answer with no question before stores neither');
    sawWrong = true;
  }
  assert.ok(sawWrong);
});

test('bass clef: no step back to the treble clef, and none for accurate but slow answers', async () => {
  const { READ_LEVELS_V3, landmarkHint, READ_TIME_LIMIT: limit } = await import('../js/quiz.js');
  const lost = log(15, 45);
  assert.equal(levelDecision('read', 3, lost, 60), null, 'level 3 is the first bass level');
  assert.equal(levelDecision('read', 4, lost, 60), 'down', 'the whole staff steps back to the half');
  // Your round: 32 of 40 right, 30 of them slow.
  const slow = [...Array(20).fill({ k: 'z', s: 1 }), ...Array.from({ length: 40 }, (_, i) => ({ k: `bass:${i % 8}`, s: i < 30 ? 0.5 : i < 32 ? 1 : 0 }))];
  assert.equal(levelDecision('read', 4, slow, 60), null);
  assert.ok(limit[3] > limit[2] && limit[4] >= limit[2], 'a new clef gets more time again');
  assert.deepEqual([1, 2, 3, 4, 5].map((l) => READ_LEVELS_V3[l]), [1, 2, 3, 5, 6]);
  assert.equal(landmarkHint('bass', 'A2'), 'A: one step above G, the bottom line.');
  assert.equal(landmarkHint('bass', 'F3'), "F is a landmark: F, the line between the clef's two dots.");
  assert.equal(landmarkHint('bass', 'B3'), 'B: one step below middle C, the first ledger line above.');
  assert.equal(landmarkHint('treble', 'E4'), null);
});
