// Question generators for note reading and ear training.

import { noteToMidi } from './music.js';

const pick = (list, rnd = Math.random) => list[Math.floor(rnd() * list.length)];
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

function naturals(from, to) {
  const out = [];
  for (let o = 1; o <= 6; o++) for (const l of LETTERS) {
    const n = l + o;
    const m = noteToMidi(n);
    if (m >= noteToMidi(from) && m <= noteToMidi(to)) out.push(n);
  }
  return out;
}

// Small steps, so moving a level in either direction is never a big jump.
const READ_POOLS = {
  1: [['treble', naturals('C4', 'G4')]],
  2: [['treble', naturals('C4', 'G5')]],
  3: [['bass', naturals('F3', 'C4')]],
  4: [['bass', naturals('F2', 'C4')]],
  5: [['treble', naturals('C4', 'G5')], ['bass', naturals('F2', 'C4')]],
  6: [['treble', naturals('A3', 'C6')], ['bass', naturals('C2', 'E4')]],
};

export const READ_LEVELS = {
  1: 'Treble clef, middle C to G',
  2: 'The whole treble staff',
  3: 'Bass clef, F to middle C',
  4: 'The whole bass staff',
  5: 'Both clefs mixed',
  6: 'Both clefs with ledger lines',
};

export const MAX_LEVEL = { read: 6, ear: 10 };
// Levels that bring in something the level below does not train (the bass clef), so a step back
// from them would not help: none is offered, and none happens by itself.
const NO_STEP_BACK = { read: [3], ear: [] };
// Reading levels after the bass clef was split in two (half, then the whole staff), by old level.
export const READ_LEVELS_V3 = { 1: 1, 2: 2, 3: 3, 4: 5, 5: 6 };
// Levels before they were split into smaller steps, mapped to the matching new level.
export const OLD_LEVELS = { read: { 1: 1, 2: 4, 3: 5 }, ear: { 1: 1, 2: 2, 3: 4 } };

// ---- what you find hard
//
// Every question has a key: a note in a clef ("treble:E4") or an interval or chord type
// ("int:7"). For each key the app keeps your last five scores: 1 right, 0 wrong, and 0.5 for a
// right answer that took much longer than usual (note reading only). Keys you struggle with come
// up more often, up to four times as often; about half of each round is still picked evenly, so
// a round never turns into only your hardest questions. Keys you get right reliably (9 of your
// last 10, quickly) come up about half as often as the rest, never less, so they stay fresh.
export const HISTORY = 10;
const STRUGGLE_WINDOW = 5;
const TARGETED_SHARE = 0.5;
const RELIABLE_WEIGHT = 0.5;

export function struggle(scores) {
  if (!scores || !scores.length) return 0;
  const last = scores.slice(-STRUGGLE_WINDOW);
  return last.reduce((a, x) => a + (1 - x), 0) / last.length;
}
export function reliable(scores) {
  return !!scores && scores.length >= 10 && scores.slice(-10).filter((x) => x === 1).length >= 9;
}
const evenWeight = (stats, key) => (reliable(stats && stats[key]) ? RELIABLE_WEIGHT : 1);
const weight = (stats, key) => (reliable(stats && stats[key]) ? RELIABLE_WEIGHT : 1 + 3 * struggle(stats && stats[key]));
const pickWeighted = (options, w, rnd) => {
  const total = options.reduce((a, q) => a + w(q), 0);
  let r = rnd() * total;
  for (const q of options) {
    r -= w(q);
    if (r <= 0) return q;
  }
  return options[options.length - 1];
};

// allowed(q): an extra rule for which questions may follow the last one. If none qualify, the ones
// furthest from it (by distance(q)) are used, so no question is ever left out for long.
function choose(pool, stats, last, rnd, allowed = null, distance = null) {
  let options = pool.length > 1 && last ? pool.filter((q) => q.key !== last.key) : pool;
  // Not the question from two back either, so two questions never take turns (A, B, A, B).
  if (last && last.prevKey) {
    const fresh = options.filter((q) => q.key !== last.prevKey && (!allowed || allowed(q)));
    if (fresh.length) options = options.filter((q) => q.key !== last.prevKey);
  }
  if (last && allowed) {
    const ok = options.filter(allowed);
    if (ok.length) options = ok;
    else if (distance) {
      const far = Math.max(...options.map(distance));
      options = options.filter((q) => distance(q) === far);
    }
  }
  if (!stats) return pick(options, rnd);
  if (rnd() < TARGETED_SHARE) return pickWeighted(options, (q) => evenWeight(stats, q.key), rnd);
  return pickWeighted(options, (q) => weight(stats, q.key), rnd);
}

export function readingPool(level) {
  return READ_POOLS[level].flatMap(([clef, notes]) => notes.map((note) => ({ key: `${clef}:${note}`, clef, note })));
}

// Consecutive notes are at least a third apart on the staff (not on the neighbouring line or
// space), so a note cannot be found by counting one step from the answer just shown. A note in the
// other clef always counts as far apart.
export const MIN_STAFF_STEPS = 2;
const staffSteps = (note) => 'CDEFGAB'.indexOf(note[0]) + 7 * Number(note.slice(-1));
const staffDistance = (a, b) => (a.clef !== b.clef ? 99 : Math.abs(staffSteps(a.note) - staffSteps(b.note)));

// A right answer slower than this counts as half right towards your level: fluent reading means
// recognising a note, not working it out. The limit tightens as you move up.
// A new clef starts with more time again.
export const READ_TIME_LIMIT = { 1: 3000, 2: 2500, 3: 3000, 4: 2500, 5: 1750, 6: 1500 };

export function readingQuestion(level, last, rnd = Math.random, stats = null) {
  const q = choose(readingPool(level), stats, last, rnd,
    (c) => staffDistance(c, last) >= MIN_STAFF_STEPS, (c) => staffDistance(c, last));
  return { ...q, answer: q.note[0], choices: LETTERS, prevKey: last ? last.key : null };
}

export const INTERVALS = {
  1: 'Half step', 2: 'Whole step', 3: 'Minor third', 4: 'Major third', 5: 'Fourth', 6: 'Tritone', 7: 'Fifth',
  8: 'Minor sixth', 9: 'Major sixth', 10: 'Minor seventh', 11: 'Major seventh', 12: 'Octave',
};

// Chord types, as half steps above the lowest note. The labels are the answer buttons.
export const CHORDS = {
  major: { label: 'Major', notes: [0, 4, 7] },
  minor: { label: 'Minor', notes: [0, 3, 7] },
  dim: { label: 'Diminished', notes: [0, 3, 6] },
  aug: { label: 'Augmented', notes: [0, 4, 8] },
  dom7: { label: 'Dominant 7th', notes: [0, 4, 7, 10] },
  maj7: { label: 'Major 7th', notes: [0, 4, 7, 11] },
  min7: { label: 'Minor 7th', notes: [0, 3, 7, 10] },
};

export const EAR_LEVELS = {
  1: 'Higher or lower',
  2: 'Step, third, fifth or octave',
  3: 'Adds half step, fourth and minor third',
  4: 'Adds major and minor chords',
  5: 'Adds sixths',
  6: 'Adds the tritone and sevenths',
  7: 'Adds diminished and augmented chords',
  8: 'Adds seventh chords',
  9: 'Intervals going down as well',
  10: 'Intervals with both notes at once as well',
};

const intervalSet = (level) => (level === 2 ? [2, 4, 7, 12]
  : level <= 4 ? [1, 2, 3, 4, 5, 7, 12]
    : level === 5 ? [1, 2, 3, 4, 5, 7, 8, 9, 12]
      : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
const chordSet = (level) => (level < 4 ? []
  : level < 7 ? ['major', 'minor']
    : level < 8 ? ['major', 'minor', 'dim', 'aug']
      : Object.keys(CHORDS));

export function earPool(level) {
  if (level === 1) return [2, 3, 4, 5, 7].map((gap) => ({ key: `hl:${gap}`, type: 'hl', gap }));
  const set = intervalSet(level);
  const chords = chordSet(level);
  return [
    ...set.map((semis) => ({ key: `int:${semis}`, type: 'int', semis, set })),
    ...chords.map((c) => ({ key: `chord:${c}`, type: 'chord', chord: c, set: chords })),
  ];
}

// How an interval is played: up (one note, then a higher one), down, or both notes together.
function intervalWay(level, rnd) {
  if (level < 9) return 'up';
  const r = rnd();
  if (level === 9) return r < 0.5 ? 'up' : 'down';
  return r < 0.4 ? 'up' : r < 0.7 ? 'down' : 'together';
}
const WAY_PROMPT = {
  up: 'Which interval do you hear?',
  down: 'Which interval do you hear? (going down)',
  together: 'Which interval do you hear? (both notes at once)',
};

// Ear questions start anywhere from C3 to C5, and never on a note of the previous question, so
// you cannot simply compare with what you just heard.
export function earQuestion(level, rnd = Math.random, stats = null, last = null) {
  const heard = new Set(last && last.notes ? last.notes.flat() : []);
  let base = 48 + Math.floor(rnd() * 25);
  for (let i = 0; i < 20 && heard.has(base); i++) base = 48 + Math.floor(rnd() * 25);
  const q = choose(earPool(level), stats, last, rnd);
  if (q.type === 'hl') {
    const gap = q.gap * (rnd() < 0.5 ? 1 : -1);
    return {
      key: q.key,
      prompt: 'Is the second note higher or lower?',
      notes: [[base], [base + gap]],
      choices: ['Lower', 'Higher'],
      answer: gap > 0 ? 'Higher' : 'Lower',
    };
  }
  if (q.type === 'chord') {
    const chordNotes = (c) => [CHORDS[c].notes.map((x) => base + x)];
    return {
      key: q.key,
      prompt: q.set.length === 2 ? 'Major or minor chord?' : 'Which chord do you hear?',
      notes: chordNotes(q.chord),
      choices: q.set.length === 2 ? ['Minor', 'Major'] : q.set.map((c) => CHORDS[c].label),
      answer: CHORDS[q.chord].label,
      // What each answer would have sounded like, on the same lowest note, for comparing after a miss.
      alt: Object.fromEntries(q.set.map((c) => [CHORDS[c].label, chordNotes(c)])),
      keys: Object.fromEntries(q.set.map((c) => [CHORDS[c].label, `chord:${c}`])),
    };
  }
  const way = intervalWay(level, rnd);
  // Down starts on the upper note; all ways stay within the same range.
  const shape = (x) => (way === 'up' ? [[base], [base + x]] : way === 'down' ? [[base + q.semis], [base + q.semis - x]] : [[base, base + x]]);
  return {
    key: q.key,
    way,
    prompt: WAY_PROMPT[way],
    notes: shape(q.semis),
    choices: q.set.map((x) => INTERVALS[x]),
    answer: INTERVALS[q.semis],
    // Each answer from the same first note, played the same way, for comparing after a wrong answer.
    alt: Object.fromEntries(q.set.map((x) => [INTERVALS[x], shape(x)])),
    keys: Object.fromEntries(q.set.map((x) => [INTERVALS[x], `int:${x}`])),
  };
}

// A detailed record of one ear answer, kept only for looking at later (it does not change which
// questions you get): what was played, what you picked, the lowest note, how the interval was
// played, the question before it and whether that one was right, and how long you took.
export const EAR_LOG_MAX = 3000;
export function earLogEntry(q, chosen, { level, ms, prev = null, prevRight = null, now = Date.now() }) {
  const e = { t: Math.round(now / 1000), l: level, k: q.key, lo: Math.min(...q.notes.flat()), ms: Math.round(ms / 100) * 100 };
  const picked = (q.keys && q.keys[chosen]) || chosen;
  if (picked !== q.key) e.c = picked;
  if (q.way) e.w = q.way;
  if (prev) { e.p = prev; e.pr = prevRight ? 1 : 0; }
  return e;
}

// Record one answer for a key. Returns the updated stats object.
export function recordAnswer(stats, key, score) {
  const list = [...((stats && stats[key]) || []), score].slice(-HISTORY);
  return { ...(stats || {}), [key]: list };
}

// Slow means much longer than your usual time for a right answer: over 1.8 times your median, and
// at least 2.5 seconds. Needs a few answers first to know what "usual" is.
export function isSlow(ms, recentTimes) {
  if (!recentTimes || recentTimes.length < 5) return false;
  const sorted = [...recentTimes].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return ms > Math.max(2500, median * 1.8);
}

// A readable name for a key, e.g. "F, treble clef, top line" or "Fifth".
const LINE_NAMES = ['bottom line', '2nd line', 'middle line', '4th line', 'top line'];
const SPACE_NAMES = ['1st space', '2nd space', '3rd space', '4th space'];
const steps = (note) => 'CDEFGAB'.indexOf(note[0]) + 7 * Number(note.slice(-1));
export function keyName(key) {
  const [kind, v] = key.split(':');
  if (kind === 'treble' || kind === 'bass') {
    const d = steps(v) - steps(kind === 'treble' ? 'E4' : 'G2');
    const where = d < 0 ? 'below the staff' : d > 8 ? 'above the staff' : d % 2 === 0 ? LINE_NAMES[d / 2] : SPACE_NAMES[(d - 1) / 2];
    return `${v[0]}, ${kind} clef, ${where}`;
  }
  if (kind === 'hl') return { 2: 'Higher or lower by a step', 3: 'Higher or lower by a third', 4: 'Higher or lower by a third', 5: 'Higher or lower by a fourth', 7: 'Higher or lower by a fifth' }[v];
  if (kind === 'int') return INTERVALS[v];
  if (kind === 'chord') return CHORDS[v] ? `${CHORDS[v].label} chords` : key;
  return key;
}

// For the results screen: keys you are getting better at, and keys that are still tricky.
export function progressNotes(stats, keysThisRound) {
  const stronger = [];
  const tricky = [];
  for (const key of new Set(keysThisRound)) {
    const h = ((stats && stats[key]) || []).slice(-STRUGGLE_WINDOW);
    if (h.length < 2) continue;
    const lastTwo = h.slice(-2);
    if (lastTwo.every((x) => x === 1) && h.slice(0, -2).some((x) => x < 1)) stronger.push(key);
    else if (struggle(h) >= 0.4) tricky.push(key);
  }
  tricky.sort((a, b) => struggle(stats[b]) - struggle(stats[a]));
  return { stronger: stronger.slice(0, 3), tricky: tricky.slice(0, 3) };
}

// ---- level decisions
//
// Moving up looks at your last 40 answers at this level: 85% or more is ready, or 90% or more
// once you have 20. It is offered, and you can decline.
//
// Moving back: your first 20 answers after a level change never count against you. After that,
// a step back is offered at the end of a round when you are under 60%. It only happens
// automatically when you are clearly lost: 50% or less over 40 answers, and under 60% of answers
// right. Declining an offer keeps it quiet for 20 more answers.
//
// The score gives every question type the same weight, so seeing your weak spots more often does
// not drag it down. A type you have seen only a few times counts close to your overall result
// until it has a few answers of its own.
export const LEVEL_WINDOW = 40;
export const EARLY_AFTER = 20;
export const GRACE = 20;
// Three in four right (slow ones included) counts as accurate.
export const ACCURATE = 0.75;
const PRIOR = 3;

// Log entries are { k: key, s: 1 or 0 }. Older saved logs hold plain 1 and 0: those count towards
// your overall result but not as a question type of their own.
const entry = (x) => (typeof x === 'number' ? { k: null, s: x } : x);
// Share of answers right at all (slow ones included), used as the guard against moving back.
export const rawShare = (log) => (log.length ? log.map(entry).filter((x) => x.s > 0).length / log.length : 0);
// Points: 1 for right, 0.5 for right but slow, 0 for wrong.
const points = (log) => (log.length ? log.map(entry).reduce((a, x) => a + x.s, 0) / log.length : 0);

export function balancedShare(log) {
  const list = log.map(entry);
  if (!list.length) return 0;
  const overall = points(list);
  const byKey = new Map();
  for (const x of list) {
    if (x.k === null) continue;
    const v = byKey.get(x.k) || [0, 0];
    byKey.set(x.k, [v[0] + x.s, v[1] + 1]);
  }
  if (!byKey.size) return overall;
  let sum = 0;
  for (const [r, n] of byKey.values()) sum += (r + PRIOR * overall) / (n + PRIOR);
  return sum / byKey.size;
}

// count: answers at this level since the last level change (the log only keeps the recent ones).
// quietUntil: after a declined step-back offer, no new offer before this count.
export function levelDecision(kind, level, log, count = log.length, quietUntil = 0) {
  const recent = log.slice(-LEVEL_WINDOW);
  const n = recent.length;
  if (level < MAX_LEVEL[kind] && n >= EARLY_AFTER && balancedShare(recent) >= (n >= LEVEL_WINDOW ? 0.85 : 0.9)) return 'up';
  if (level > 1 && count > GRACE && !NO_STEP_BACK[kind].includes(level)) {
    const judged = log.slice(-Math.min(LEVEL_WINDOW, count - GRACE));
    if (judged.length >= EARLY_AFTER) {
      const share = balancedShare(judged);
      if (judged.length >= LEVEL_WINDOW && share <= 0.5 && rawShare(judged) < 0.6) return 'down';
      // Mostly right but slow is not a reason to step back: speed comes with repetition.
      if (share < 0.6 && rawShare(judged) < ACCURATE && count >= quietUntil) return 'offerDown';
    }
  }
  return null;
}

// Where you stand, for the results screen.
export function levelStatus(log) {
  const recent = log.slice(-LEVEL_WINDOW);
  const list = recent.map(entry);
  const right = list.filter((x) => x.s > 0).length;
  const slow = list.filter((x) => x.s > 0 && x.s < 1).length;
  return { answers: recent.length, right, slow, share: balancedShare(recent), window: LEVEL_WINDOW };
}

// ---- landmarks for the bass clef
//
// Three notes to know on sight: low G (bottom line), F (the line between the clef's two dots, which
// is why it is called the F clef) and middle C (the first ledger line above). Every other note is
// read as a few steps from the nearest one, instead of being worked out from the treble clef.
const BASS_LANDMARKS = [
  { note: 'G2', is: 'G, the bottom line', label: 'Low G', how: 'The bottom line of the staff.' },
  { note: 'F3', is: "F, the line between the clef's two dots", label: 'F', how: "The line between the clef's two dots, which is why it is called the F clef. Just below middle C." },
  { note: 'C4', is: 'middle C, the first ledger line above', label: 'Middle C', how: 'The first ledger line above the staff, the same middle C as below the treble staff.' },
];

// The landmarks for a reading level: those within the range of its bass-clef notes (none for the
// treble-only levels).
export function landmarksFor(level) {
  const bass = readingPool(level).filter((q) => q.clef === 'bass').map((q) => staffSteps(q.note));
  if (!bass.length) return [];
  const lo = Math.min(...bass);
  const hi = Math.max(...bass);
  return BASS_LANDMARKS.filter((m) => staffSteps(m.note) >= lo && staffSteps(m.note) <= hi);
}
const STEP_WORDS = ['', 'one step', 'two steps', 'three steps', 'four steps', 'five steps'];
export function landmarkHint(clef, note) {
  if (clef !== 'bass') return null;
  const at = staffSteps(note);
  // Nearest landmark; on a tie, the higher one (F rather than the bottom line, middle C rather than F).
  const mark = [...BASS_LANDMARKS].sort((a, b) => Math.abs(staffSteps(a.note) - at) - Math.abs(staffSteps(b.note) - at) || staffSteps(b.note) - staffSteps(a.note))[0];
  const d = at - staffSteps(mark.note);
  const name = note[0];
  if (!d) return `${name} is a landmark: ${mark.is}.`;
  return `${name}: ${STEP_WORDS[Math.abs(d)]} ${d > 0 ? 'above' : 'below'} ${mark.is}.`;
}
