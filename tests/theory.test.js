import test from 'node:test';
import assert from 'node:assert/strict';
import {
  note, nm, pcOf, up, semitones, majorScale, minorScale, chord, MAJOR_KEYS, MINOR_KEYS,
  TOPICS, theoryQuestion, recordTopic, nextTopic, reviewTopic, keyboardSvg, intervalName,
} from '../js/theory.js';

const names = (list) => list.map(nm).join(' ');

test('scales are spelled with each letter once', () => {
  assert.equal(names(majorScale('C')), 'C D E F G A B');
  assert.equal(names(majorScale('D')), 'D E F♯ G A B C♯');
  assert.equal(names(majorScale('Eb')), 'E♭ F G A♭ B♭ C D');
  assert.equal(names(majorScale('B')), 'B C♯ D♯ E F♯ G♯ A♯');
  assert.equal(names(majorScale('Db')), 'D♭ E♭ F G♭ A♭ B♭ C');
  assert.equal(names(minorScale('A')), 'A B C D E F G');
  assert.equal(names(minorScale('A', true)), 'A B C D E F G♯');
  assert.equal(names(minorScale('C', true)), 'C D E♭ F G A♭ B');
  for (const k of Object.keys(MAJOR_KEYS)) {
    const sc = majorScale(k);
    assert.equal(new Set(sc.map((n) => n.l)).size, 7, k);
    const sharps = sc.filter((n) => n.a > 0).length;
    const flats = sc.filter((n) => n.a < 0).length;
    assert.equal(sharps - flats, MAJOR_KEYS[k], `${k} key signature`);
  }
});

test('intervals and chords', () => {
  assert.equal(nm(up(note('E'), 3, 'M')), 'G♯');
  assert.equal(nm(up(note('F'), 4, 'P')), 'B♭');
  assert.equal(nm(up(note('D'), 7, 'm')), 'C');
  assert.equal(nm(up(note('A'), 6, 'm')), 'F');
  assert.equal(semitones(6, 'M'), 9);
  assert.equal(semitones(5, 'd'), 6);
  assert.equal(names(chord('Bb', 'dom7')), 'B♭ D F A♭');
  assert.equal(names(chord('D', 'min7')), 'D F A C');
  assert.equal(names(chord('C', 'dim')), 'C E♭ G♭');
  assert.equal(names(chord('C', 'aug')), 'C E G♯');
  assert.equal(names(chord('F', 'maj7')), 'F A C E');
  assert.equal(intervalName(4, 'P'), 'Perfect 4th');
  // Relative minors start on note 6 of their major key.
  for (const [m, maj] of Object.entries(MINOR_KEYS)) assert.equal(pcOf(majorScale(maj)[5]), pcOf(note(m)), m);
});

test('every topic has a lesson and questions whose answer is among distinct choices', () => {
  assert.equal(TOPICS.length, 12);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const t of TOPICS) {
    assert.ok(t.lesson.length >= 3, t.id);
    const kinds = new Set();
    let last = null;
    for (let i = 0; i < 300; i++) {
      const q = theoryQuestion(t.id, rnd, {}, last);
      assert.ok(q, t.id);
      kinds.add(q.key);
      assert.ok(q.choices.includes(q.answer), `${t.id}: ${q.prompt} -> ${q.answer} not in ${q.choices}`);
      assert.equal(new Set(q.choices).size, q.choices.length, `${t.id}: duplicate choices in ${q.prompt}`);
      assert.ok(q.choices.length >= 2 && q.why, `${t.id}: ${q.prompt}`);
      assert.ok(!(last && q.prompt === last.prompt && q.answer === last.answer), 'never the same question twice in a row');
      assert.ok(!/[𝄪𝄫]|♯♯|♭♭|E♯|B♯|F♭|C♭/.test(q.choices.join(' ') + q.prompt + q.answer) || t.id === 'keysig', `${t.id}: rare spelling in ${q.prompt} ${q.choices}`);
      last = q;
    }
    assert.equal(kinds.size, t.q.length, `${t.id}: every kind of question comes up`);
  }
});

test('interval and chord questions are musically right', () => {
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const SEMIS = { Minor: { '2nd': 1, '3rd': 3, '6th': 8, '7th': 10 }, Major: { '2nd': 2, '3rd': 4, '6th': 9, '7th': 11 }, Perfect: { '4th': 5, '5th': 7 } };
  const parse = (s) => note(s.replace('♯', '#').replace('♭', 'b'));
  for (let i = 0; i < 400; i++) {
    const q = theoryQuestion('intervals', rnd);
    if (q.key !== 'iv:name' || q.answer === 'Octave') continue;
    const [a, b] = q.prompt.replace(' is a…', '').split(' up to ');
    const [qual, num] = q.answer.split(' ');
    assert.equal(((pcOf(parse(b)) - pcOf(parse(a))) % 12 + 12) % 12, SEMIS[qual][num], q.prompt);
  }
  for (let i = 0; i < 400; i++) {
    const q = theoryQuestion('triads', rnd);
    if (q.key !== 'tr:name') continue;
    const notes = q.prompt.replace(' is…', '').split('–').map(parse);
    const steps = [pcOf(notes[1]) - pcOf(notes[0]), pcOf(notes[2]) - pcOf(notes[1])].map((x) => (x + 12) % 12);
    const kind = q.answer.split(' ')[1];
    assert.deepEqual(steps, { major: [4, 3], minor: [3, 4], diminished: [3, 3], augmented: [4, 4] }[kind], q.prompt);
  }
});

test('topic progress, next topic and mixed review', () => {
  let p = {};
  assert.equal(nextTopic(p), 'keyboard');
  assert.equal(reviewTopic(p), null);
  p = recordTopic(p, 'keyboard', 7, 10);
  assert.equal(nextTopic(p), 'keyboard');
  p = recordTopic(p, 'keyboard', 9, 10);
  p = recordTopic(p, 'keyboard', 6, 10);
  assert.equal(p.keyboard.best, 0.9);
  assert.equal(p.keyboard.tries, 3);
  assert.equal(nextTopic(p), 'steps');
  p = recordTopic(p, 'rhythm', 3, 10);
  const counts = {};
  for (let i = 0; i < 2000; i++) { const t = reviewTopic(p); counts[t] = (counts[t] || 0) + 1; }
  assert.deepEqual(Object.keys(counts).sort(), ['keyboard', 'rhythm']);
  assert.ok(counts.rhythm > counts.keyboard, 'weaker topics come up more often');
});

test('the keyboard picture marks the right keys', () => {
  const svg = keyboardSvg({ from: 60, to: 71, marks: { 60: 'C', 61: '' } });
  assert.equal((svg.match(/class="w/g) || []).length, 7);
  assert.equal((svg.match(/class="b/g) || []).length, 5);
  assert.equal((svg.match(/ on"/g) || []).length, 2);
  assert.ok(svg.includes('>C</text>'));
});
