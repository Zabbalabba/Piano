// Works out which finger plays each note (1 = thumb .. 5 = little finger).
//
// Block chords get the standard fingering for their shape. Single-note lines are fingered with a
// shortest-path search over all finger choices, where each move between two notes has a cost:
// natural moves within a relaxed hand are cheap, stretches cost more, the thumb may pass under
// (or a finger cross over the thumb) for a step or two, and anything else is a change of hand
// position. Fingers written in the music (C4@1) are always kept. The left hand is handled as a
// mirror image of the right.

import { noteToMidi } from './music.js';

const WHITE = [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6];
const pos = (midi) => Math.floor(midi / 12) * 7 + WHITE[((midi % 12) + 12) % 12];
const isBlack = (midi) => [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);

// Widest comfortable distance between two fingers, in white keys (a fifth is 4, an octave 7).
const MAX_SPAN = { 12: 3.5, 13: 4.5, 14: 5.5, 15: 7.5, 23: 2.5, 24: 3.5, 25: 7, 34: 2, 35: 3.5, 45: 2.5 };

// Fingers for a block chord, thumb side first.
function chordShape(semis, hand = 'R') {
  const k = semis.length;
  const gaps = semis.slice(1).map((s, i) => Math.abs(s - semis[i]));
  const span = gaps.reduce((a, b) => a + b, 0);
  if (k === 2) return [1, span >= 7 ? 5 : span >= 5 ? 4 : span >= 3 ? 3 : 2];
  if (k === 3) {
    const pinky = span >= 6 ? 5 : 4;
    let mid = 3;
    // Left hand: a fourth or more between the thumb and the middle note takes 2 (e.g. F#-A-D as
    // 5-2-1, one of the two fingerings taught for this shape, and the more comfortable one).
    if (gaps[0] <= 2 || gaps[1] >= 5 || (hand === 'L' && gaps[0] >= 5)) mid = 2;
    else if (gaps[1] <= 2) mid = pinky === 5 ? 4 : 3;
    return [1, mid, pinky];
  }
  if (k === 4) return span >= 9 ? [1, 2, 3, 5] : [1, 2, 3, 4];
  return [1, 2, 3, 4, 5].slice(0, k);
}

function chordFingers(midis, hand) {
  // Order from the thumb side: lowest note first in the right hand, highest first in the left.
  const order = midis.map((m, i) => ({ m, i })).sort((a, b) => (hand === 'R' ? a.m - b.m : b.m - a.m));
  const shape = chordShape(order.map((o) => o.m), hand);
  const out = [];
  order.forEach((o, k) => { out[o.i] = shape[k]; });
  return out;
}

// Ways to finger a chord. The standard shape for its intervals comes first and costs nothing
// extra. The one alternative is 4 instead of the little finger on the outer note, at a small cost,
// so the search can pick it when the chords around it make that more natural (the hand stays in
// place, or the little finger stays off a black key; e.g. F#-A-D between two G chords as 4-3-1).
const NON_STANDARD = 0.5;
function chordOptions(midis, xs, hand) {
  const standard = chordFingers(midis, hand);
  const out = [{ xs, fs: standard, own: chordCost(midis, standard) }];
  if (midis.length !== 3 || hand !== 'L') return out;
  const order = xs.map((x, i) => ({ x, i })).sort((a, b) => a.x - b.x); // thumb side first
  const [t, m, p] = order;
  if (standard[p.i] !== 5 || standard[t.i] !== 1) return out;
  // Only when the little finger would have to stretch a sixth or more onto a black key.
  const span = Math.max(...midis) - Math.min(...midis);
  if (!(isBlack(midis[p.i]) && span >= 8)) return out;
  out[0].own += 0.6;
  for (const mid of [2, 3]) {
    if (m.x - t.x > MAX_SPAN[10 + mid] || p.x - m.x > MAX_SPAN[mid * 10 + 4]) continue;
    const fs = [];
    fs[t.i] = 1; fs[m.i] = mid; fs[p.i] = 4;
    const shape = Math.abs(m.x - t.x - (mid - 1)) * 0.35 + Math.abs(p.x - m.x - (4 - mid)) * 0.35;
    out.push({ xs, fs, own: chordCost(midis, fs) + shape + NON_STANDARD });
  }
  return out;
}
const chordCost = (midis, fs) => midis.reduce((a, m, i) => a + noteCost(m, fs[i], false, true), 0);

function stepCost(xa, fa, xb, fb) {
  const d = xb - xa;
  if (d === 0) return fa === fb ? 0 : 1;
  const ad = Math.abs(d);
  const lo = Math.min(fa, fb);
  const hi = Math.max(fa, fb);
  // The same finger on a new note: fine for a leap (the hand moves), clumsy for a step.
  if (fa === fb) return 6 + 0.15 * ad;
  if ((fb > fa) === (d > 0)) {
    // Natural direction: higher finger, higher note. Beyond the stretch, the hand moves.
    if (ad <= MAX_SPAN[lo * 10 + hi]) return Math.abs(ad - (hi - lo)) * 0.6;
    return 3 + 0.15 * ad;
  }
  // Thumb under, or a finger crossing over the thumb, by a step or two.
  if (lo === 1 && hi <= 4 && ad <= (hi === 2 ? 1 : 2)) return { 2: 2.6, 3: 2, 4: 2.4 }[hi] + ad * 0.2;
  // In arpeggios the thumb passes a fourth.
  if (lo === 1 && hi <= 3 && ad <= 3) return 3.2 + ad * 0.2;
  // Any other crossing is only reasonable when the hand leaps more than an octave anyway.
  if (ad >= 8) return 4 + 0.15 * ad;
  return 12 + 0.15 * ad;
}

// In a line of single notes the thumb (and, less so, the little finger) stays off black keys: that
// is the rule behind every standard scale fingering. In chords it matters less.
function noteCost(midi, f, short, inChord = false) {
  let c = f === 4 ? 0.1 : 0;
  if (isBlack(midi) && f === 1) c += inChord ? 0.8 : short ? 3.5 : 3;
  if (isBlack(midi) && f === 5) c += inChord ? 0.8 : 1;
  return c;
}

// Hand position for a token: where the thumb would be.
const frame = (xs, fs) => xs.reduce((a, x, i) => a + x - (fs[i] - 1), 0) / xs.length;

function moveCost(a, b) {
  if (a.xs.length === 1 && b.xs.length === 1) return stepCost(a.xs[0], a.fs[0], b.xs[0], b.fs[0]);
  const shift = Math.abs(frame(b.xs, b.fs) - frame(a.xs, a.fs));
  let c = shift <= 1 ? shift * 0.5 : shift <= 3 ? 0.5 + (shift - 1) * 1.2 : 3 + 0.15 * shift;
  // Keeping a shared note on the same finger is good; switching fingers on it is not.
  a.xs.forEach((x, i) => {
    const j = b.xs.indexOf(x);
    if (j >= 0) c += a.fs[i] === b.fs[j] ? -0.3 : 0.5;
  });
  return Math.max(0, c);
}

// Fill tok.fingers for every token of one hand (bars of tokens from parseVoice).
export function assignFingers(bars, hand) {
  const toks = [];
  let t = 0;
  let lastEnd = 0;
  for (const bar of bars) {
    for (const tok of bar) {
      if (!tok.rest) {
        toks.push({ tok, gap: t - lastEnd });
        lastEnd = t + tok.beats;
      }
      t += tok.beats;
    }
  }
  const sign = hand === 'R' ? 1 : -1;
  const options = toks.map(({ tok }) => {
    const midis = tok.notes.map(noteToMidi);
    const xs = midis.map((m) => sign * pos(m));
    if (midis.length === 1) {
      const fixed = tok.fixed[0];
      return (fixed ? [fixed] : [1, 2, 3, 4, 5]).map((f) => ({ xs, fs: [f], own: noteCost(midis[0], f, tok.beats < 1) }));
    }
    if (tok.fixed.some(Boolean)) {
      const fs = tok.fixed.every(Boolean) ? tok.fixed : chordFingers(midis, hand).map((f, i) => tok.fixed[i] || f);
      return [{ xs, fs, own: midis.reduce((a, m, i) => a + noteCost(m, fs[i], false, true), 0) }];
    }
    return chordOptions(midis, xs, hand);
  });
  if (!toks.length) return;
  // Shortest path through the options.
  let cost = options[0].map((o) => o.own);
  const back = [];
  for (let i = 1; i < toks.length; i++) {
    const gap = toks[i].gap;
    const ease = gap >= 1 ? 0.4 : gap >= 0.5 ? 0.7 : 1;
    const next = [];
    const from = [];
    options[i].forEach((o) => {
      let best = Infinity;
      let arg = 0;
      options[i - 1].forEach((p, j) => {
        const c = cost[j] + moveCost(p, o) * ease;
        if (c < best - 1e-9) { best = c; arg = j; }
      });
      next.push(best + o.own);
      from.push(arg);
    });
    cost = next;
    back.push(from);
  }
  let k = cost.indexOf(Math.min(...cost));
  for (let i = toks.length - 1; i >= 0; i--) {
    toks[i].tok.fingers = options[i][k].fs;
    if (i > 0) k = back[i - 1][k];
  }
  for (const bar of bars) for (const tok of bar) if (tok.rest) tok.fingers = [];
}
