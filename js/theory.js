// Music theory: short lessons and generated questions. Pure functions, no DOM.
//
// Notes are spelled properly (a scale has each letter once, so D major has F sharp, never G flat).
// A spelled note is { l: letter index 0-6 (C..B), a: accidental (-1 flat, 1 sharp) }.

const LET = 'CDEFGAB';
const NAT = [0, 2, 4, 5, 7, 9, 11];
const mod = (x, m) => ((x % m) + m) % m;

export const note = (s) => ({ l: LET.indexOf(s[0]), a: [...s.slice(1)].reduce((x, c) => x + (c === '#' ? 1 : c === 'b' ? -1 : 0), 0) });
export const pcOf = (n) => mod(NAT[n.l] + n.a, 12);
export const nm = (n) => LET[n.l] + (n.a > 0 ? '♯'.repeat(n.a) : '♭'.repeat(-n.a));
// Spellings a beginner meets in the common keys: naturals, F C G D A sharp, B E A D G flat.
// Questions stay within these (correct but rare names like F flat or E sharp are left out).
const plain = (n) => n.a === 0 || (n.a === 1 && 'FCGDA'.includes(LET[n.l])) || (n.a === -1 && 'BEADG'.includes(LET[n.l]));

// Interval sizes in half steps for each number, from a major or perfect interval.
const BASE = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 8: 12 };
const PERFECT = new Set([1, 4, 5, 8]);
const QUAL_OFF = (num, q) => (PERFECT.has(num) ? { P: 0, A: 1, d: -1 }[q] : { M: 0, m: -1, A: 1, d: -2 }[q]);
export function semitones(num, q) { return BASE[num] + QUAL_OFF(num, q); }

// The note an interval above n, e.g. up(D, 3, 'M') = F sharp.
export function up(n, num, q) {
  const l = (n.l + num - 1) % 7;
  const target = pcOf(n) + semitones(num, q);
  return { l, a: mod(target - NAT[l] + 6, 12) - 6 };
}

const ORD = { 1: 'unison', 2: '2nd', 3: '3rd', 4: '4th', 5: '5th', 6: '6th', 7: '7th', 8: 'octave' };
const QNAME = { P: 'Perfect', M: 'Major', m: 'Minor', A: 'Augmented', d: 'Diminished' };
export const intervalName = (num, q) => (num === 8 ? 'Octave' : `${QNAME[q]} ${ORD[num]}`);
// The intervals within an octave, as named in the theory lessons (the tritone is left out here).
const NAMED = [[2, 'm'], [2, 'M'], [3, 'm'], [3, 'M'], [4, 'P'], [5, 'P'], [6, 'm'], [6, 'M'], [7, 'm'], [7, 'M'], [8, 'P']];

export function majorScale(tonic) {
  const t = typeof tonic === 'string' ? note(tonic) : tonic;
  return [[1, 'P'], [2, 'M'], [3, 'M'], [4, 'P'], [5, 'P'], [6, 'M'], [7, 'M']].map(([n, q]) => up(t, n, q));
}
export function minorScale(tonic, harmonic = false) {
  const t = typeof tonic === 'string' ? note(tonic) : tonic;
  return [[1, 'P'], [2, 'M'], [3, 'm'], [4, 'P'], [5, 'P'], [6, 'm'], [7, harmonic ? 'M' : 'm']].map(([n, q]) => up(t, n, q));
}

export const TRIADS = {
  major: { name: 'major', sym: '', iv: [[3, 'M'], [5, 'P']] },
  minor: { name: 'minor', sym: 'm', iv: [[3, 'm'], [5, 'P']] },
  dim: { name: 'diminished', sym: 'dim', iv: [[3, 'm'], [5, 'd']] },
  aug: { name: 'augmented', sym: 'aug', iv: [[3, 'M'], [5, 'A']] },
};
export const SEVENTHS = {
  dom7: { name: 'dominant 7th', sym: '7', iv: [[3, 'M'], [5, 'P'], [7, 'm']] },
  maj7: { name: 'major 7th', sym: 'maj7', iv: [[3, 'M'], [5, 'P'], [7, 'M']] },
  min7: { name: 'minor 7th', sym: 'm7', iv: [[3, 'm'], [5, 'P'], [7, 'm']] },
};
export const chord = (root, kind) => {
  const r = typeof root === 'string' ? note(root) : root;
  return [r, ...(TRIADS[kind] || SEVENTHS[kind]).iv.map(([n, q]) => up(r, n, q))];
};
const spell = (notes) => notes.map(nm).join('–');

// Key signatures of major keys: positive = sharps, negative = flats.
export const MAJOR_KEYS = { C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5 };
const SHARP_ORDER = ['F#', 'C#', 'G#', 'D#', 'A#', 'E#', 'B#'];
const FLAT_ORDER = ['Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb', 'Fb'];
const sigText = (k) => (k === 0 ? 'No sharps or flats' : k > 0 ? `${k} sharp${k > 1 ? 's' : ''}` : `${-k} flat${k < -1 ? 's' : ''}`);
const keyLabel = (k) => nm(note(k));
// Relative minors (same key signature).
export const MINOR_KEYS = { A: 'C', E: 'G', B: 'D', 'F#': 'A', 'C#': 'E', D: 'F', G: 'Bb', C: 'Eb', F: 'Ab' };

// ---- helpers for questions
const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];
function shuffle(list, rnd) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// The answer plus up to n-1 different wrong answers, in random order.
function choicesWith(answer, wrong, rnd, n = 4) {
  const others = shuffle([...new Set(wrong.filter((w) => w !== answer))], rnd).slice(0, n - 1);
  return shuffle([answer, ...others], rnd);
}
const midiOf = (n, octave = 4) => 12 * (octave + 1) + NAT[n.l] + n.a;
// Midi notes for a chord or scale written upwards from the first note.
function upwards(notes, octave = 4) {
  let prev = -Infinity;
  return notes.map((n) => {
    let m = midiOf(n, octave);
    while (m <= prev) m += 12;
    prev = m;
    return m;
  });
}
const together = (midis) => [midis];
const oneByOne = (midis) => midis.map((m) => [m]);

// ---- the keyboard picture (an SVG string). marks: midi -> label ('' for a dot only).
export function keyboardSvg({ from = 48, to = 71, marks = {} } = {}) {
  const isBlack = (m) => [1, 3, 6, 8, 10].includes(mod(m, 12));
  const whites = [];
  for (let m = from; m <= to; m++) if (!isBlack(m)) whites.push(m);
  const W = 24;
  const H = 96;
  const bw = 15;
  const bh = 58;
  const width = whites.length * W;
  const x = (m) => (isBlack(m) ? (whites.indexOf(m - 1) + 1) * W - bw / 2 : whites.indexOf(m) * W);
  let out = `<svg class="kb" viewBox="0 0 ${width + 2} ${H + 2}" role="img" aria-label="Keyboard">`;
  for (const m of whites) {
    const on = m in marks;
    out += `<rect class="w${on ? ' on' : ''}" x="${x(m) + 1}" y="1" width="${W}" height="${H}" rx="3"/>`;
    if (on && marks[m]) out += `<text class="lbl" x="${x(m) + 1 + W / 2}" y="${H - 8}">${marks[m]}</text>`;
  }
  for (let m = from; m <= to; m++) {
    if (!isBlack(m)) continue;
    const on = m in marks;
    out += `<rect class="b${on ? ' on' : ''}" x="${x(m) + 1}" y="1" width="${bw}" height="${bh}" rx="2"/>`;
    if (on && marks[m]) out += `<text class="lbl b" x="${x(m) + 1 + bw / 2}" y="${bh - 7}">${marks[m]}</text>`;
  }
  return `${out}</svg>`;
}
const mark = (midis, labels = []) => Object.fromEntries(midis.map((m, i) => [m, labels[i] ?? '']));

// ---- topics
//
// Each topic: a short lesson (blocks) and question makers. A block is one of
//   { p: 'text' }                       a paragraph (may hold <b> and <i>)
//   { kb: { from, to, marks }, cap, play } a keyboard picture, optional sound (groups of midi notes)
//   { cap, play }                       a sound to listen to, with a caption
//   { sig: 'D' }                        a key signature (major key name, VexFlow spelling)
//   { rows: [[...], ...] }              a small table, first row is the header
// A question: { key, prompt, choices, answer, why, kb?, sig?, notes?, listen? }.

const C4 = 60;

const TOPIC_LIST = [
  {
    id: 'keyboard', title: 'The keyboard', sub: 'Note names, octaves, sharps and flats',
    lesson: [
      { p: 'The white keys are named with the letters <b>A to G</b>, and then the letters start again. The easiest place to start is <b>C</b>: the white key just left of every group of <b>two</b> black keys.' },
      { kb: { from: 60, to: 71, marks: mark([60, 62, 64, 65, 67, 69, 71], ['C', 'D', 'E', 'F', 'G', 'A', 'B']) }, cap: 'One octave of white keys, from C to B.' },
      { p: 'The next C up sounds like the same note, only higher: that distance is an <b>octave</b>. <b>Middle C</b> is the C nearest the middle of the piano (written C4).' },
      { p: 'Black keys borrow the names of their neighbours. <b>Sharp (♯)</b> means one key higher, <b>flat (♭)</b> one key lower. So the black key between C and D is both <b>C♯</b> and <b>D♭</b>: one key, two names.' },
      { kb: { from: 60, to: 71, marks: mark([61, 63, 66, 68, 70], ['C♯', 'D♯', 'F♯', 'G♯', 'A♯']) }, cap: 'The black keys as sharps. As flats: D♭, E♭, G♭, A♭, B♭.' },
      { p: 'Between <b>E and F</b>, and between <b>B and C</b>, there is no black key. That gap in the pattern is how your eye finds its place.' },
    ],
    q: [
      (rnd) => {
        const m = pick([48, 50, 52, 53, 55, 57, 59, 60, 62, 64, 65, 67, 69, 71], rnd);
        const ans = LET[NAT.indexOf(mod(m, 12))];
        return { key: 'kb:white', prompt: 'Which note is marked?', kb: { from: 48, to: 71, marks: mark([m]) }, choices: [...LET], answer: ans, why: `Find the nearest C (left of the two black keys) and count up: this is ${ans}.` };
      },
      (rnd) => {
        const names = { 1: 'C♯ / D♭', 3: 'D♯ / E♭', 6: 'F♯ / G♭', 8: 'G♯ / A♭', 10: 'A♯ / B♭' };
        const pc = pick([1, 3, 6, 8, 10], rnd);
        const m = pick([48, 60], rnd) + pc;
        return { key: 'kb:black', prompt: 'Which black key is marked?', kb: { from: 48, to: 71, marks: mark([m]) }, choices: Object.values(names), answer: names[pc], why: `It sits just above ${LET[NAT.indexOf(pc - 1)]} and just below ${LET[NAT.indexOf(pc + 1)]}, so it is ${names[pc]}.` };
      },
      (rnd) => {
        const pairs = [['C♯', 'D♭'], ['D♯', 'E♭'], ['F♯', 'G♭'], ['G♯', 'A♭'], ['A♯', 'B♭']];
        const [s, f] = pick(pairs, rnd);
        const askSharp = rnd() < 0.5;
        const given = askSharp ? s : f;
        const ans = askSharp ? f : s;
        const wrong = pairs.flat().filter((x) => x !== s && x !== f);
        return { key: 'kb:enh', prompt: `What is another name for ${given}?`, choices: choicesWith(ans, wrong, rnd), answer: ans, why: `${s} is one key above ${s[0]}, which is the same black key as one key below ${f[0]}: ${f}.` };
      },
      (rnd) => {
        const ans = pick(['E and F', 'B and C'], rnd);
        return { key: 'kb:gap', prompt: 'Between which two white keys is there no black key?', choices: choicesWith(ans, ['C and D', 'F and G', 'A and B', 'G and A', 'D and E'], rnd), answer: ans, why: 'E–F and B–C are the two places with no black key between them.' };
      },
    ],
  },
  {
    id: 'steps', title: 'Half steps and whole steps', sub: 'The smallest distances in music',
    lesson: [
      { p: 'A <b>half step</b> is the distance from one key to the very next key, black or white. A <b>whole step</b> is two half steps: you skip one key.' },
      { kb: { from: 60, to: 67, marks: mark([64, 65], ['E', 'F']) }, cap: 'E to F: a half step (no key between).', play: oneByOne([64, 65]) },
      { kb: { from: 60, to: 67, marks: mark([60, 62], ['C', 'D']) }, cap: 'C to D: a whole step (C♯ is skipped).', play: oneByOne([60, 62]) },
      { p: 'Scales, intervals and chords are all built from these two steps. In ear training, <b>half step</b> and <b>whole step</b> are the two smallest intervals.' },
      { p: 'Spelling tip: a step up goes to the <b>next letter</b>. A whole step above E is <b>F♯</b> (E, then F, raised to make the distance a whole step).' },
    ],
    q: [
      (rnd) => {
        const from = note(pick(['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Bb', 'Eb'], rnd));
        const kind = pick([[2, 'm', 'Half step'], [2, 'M', 'Whole step'], [3, 'm', 'More than a whole step']], rnd);
        const to = up(from, kind[0], kind[1]);
        if (!plain(to)) return null;
        const semis = semitones(kind[0], kind[1]);
        return { key: 'st:name', prompt: `From ${nm(from)} up to ${nm(to)} is…`, choices: ['Half step', 'Whole step', 'More than a whole step'], answer: kind[2], why: `${nm(from)} to ${nm(to)} is ${semis} half step${semis > 1 ? 's' : ''}.`, notes: oneByOne(upwards([from, to])) };
      },
      (rnd) => {
        const from = note(pick(['C', 'D', 'E', 'F', 'G', 'A', 'B'], rnd));
        const whole = rnd() < 0.6;
        const ans = up(from, 2, whole ? 'M' : 'm');
        if (!plain(ans)) return null;
        const wrong = [up(from, 2, whole ? 'm' : 'M'), up(from, 3, 'm'), { l: ans.l, a: ans.a === 0 ? -1 : 0 }, up(from, 1, 'A')].filter(plain).filter((n) => pcOf(n) !== pcOf(ans)).map(nm);
        return { key: 'st:up', prompt: `What is a ${whole ? 'whole' : 'half'} step above ${nm(from)}?`, choices: choicesWith(nm(ans), wrong, rnd), answer: nm(ans), why: `Go to the next letter and count ${whole ? 'two keys' : 'one key'}: ${nm(from)} → ${nm(ans)}.` };
      },
    ],
  },
  {
    id: 'rhythm', title: 'Note lengths and time signatures', sub: 'Counting beats and bars',
    lesson: [
      { rows: [['Note', 'Beats in 4/4'], ['Whole note', '4'], ['Half note', '2'], ['Quarter note', '1'], ['Eighth note', '½'], ['Sixteenth note', '¼']] },
      { p: 'A <b>dot</b> after a note adds half of its length: a dotted half note lasts 2 + 1 = <b>3</b> beats, a dotted quarter 1 + ½ = <b>1½</b>. A <b>tie</b> joins two notes into one longer note. Rests have the same lengths as notes.' },
      { p: 'The <b>time signature</b> has two numbers. The top one says how many beats are in a bar, the bottom one which note gets one beat: <b>4</b> means a quarter note, <b>8</b> an eighth note.' },
      { p: '<b>4/4</b>: four quarter-note beats (most pop, rock and jazz). <b>3/4</b>: three beats, like a waltz. <b>6/8</b>: six eighth notes, felt as <b>two</b> beats of three (ONE-two-three FOUR-five-six).' },
      { p: 'In jazz and blues, eighth notes are often <b>swung</b>: played long–short instead of evenly, as in your swing exercises.' },
    ],
    q: [
      (rnd) => {
        const facts = [['whole note', '4'], ['half note', '2'], ['dotted half note', '3'], ['quarter note', '1'], ['dotted quarter note', '1½'], ['eighth note', '½']];
        const [n, ans] = pick(facts, rnd);
        return { key: 'rh:beats', prompt: `In 4/4, how many beats does a ${n} last?`, choices: ['½', '1', '1½', '2', '3', '4'], answer: ans, why: n.startsWith('dotted') ? 'A dot adds half the note’s length.' : 'Whole 4, half 2, quarter 1, eighth ½.' };
      },
      (rnd) => {
        const facts = [['eighth notes', 'a dotted quarter note', '3'], ['eighth notes', 'a half note', '4'], ['quarter notes', 'a whole note', '4'], ['sixteenth notes', 'a quarter note', '4'], ['eighth notes', 'a whole note', '8'], ['quarter notes', 'a dotted half note', '3'], ['eighth notes', 'a quarter note', '2']];
        const [small, big, ans] = pick(facts, rnd);
        return { key: 'rh:fit', prompt: `How many ${small} add up to ${big}?`, choices: ['2', '3', '4', '6', '8'], answer: ans, why: `Each step down in note value halves the length; a dot adds half again.` };
      },
      (rnd) => {
        const facts = [
          ['In 3/4, how many quarter notes fill one bar?', '3', ['2', '3', '4', '6']],
          ['In 6/8, how many eighth notes fill one bar?', '6', ['3', '4', '6', '8']],
          ['How is 6/8 usually felt?', 'Two beats of three eighths', ['Two beats of three eighths', 'Six equal beats', 'Three beats of two eighths']],
          ['What does the bottom 4 in 3/4 mean?', 'A quarter note gets one beat', ['A quarter note gets one beat', 'There are four beats in a bar', 'Play four bars']],
          ['A bar of 4/4 has a half note and a quarter note. What completes it?', 'A quarter note', ['A quarter note', 'A half note', 'An eighth note', 'A dotted half note']],
        ];
        const [prompt, ans, choices] = pick(facts, rnd);
        return { key: 'rh:ts', prompt, choices, answer: ans, why: 'Top number: beats in a bar. Bottom number: which note gets a beat (4 = quarter, 8 = eighth). 6/8 groups its eighths in threes.' };
      },
    ],
  },
  {
    id: 'major', title: 'The major scale', sub: 'The step pattern behind every major key',
    lesson: [
      { p: 'A major scale follows one pattern of steps: <b>whole, whole, half, whole, whole, whole, half</b>. On C it uses only white keys.' },
      { kb: { from: 60, to: 72, marks: mark([60, 62, 64, 65, 67, 69, 71, 72], ['1', '2', '3', '4', '5', '6', '7', '8']) }, cap: 'C major. The half steps are between notes 3–4 (E–F) and 7–8 (B–C).', play: oneByOne([60, 62, 64, 65, 67, 69, 71, 72]) },
      { p: 'Start on another note and the same pattern needs black keys. On G, the 7th note must be <b>F♯</b> to keep the half step at the top.' },
      { kb: { from: 55, to: 67, marks: mark([55, 57, 59, 60, 62, 64, 66, 67], ['G', 'A', 'B', 'C', 'D', 'E', 'F♯', 'G']) }, cap: 'G major: one sharp, F♯.', play: oneByOne([55, 57, 59, 60, 62, 64, 66, 67]) },
      { p: 'Each letter appears <b>once</b>, in order. That is why D major has F♯ and not G♭: the letters go D E F G A B C. The notes are numbered 1 to 7; these numbers (scale degrees) name the chords later on.' },
    ],
    q: [
      (rnd) => {
        const k = pick(['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'Ab'], rnd);
        const sc = majorScale(k);
        const d = 2 + Math.floor(rnd() * 6);
        const ans = sc[d - 1];
        const wrong = [...sc.filter((_, i) => i !== d - 1 && i !== 0).map(nm), ...[{ l: ans.l, a: ans.a === 0 ? -1 : 0 }].filter(plain).map(nm)];
        return { key: 'mj:degree', prompt: `What is note ${d} of ${keyLabel(k)} major?`, choices: choicesWith(nm(ans), wrong, rnd), answer: nm(ans), why: `${keyLabel(k)} major: ${sc.map(nm).join(' ')}. Note ${d} is ${nm(ans)}.`, notes: oneByOne(upwards(sc)) };
      },
      (rnd) => {
        const k = pick(['G', 'D', 'A', 'E', 'F', 'Bb', 'Eb', 'Ab'], rnd);
        const sc = majorScale(k);
        const changed = sc.filter((n) => n.a !== 0);
        const target = pick(changed, rnd);
        const outsider = { l: target.l, a: 0 };
        const ins = shuffle(sc.filter((n) => n !== target && n.l !== target.l), rnd).slice(0, 3).map(nm);
        return { key: 'mj:not', prompt: `Which note is NOT in ${keyLabel(k)} major?`, choices: shuffle([nm(outsider), ...ins], rnd), answer: nm(outsider), why: `${keyLabel(k)} major has ${nm(target)}, not ${nm(outsider)}: ${sc.map(nm).join(' ')}.` };
      },
      (rnd) => ({ key: 'mj:half', prompt: 'In a major scale, where are the half steps?', choices: shuffle(['Between notes 3–4 and 7–8', 'Between notes 2–3 and 6–7', 'Between notes 4–5 and 7–8', 'Between notes 3–4 and 5–6'], rnd), answer: 'Between notes 3–4 and 7–8', why: 'Whole, whole, HALF, whole, whole, whole, HALF: after note 3 and after note 7.' }),
    ],
  },
  {
    id: 'keysig', title: 'Key signatures', sub: 'Sharps and flats at the start of the line',
    lesson: [
      { p: 'Instead of writing a sharp or flat before every note, music lists them once at the start of each line: the <b>key signature</b>. It tells you the key.' },
      { sig: 'D', cap: 'Two sharps (F♯, C♯): D major.' },
      { p: 'Sharps always appear in the same order: <b>F C G D A E B</b> ("Father Charles Goes Down And Ends Battle"). Flats are the reverse: <b>B E A D G C F</b>.' },
      { p: '<b>Which key?</b> With sharps: the last sharp, plus a half step. Last sharp C♯ → <b>D</b> major. With flats: the second-to-last flat is the key (B♭ E♭ → <b>E♭</b> major). One flat is <b>F</b> major.' },
      { sig: 'Eb', cap: 'Three flats (B♭, E♭, A♭): E♭ major.' },
      { p: 'The <b>circle of fifths</b>: each step up a fifth adds a sharp (C, G, D, A, E, B), each step down a fifth adds a flat (C, F, B♭, E♭, A♭, D♭).' },
    ],
    q: [
      (rnd) => {
        const k = pick(Object.keys(MAJOR_KEYS).filter((x) => x !== 'C'), rnd);
        const n = MAJOR_KEYS[k];
        const wrong = [n + 1, n - 1, -n, n > 0 ? n + 2 : n - 2].filter((x) => Math.abs(x) <= 6 && x !== 0).map(sigText);
        return { key: 'ks:count', prompt: `How many sharps or flats does ${keyLabel(k)} major have?`, choices: choicesWith(sigText(n), wrong, rnd), answer: sigText(n), why: `${keyLabel(k)} major: ${sigText(n).toLowerCase()} (${n > 0 ? SHARP_ORDER.slice(0, n).map((x) => nm(note(x))).join(' ') : FLAT_ORDER.slice(0, -n).map((x) => nm(note(x))).join(' ')}).` };
      },
      (rnd) => {
        const k = pick(Object.keys(MAJOR_KEYS).filter((x) => x !== 'C'), rnd);
        const n = MAJOR_KEYS[k];
        const near = Object.keys(MAJOR_KEYS).filter((x) => x !== k && Math.abs(MAJOR_KEYS[x] - n) <= 2);
        return { key: 'ks:read', prompt: 'Which major key has this key signature?', sig: k, choices: choicesWith(`${keyLabel(k)} major`, near.map((x) => `${keyLabel(x)} major`), rnd), answer: `${keyLabel(k)} major`, why: n > 0 ? `Last sharp ${nm(note(SHARP_ORDER[n - 1]))}, a half step up is ${keyLabel(k)}.` : n === -1 ? 'One flat is F major.' : `The second-to-last flat is ${keyLabel(k)}.` };
      },
      (rnd) => {
        const sharps = rnd() < 0.5;
        const i = 1 + Math.floor(rnd() * 5);
        const order = sharps ? SHARP_ORDER : FLAT_ORDER;
        const ans = nm(note(order[i - 1]));
        return { key: 'ks:order', prompt: `In a key signature, which ${sharps ? 'sharp' : 'flat'} comes ${['first', 'second', 'third', 'fourth', 'fifth'][i - 1]}?`, choices: choicesWith(ans, order.slice(0, 6).map((x) => nm(note(x))), rnd), answer: ans, why: sharps ? 'Sharps: F C G D A E B.' : 'Flats: B E A D G C F.' };
      },
    ],
  },
  {
    id: 'intervals', title: 'Intervals', sub: 'Naming the distance between two notes',
    lesson: [
      { p: 'An interval has a <b>number</b> and a <b>quality</b>. The number counts letter names, including both ends: C up to E is a <b>3rd</b> (C, D, E).' },
      { p: 'The quality depends on the exact number of half steps. From the bottom note of a major scale, every interval is <b>major</b> (2nd, 3rd, 6th, 7th) or <b>perfect</b> (4th, 5th, octave). One half step smaller than major is <b>minor</b>.' },
      { rows: [['Interval', 'Half steps', 'In ear training'], ['Minor 2nd', '1', 'Half step'], ['Major 2nd', '2', 'Whole step'], ['Minor 3rd', '3', 'Minor third'], ['Major 3rd', '4', 'Major third'], ['Perfect 4th', '5', 'Fourth'], ['Augmented 4th / diminished 5th', '6', 'Tritone'], ['Perfect 5th', '7', 'Fifth'], ['Minor 6th', '8', 'Minor sixth'], ['Major 6th', '9', 'Major sixth'], ['Minor 7th', '10', 'Minor seventh'], ['Major 7th', '11', 'Major seventh'], ['Octave', '12', 'Octave']] },
      { kb: { from: 60, to: 72, marks: mark([60, 64], ['C', 'E']) }, cap: 'C up to E: a major 3rd (4 half steps).', play: oneByOne([60, 64]) },
      { kb: { from: 60, to: 72, marks: mark([60, 63], ['C', 'E♭']) }, cap: 'C up to E♭: a minor 3rd (3 half steps). Still a 3rd: C, D, E.', play: oneByOne([60, 63]) },
    ],
    q: [
      (rnd) => {
        const root = note(pick(['C', 'D', 'E', 'F', 'G', 'A', 'Bb', 'Eb'], rnd));
        const [num, q] = pick(NAMED, rnd);
        const top = up(root, num, q);
        if (!plain(top)) return null;
        const ans = intervalName(num, q);
        const wrong = NAMED.filter(([n2, q2]) => Math.abs(n2 - num) <= 1 && !(n2 === num && q2 === q)).map(([n2, q2]) => intervalName(n2, q2));
        return { key: 'iv:name', prompt: `${nm(root)} up to ${nm(top)} is a…`, choices: choicesWith(ans, wrong, rnd), answer: ans, why: `Count the letters for the number (${num === 8 ? 'same letter' : ORD[num]}), then the half steps for the quality: ${semitones(num, q)} half steps is a ${ans.toLowerCase()}.`, notes: oneByOne(upwards([root, top])) };
      },
      (rnd) => {
        const [num, q] = pick(NAMED, rnd);
        const ans = String(semitones(num, q));
        const wrong = [-2, -1, 1, 2].map((d) => String(Number(ans) + d)).filter((x) => Number(x) > 0 && Number(x) <= 12);
        return { key: 'iv:semis', prompt: `How many half steps are in a ${intervalName(num, q).toLowerCase()}?`, choices: choicesWith(ans, wrong, rnd).sort((a, b) => a - b), answer: ans, why: `A ${intervalName(num, q).toLowerCase()} is ${ans} half steps.` };
      },
      (rnd) => {
        const root = note(pick(['C', 'D', 'E', 'F', 'G', 'A', 'Bb', 'Eb'], rnd));
        const [num, q] = pick(NAMED.filter(([n]) => n !== 8), rnd);
        const ans = up(root, num, q);
        if (!plain(ans)) return null;
        const wrong = [{ l: ans.l, a: ans.a - 1 }, { l: ans.l, a: ans.a + 1 }, up(root, num === 2 ? 3 : num - 1, PERFECT.has(num - 1) ? 'P' : 'M'), up(root, Math.min(7, num + 1), PERFECT.has(num + 1) ? 'P' : 'M')]
          .filter(plain).filter((n) => pcOf(n) !== pcOf(ans)).map(nm);
        return { key: 'iv:up', prompt: `What note is a ${intervalName(num, q).toLowerCase()} above ${nm(root)}?`, choices: choicesWith(nm(ans), wrong, rnd), answer: nm(ans), why: `Count ${num} letters from ${nm(root)} (to ${LET[ans.l]}), then make it ${semitones(num, q)} half steps: ${nm(ans)}.` };
      },
    ],
  },
  {
    id: 'triads', title: 'Chords: major, minor, diminished, augmented', sub: 'Three-note chords built in thirds',
    lesson: [
      { p: 'A <b>triad</b> is three notes stacked in thirds: a <b>root</b>, the <b>3rd</b> above it and the <b>5th</b> above it. On white keys, that is every other key: C–E–G.' },
      { rows: [['Chord', 'Built from', 'On C', 'Symbol'], ['Major', 'major 3rd + minor 3rd (4 + 3)', 'C–E–G', 'C'], ['Minor', 'minor 3rd + major 3rd (3 + 4)', 'C–E♭–G', 'Cm'], ['Diminished', 'minor 3rd + minor 3rd (3 + 3)', 'C–E♭–G♭', 'Cdim or C°'], ['Augmented', 'major 3rd + major 3rd (4 + 4)', 'C–E–G♯', 'Caug or C+']] },
      { kb: { from: 60, to: 72, marks: mark([60, 64, 67], ['C', 'E', 'G']) }, cap: 'C major: bright, settled.', play: together([60, 64, 67]) },
      { kb: { from: 60, to: 72, marks: mark([60, 63, 67], ['C', 'E♭', 'G']) }, cap: 'C minor: only the middle note moves down a half step.', play: together([60, 63, 67]) },
      { kb: { from: 60, to: 72, marks: mark([60, 63, 66], ['C', 'E♭', 'G♭']) }, cap: 'C diminished: tense, wants to move on.', play: together([60, 63, 66]) },
      { kb: { from: 60, to: 72, marks: mark([60, 64, 68], ['C', 'E', 'G♯']) }, cap: 'C augmented: floating, unresolved.', play: together([60, 64, 68]) },
    ],
    q: [
      (rnd) => {
        const root = pick(['C', 'D', 'E', 'F', 'G', 'A', 'Bb', 'Eb'], rnd);
        const kind = pick(['major', 'minor', 'major', 'minor', 'dim', 'aug'], rnd);
        const ans = chord(root, kind);
        if (!ans.every(plain)) return null;
        const wrong = ['major', 'minor', 'dim', 'aug'].filter((k) => k !== kind).map((k) => chord(root, k)).filter((c) => c.every(plain)).map(spell);
        return { key: `tr:spell`, prompt: `Which notes make ${keyLabel(root)} ${TRIADS[kind].name}?`, choices: choicesWith(spell(ans), wrong, rnd), answer: spell(ans), why: `${keyLabel(root)} ${TRIADS[kind].name}: root, then ${TRIADS[kind].iv.map(([n, q]) => intervalName(n, q).toLowerCase()).join(' and ')} above it: ${spell(ans)}.`, notes: together(upwards(ans)) };
      },
      (rnd) => {
        const root = pick(['C', 'D', 'E', 'F', 'G', 'A', 'Bb', 'Eb'], rnd);
        const kind = pick(['major', 'minor', 'major', 'minor', 'dim', 'aug'], rnd);
        const notes = chord(root, kind);
        if (!notes.every(plain)) return null;
        const label = (k) => `${keyLabel(root)} ${TRIADS[k].name}`;
        return { key: 'tr:name', prompt: `${spell(notes)} is…`, choices: ['major', 'minor', 'dim', 'aug'].map(label), answer: label(kind), why: `From ${nm(notes[0])}: ${semitones(...TRIADS[kind].iv[0])} half steps to ${nm(notes[1])}, then ${semitones(...TRIADS[kind].iv[1]) - semitones(...TRIADS[kind].iv[0])} to ${nm(notes[2])}.`, notes: together(upwards(notes)) };
      },
    ],
  },
  {
    id: 'inversions', title: 'Inversions', sub: 'The same chord with another note at the bottom',
    lesson: [
      { p: 'An <b>inversion</b> uses the same three notes, with a different one at the bottom. The chord keeps its name.' },
      { kb: { from: 60, to: 79, marks: mark([60, 64, 67], ['C', 'E', 'G']) }, cap: '<b>Root position</b>: the root at the bottom (C–E–G).', play: together([60, 64, 67]) },
      { kb: { from: 60, to: 79, marks: mark([64, 67, 72], ['E', 'G', 'C']) }, cap: '<b>1st inversion</b>: the 3rd at the bottom (E–G–C).', play: together([64, 67, 72]) },
      { kb: { from: 60, to: 79, marks: mark([67, 72, 76], ['G', 'C', 'E']) }, cap: '<b>2nd inversion</b>: the 5th at the bottom (G–C–E).', play: together([67, 72, 76]) },
      { p: 'To name an inverted chord, rearrange the notes into stacked thirds: the bottom of that stack is the root. Inversions let your hand move to the next chord by small steps, as in your chord-inversion and chord-change exercises.' },
    ],
    q: [
      (rnd) => {
        const root = pick(['C', 'D', 'E', 'F', 'G', 'A', 'Bb'], rnd);
        const kind = pick(['major', 'minor'], rnd);
        const notes = chord(root, kind);
        if (!notes.every(plain)) return null;
        const inv = Math.floor(rnd() * 3);
        const order = [...notes.slice(inv), ...notes.slice(0, inv)];
        const names = ['root position', '1st inversion', '2nd inversion'];
        const ans = `${keyLabel(root)} ${kind}, ${names[inv]}`;
        // Common mix-ups: the right chord with the wrong inversion, or the bottom note taken as the root.
        const bottom = order[0];
        const wrong = [...names.filter((_, i) => i !== inv).map((n) => `${keyLabel(root)} ${kind}, ${n}`), `${nm(bottom)} ${kind === 'major' ? 'minor' : 'major'}, root position`];
        return { key: 'in:name', prompt: `${spell(order)} (lowest note first) is…`, choices: choicesWith(ans, wrong, rnd), answer: ans, why: `Stacked in thirds it is ${spell(notes)}, so the root is ${nm(notes[0])}; ${nm(bottom)} at the bottom makes it ${names[inv]}.`, notes: together(upwards(order)) };
      },
      (rnd) => {
        const root = pick(['C', 'D', 'F', 'G', 'A', 'Bb', 'E'], rnd);
        const kind = pick(['major', 'minor'], rnd);
        const notes = chord(root, kind);
        if (!notes.every(plain)) return null;
        const inv = 1 + Math.floor(rnd() * 2);
        const ans = nm(notes[inv]);
        return { key: 'in:bottom', prompt: `Which note is at the bottom of ${keyLabel(root)} ${kind} in ${inv === 1 ? '1st' : '2nd'} inversion?`, choices: shuffle(notes.map(nm), rnd), answer: ans, why: `${inv === 1 ? '1st inversion: the 3rd' : '2nd inversion: the 5th'} at the bottom. ${keyLabel(root)} ${kind} is ${spell(notes)}.` };
      },
    ],
  },
  {
    id: 'diatonic', title: 'Chords in a key', sub: 'I, ii, iii, IV, V, vi, vii°',
    lesson: [
      { p: 'Build a triad on every note of a major scale, using only notes of that key. In C major: C, Dm, Em, F, G, Am, B°.' },
      { rows: [['Chord', 'I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'], ['Type', 'major', 'minor', 'minor', 'major', 'major', 'minor', 'dim.'], ['In C', 'C', 'Dm', 'Em', 'F', 'G', 'Am', 'B°'], ['In G', 'G', 'Am', 'Bm', 'C', 'D', 'Em', 'F♯°']] },
      { p: 'Roman numerals name chords by their place in the key: <b>capitals</b> for major, <b>small letters</b> for minor, ° for diminished. The pattern is the same in every major key.' },
      { p: 'The three major chords, <b>I, IV and V</b>, carry a huge number of songs. Your C–F–G–C exercise is I–IV–V–I in C.' },
      { cap: 'Listen: I – IV – V – I in C.', play: [[48, 60, 64, 67], [53, 60, 65, 69], [55, 59, 62, 67], [48, 60, 64, 67]] },
    ],
    q: [
      (rnd) => {
        const k = pick(['C', 'G', 'D', 'F', 'Bb', 'A', 'Eb'], rnd);
        const sc = majorScale(k);
        const KIND = ['major', 'minor', 'minor', 'major', 'major', 'minor', 'dim'];
        const NUM = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
        const d = pick([1, 2, 3, 4, 5, 6], rnd);
        const name = (i) => `${nm(sc[i])} ${TRIADS[KIND[i]].name}`;
        const ans = name(d);
        const wrong = [...[0, 1, 2, 3, 4, 5].filter((i) => i !== d).map(name), `${nm(sc[d])} ${KIND[d] === 'major' ? 'minor' : 'major'}`];
        return { key: 'di:chord', prompt: `What is chord ${NUM[d]} in ${keyLabel(k)} major?`, choices: choicesWith(ans, wrong, rnd), answer: ans, why: `Note ${d + 1} of ${keyLabel(k)} major is ${nm(sc[d])}, and chord ${NUM[d]} is ${TRIADS[KIND[d]].name}: ${ans}.` };
      },
      (rnd) => {
        const k = pick(['C', 'G', 'D', 'F', 'Bb', 'A'], rnd);
        const sc = majorScale(k);
        const KIND = ['major', 'minor', 'minor', 'major', 'major', 'minor'];
        const NUM = ['I', 'ii', 'iii', 'IV', 'V', 'vi'];
        const d = Math.floor(rnd() * 6);
        return { key: 'di:numeral', prompt: `In ${keyLabel(k)} major, ${nm(sc[d])} ${TRIADS[KIND[d]].name} is chord…`, choices: NUM, answer: NUM[d], why: `${nm(sc[d])} is note ${d + 1} of ${keyLabel(k)} major: chord ${NUM[d]}.` };
      },
      (rnd) => {
        const facts = [['I', 'Major'], ['ii', 'Minor'], ['iii', 'Minor'], ['IV', 'Major'], ['V', 'Major'], ['vi', 'Minor'], ['vii°', 'Diminished']];
        const [n, ans] = pick(facts, rnd);
        return { key: 'di:quality', prompt: `In any major key, chord ${n.replace('°', '')} is…`, choices: ['Major', 'Minor', 'Diminished'], answer: ans, why: 'Major on I, IV, V; minor on ii, iii, vi; diminished on vii.' };
      },
    ],
  },
  {
    id: 'minor', title: 'Minor keys', sub: 'Relative minor, natural and harmonic minor',
    lesson: [
      { p: 'Every major key has a <b>relative minor</b> with the same key signature. It starts on note <b>6</b> of the major scale (or three half steps down): C major → <b>A minor</b>, G major → <b>E minor</b>, F major → <b>D minor</b>.' },
      { kb: { from: 57, to: 69, marks: mark([57, 59, 60, 62, 64, 65, 67, 69], ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'A']) }, cap: 'A natural minor: the notes of C major, from A to A.', play: oneByOne([57, 59, 60, 62, 64, 65, 67, 69]) },
      { p: 'The <b>harmonic minor</b> raises note 7 by a half step, so it leans more strongly back home. In A minor that is <b>G♯</b>, as in your A harmonic minor scale. Listen for the wide step from F to G♯.' },
      { kb: { from: 57, to: 69, marks: mark([57, 59, 60, 62, 64, 65, 68, 69], ['A', 'B', 'C', 'D', 'E', 'F', 'G♯', 'A']) }, cap: 'A harmonic minor.', play: oneByOne([57, 59, 60, 62, 64, 65, 68, 69]) },
      { p: 'That raised 7th is also why chord V in a minor key is usually <b>major</b> (E–G♯–B in A minor): it pulls firmly back to the minor home chord.' },
    ],
    q: [
      (rnd) => {
        const minors = Object.keys(MINOR_KEYS);
        const m = pick(minors, rnd);
        const maj = MINOR_KEYS[m];
        const wrong = minors.filter((x) => x !== m).map((x) => `${keyLabel(x)} minor`);
        return { key: 'mi:rel', prompt: `What is the relative minor of ${keyLabel(maj)} major?`, choices: choicesWith(`${keyLabel(m)} minor`, wrong, rnd), answer: `${keyLabel(m)} minor`, why: `Note 6 of ${keyLabel(maj)} major is ${keyLabel(m)}.` };
      },
      (rnd) => {
        const minors = Object.keys(MINOR_KEYS);
        const m = pick(minors, rnd);
        const maj = MINOR_KEYS[m];
        const wrong = [...Object.values(MINOR_KEYS).filter((x) => x !== maj).map((x) => `${keyLabel(x)} major`), `${keyLabel(m)} major`];
        return { key: 'mi:relmaj', prompt: `Which major key has the same key signature as ${keyLabel(m)} minor?`, choices: choicesWith(`${keyLabel(maj)} major`, wrong, rnd), answer: `${keyLabel(maj)} major`, why: `Go up three half steps from ${keyLabel(m)} (a minor 3rd): ${keyLabel(maj)}.` };
      },
      (rnd) => {
        const m = pick(['A', 'E', 'D', 'G', 'C', 'B'], rnd);
        const sc = minorScale(m, true);
        const ans = nm(sc[6]);
        const wrong = [nm(minorScale(m)[6]), nm(sc[5]), nm(sc[1]), nm(sc[3])];
        return { key: 'mi:raised', prompt: `Which note is raised in ${keyLabel(m)} harmonic minor?`, choices: choicesWith(ans, wrong, rnd), answer: ans, why: `Note 7 goes up a half step: ${nm(minorScale(m)[6])} becomes ${ans}.`, notes: oneByOne(upwards([...sc, sc[0]], 3)) };
      },
    ],
  },
  {
    id: 'sevenths', title: 'Seventh chords', sub: 'Dominant, major and minor 7th chords',
    lesson: [
      { p: 'Add one more third on top of a triad and you get a <b>seventh chord</b>: four notes, with a 7th from bottom to top. Jazz and latin harmony is built mostly from these.' },
      { rows: [['Chord', 'Built from', 'Example', 'Sound'], ['Dominant 7th', 'major triad + minor 7th', 'G7: G–B–D–F', 'pulls strongly home'], ['Major 7th', 'major triad + major 7th', 'Cmaj7: C–E–G–B', 'soft, dreamy'], ['Minor 7th', 'minor triad + minor 7th', 'Dm7: D–F–A–C', 'mellow']] },
      { kb: { from: 55, to: 72, marks: mark([55, 59, 62, 65], ['G', 'B', 'D', 'F']) }, cap: 'G7, the dominant 7th: chord V in C with an added F.', play: together([55, 59, 62, 65]) },
      { kb: { from: 55, to: 72, marks: mark([60, 64, 67, 71], ['C', 'E', 'G', 'B']) }, cap: 'Cmaj7.', play: together([60, 64, 67, 71]) },
      { p: 'In a major key the seventh chords are: Imaj7, ii7, iii7, IVmaj7, V7, vi7 and viiø7. The most common jazz progression is the <b>ii–V–I</b>: in C, <b>Dm7 – G7 – Cmaj7</b>.' },
      { cap: 'Listen: Dm7 – G7 – Cmaj7.', play: [[50, 60, 65, 69], [55, 59, 65, 67], [48, 59, 64, 67]] },
    ],
    q: [
      (rnd) => {
        const root = pick(['C', 'D', 'F', 'G', 'A', 'Bb', 'Eb', 'E'], rnd);
        const kind = pick(['dom7', 'maj7', 'min7'], rnd);
        const ans = chord(root, kind);
        if (!ans.every(plain)) return null;
        const sym = (k) => `${keyLabel(root)}${SEVENTHS[k].sym}`;
        const wrong = [...['dom7', 'maj7', 'min7'].filter((k) => k !== kind).map((k) => chord(root, k)), [...chord(root, 'major'), up(note(root), 6, 'M')]].filter((c) => c.every(plain)).map(spell);
        return { key: 's7:spell', prompt: `Which notes make ${sym(kind)}?`, choices: choicesWith(spell(ans), wrong, rnd), answer: spell(ans), why: `${sym(kind)} is a ${SEVENTHS[kind].name}: ${spell(ans)}.`, notes: together(upwards(ans, 3)) };
      },
      (rnd) => {
        const root = pick(['C', 'D', 'F', 'G', 'A', 'Bb', 'Eb'], rnd);
        const kind = pick(['dom7', 'maj7', 'min7'], rnd);
        const notes = chord(root, kind);
        if (!notes.every(plain)) return null;
        const sym = (k) => `${keyLabel(root)}${SEVENTHS[k].sym}`;
        return { key: 's7:name', prompt: `${spell(notes)} is…`, choices: ['dom7', 'maj7', 'min7'].map(sym), answer: sym(kind), why: `${kind === 'min7' ? 'Minor' : 'Major'} triad with a ${kind === 'maj7' ? 'major' : 'minor'} 7th on top: ${sym(kind)} (${SEVENTHS[kind].name}).`, notes: together(upwards(notes, 3)) };
      },
      (rnd) => {
        const keys = ['C', 'F', 'G', 'Bb', 'D', 'Eb'];
        const k = pick(keys, rnd);
        const prog = (key) => {
          const sc = majorScale(key);
          return `${nm(sc[1])}m7 – ${nm(sc[4])}7 – ${keyLabel(key)}maj7`;
        };
        const sc = majorScale(k);
        const ans = prog(k);
        const wrong = [...keys.filter((x) => x !== k).map(prog), `${nm(sc[1])}7 – ${nm(sc[4])}m7 – ${keyLabel(k)}maj7`, `${nm(sc[3])}maj7 – ${nm(sc[4])}7 – ${keyLabel(k)}maj7`];
        return { key: 's7:251', prompt: `What is the ii–V–I in ${keyLabel(k)} major?`, choices: choicesWith(ans, wrong, rnd), answer: ans, why: `Notes 2, 5 and 1 of ${keyLabel(k)} major are ${nm(sc[1])}, ${nm(sc[4])} and ${keyLabel(k)}: minor 7th, dominant 7th, major 7th.` };
      },
    ],
  },
  {
    id: 'cadences', title: 'Cadences', sub: 'How a phrase ends',
    lesson: [
      { p: 'A <b>cadence</b> is the pair of chords at the end of a phrase. It works like punctuation.' },
      { rows: [['Cadence', 'Chords', 'Feels like'], ['Perfect (authentic)', 'V – I', 'a full stop: finished'], ['Plagal', 'IV – I', 'a soft "Amen"'], ['Half (imperfect)', 'ends on V', 'a comma or a question'], ['Deceptive (interrupted)', 'V – vi', 'a surprise: home is expected, but not reached']] },
      { cap: 'Perfect: … V – I.', play: CADENCE_PLAY('perfect') },
      { cap: 'Plagal: … IV – I.', play: CADENCE_PLAY('plagal') },
      { cap: 'Half: … ends on V.', play: CADENCE_PLAY('half') },
      { cap: 'Deceptive: … V – vi.', play: CADENCE_PLAY('deceptive') },
    ],
    q: [
      (rnd) => {
        const facts = [['V – I', 'Perfect'], ['IV – I', 'Plagal'], ['I – V (ending on V)', 'Half'], ['V – vi', 'Deceptive']];
        const [chords, ans] = pick(facts, rnd);
        return { key: 'ca:name', prompt: `A phrase ending ${chords} is which cadence?`, choices: ['Perfect', 'Plagal', 'Half', 'Deceptive'], answer: ans, why: 'Perfect V–I, plagal IV–I, half ends on V, deceptive V–vi.' };
      },
      (rnd) => {
        const facts = [['finished, like a full stop', 'Perfect'], ['unfinished, like a comma', 'Half'], ['surprising: home was expected but not reached', 'Deceptive'], ['soft and settled, like an "Amen"', 'Plagal']];
        const [feel, ans] = pick(facts, rnd);
        return { key: 'ca:feel', prompt: `Which cadence sounds ${feel}?`, choices: ['Perfect', 'Plagal', 'Half', 'Deceptive'], answer: ans, why: 'Perfect: full stop. Half: comma. Deceptive: surprise. Plagal: "Amen".' };
      },
      (rnd) => {
        const kind = pick(['perfect', 'plagal', 'half', 'deceptive'], rnd);
        const shift = pick([0, 2, -3, 5], rnd);
        const ans = kind[0].toUpperCase() + kind.slice(1);
        return { key: 'ca:hear', prompt: 'Listen: which cadence ends this phrase?', listen: true, notes: CADENCE_PLAY(kind, shift), choices: ['Perfect', 'Plagal', 'Half', 'Deceptive'], answer: ans, why: { perfect: 'It ended V – I: settled and complete.', plagal: 'It ended IV – I: the soft "Amen" ending.', half: 'It stopped on V: it sounds unfinished.', deceptive: 'V went to vi instead of I: the surprise ending.' }[kind] };
      },
    ],
  },
];

// Four-chord phrases in C (or shifted), bass note plus close chord.
function CADENCE_PLAY(kind, shift = 0) {
  const I = [48, 60, 64, 67];
  const IV = [53, 60, 65, 69];
  const V = [55, 59, 62, 67];
  const vi = [57, 60, 64, 69];
  const ii = [50, 62, 65, 69];
  const seq = { perfect: [I, IV, V, I], plagal: [I, V, IV, I], half: [I, ii, IV, V], deceptive: [I, IV, V, vi] }[kind];
  return seq.map((c) => c.map((m) => m + shift));
}

export const TOPICS = TOPIC_LIST;
export const TOPIC_BY_ID = Object.fromEntries(TOPIC_LIST.map((t) => [t.id, t]));
export const QUESTION_COUNT = 10;
export const DONE_SHARE = 0.8;

// Each question maker always gives the same key; find it once.
const makerKeys = new Map();
function keyOf(maker) {
  if (!makerKeys.has(maker)) {
    let k = null;
    for (let i = 0; i < 50 && !k; i++) { const q = maker(Math.random); if (q) k = q.key; }
    makerKeys.set(maker, k);
  }
  return makerKeys.get(maker);
}
function struggleOf(h) {
  if (!h || !h.length) return 0;
  const l = h.slice(-5);
  return l.reduce((a, x) => a + (1 - x), 0) / l.length;
}

// One question from a topic. Question kinds you struggle with come up more often (at most three
// times as often), and a question never repeats the one before.
export function theoryQuestion(topicId, rnd = Math.random, stats = {}, last = null) {
  const t = TOPIC_BY_ID[topicId];
  const weights = t.q.map((m) => 1 + 2 * struggleOf(stats[keyOf(m)]));
  const total = weights.reduce((a, b) => a + b, 0);
  for (let tries = 0; tries < 50; tries++) {
    let r = rnd() * total;
    let i = 0;
    while (i < weights.length - 1 && (r -= weights[i]) > 0) i++;
    const q = t.q[i](rnd);
    if (!q) continue;
    if (last && q.prompt === last.prompt && q.answer === last.answer) continue;
    return { ...q, topic: topicId };
  }
  for (const m of t.q) { const q = m(rnd); if (q) return { ...q, topic: topicId }; }
  return null;
}

// A mixed review: topics you have tried, weaker ones more often.
export function reviewTopic(progress, rnd = Math.random) {
  const tried = TOPIC_LIST.filter((t) => progress[t.id] && progress[t.id].tries);
  if (!tried.length) return null;
  const w = tried.map((t) => 1 + 2 * (1 - (progress[t.id].best || 0)));
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < tried.length; i++) if ((r -= w[i]) <= 0) return tried[i].id;
  return tried[tried.length - 1].id;
}

// The topic to suggest next: the first one not done yet.
export function nextTopic(progress) {
  const t = TOPIC_LIST.find((x) => !(progress[x.id] && progress[x.id].best >= DONE_SHARE));
  return t ? t.id : null;
}

// Record a finished round of a topic.
export function recordTopic(progress, topicId, right, total, now = Date.now()) {
  const p = progress[topicId] || { best: 0, tries: 0 };
  return { ...progress, [topicId]: { best: Math.max(p.best || 0, right / total), last: now, tries: (p.tries || 0) + 1, lastScore: right / total } };
}
