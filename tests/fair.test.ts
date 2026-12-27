import { describe, expect, it } from 'vitest';
import { buildExercise, type Known } from '../src/app/exercise';
import { DEFAULTS } from '../src/app/settings';
import { LIBRARY } from '../src/data/library';
import { blankWord } from '../src/data/repo';
import { mulberry32 } from '../src/domain/distractors';
import { alsoRight, glosses, sameMeaning, twinNote } from '../src/domain/fair';
import { SENTENCES, SLOT_FILLERS, sentencesFor, slotOf } from '../src/domain/sentences';
import type { Skill, Word, WordKind } from '../src/domain/types';

const own = (text: string, reading: string, meaning: string, kind: WordKind = 'noun', more: Partial<Word> = {}): Word => ({ ...blankWord({ text, reading, meaning, kind, source: 'user', ...more }, 1), id: text });
const STARTER: Word[] = LIBRARY.map((l) => ({ ...blankWord({ ...l, source: 'library' }, 1), id: l.id }));
const ie = own('家', 'いえ', 'house, home'), uchi = own('うち', 'うち', 'house, home');
const wear = own('着る', 'きる', 'to wear', 'verb'), cut = own('切る', 'きる', 'to cut', 'verb');
const eat = own('食べる', 'たべる', 'to eat', 'verb');
const words = [ie, uchi, wear, cut, eat, ...STARTER];
const known: Known = { met: new Set(words.map((w) => w.id)), readingKnown: new Set(), katakanaDone: true };
const ask = (w: Word, skill: Skill, seed: number, list = words) => buildExercise(w, skill, list, DEFAULTS, mulberry32(seed), known);
const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

describe('two words that are both right', () => {
  it('meanings are compared piece by piece, without "to", articles and notes', () => {
    expect([...glosses('To eat (a meal); dine')]).toEqual(['eat', 'dine']);
    expect(sameMeaning({ meaning: 'house, home' }, { meaning: 'home' })).toBe(true);
    expect(sameMeaning({ meaning: 'to read' }, { meaning: 'read' })).toBe(true);
    expect(sameMeaning({ meaning: 'house' }, { meaning: 'housework' })).toBe(false);
    expect(sameMeaning({ meaning: 'къща' }, { meaning: 'котка' })).toBe(false); // meanings typed in another alphabet still differ
    expect(sameMeaning({ meaning: 'къща' }, { meaning: 'Къща' })).toBe(true);
  });
  it('are never offered against each other', () => {
    for (const s of SEEDS) {
      expect(ask(ie, 'recall', s).options, 'recall').not.toContain('うち');
      expect(ask(ie, 'recognition', s).options.filter((o) => sameMeaning({ meaning: o }, ie)), 'recognition').toHaveLength(1);
      expect(ask(wear, 'listening', s).options, 'listening: 切る sounds the same').not.toContain('to cut');
      expect(ask(wear, 'sound', s).options, 'sound').not.toContain('切る');
    }
  });
  it('still leaves four options', () => {
    for (const skill of ['recall', 'recognition', 'listening', 'sound'] as const) for (const w of [ie, wear]) expect(ask(w, skill, 5).options).toHaveLength(4);
  });
  it('alsoRight looks at what the question gives away', () => {
    expect(alsoRight(wear, cut, 'recall')).toBe(false);     // the English tells them apart
    expect(alsoRight(wear, cut, 'listening')).toBe(true);   // the ear cannot
    expect(alsoRight(ie, uchi, 'sound')).toBe(false);       // sounds different, so it is a fair wrong option
  });
});

describe('typing the other right word', () => {
  it('a word with the same meaning gets a hint, not a miss', () => {
    expect(twinNote(ie, 'spelling', 'うち', words)).toMatch(/うち is right too/);
    expect(twinNote(ie, 'spelling', 'ねこ', words)).toBeNull();
    expect(twinNote(ie, 'spelling', 'うち', [ie, { ...uchi, deletedAt: 5 }])).toBeNull();
  });
  it('the polite form of the right verb gets a hint, both ways round', () => {
    expect(twinNote(eat, 'spelling', '食べます', words)).toMatch(/dictionary form/);
    expect(twinNote(eat, 'spelling', 'たべます', words)).toMatch(/dictionary form/);
    expect(twinNote(own('帰る', 'かえる', 'to go home', 'verb'), 'spelling', '帰ます', words)).not.toContain('帰ます'); // not a real form: never called one
    expect(twinNote(STARTER.find((w) => w.text === '読みます')!, 'spelling', '読む', words)).toMatch(/polite form/);
    expect(twinNote(eat, 'spelling', '飲みます', words)).toBeNull();
  });
  it('dictation: a word that sounds the same gets a hint, a different one does not', () => {
    expect(twinNote(wear, 'dictation', '切る', words)).toMatch(/sounds the same.*to wear/);
    expect(twinNote(ie, 'dictation', 'うち', words)).toBeNull();
    expect(twinNote(wear, 'spelling', '切る', words)).toBeNull(); // the English was there to read
  });
  it('only for typed spelling and dictation', () => {
    expect(twinNote(ie, 'reading', 'うち', words)).toBeNull();
    expect(twinNote(ie, 'spelling', ' ', words)).toBeNull();
  });
});

describe('fill the gap: every option is the same kind of word', () => {
  it('slots use the type of a looked-up word, the topic of a starter word, then the ending', () => {
    const slot = (text: string, kind: WordKind = 'word', topic: string | null = null, meaning = '') => slotOf({ text, kind, topic, meaning });
    expect([slot('食べる', 'verb'), slot('食べます', 'verb'), slot('読みます', 'word', 'Verbs')]).toEqual(['verb-plain', 'verb-polite', 'verb-polite']);
    expect([slot('高い', 'adjective'), slot('有名', 'adjective'), slot('きれい', 'adjective'), slot('静か', 'word', 'Adjectives'), slot('赤い', 'word', 'Colors')]).toEqual(['adj-i', 'adj-na', 'adj-na', 'adj-na', 'adj-i']);
    expect([slot('猫', 'noun'), slot('いつも'), slot('とても', 'word', 'Grammar'), slot('こんにちは', 'word', 'Greetings')]).toEqual(['noun', 'adverb', 'adverb', 'other']);
    expect([slot('今', 'word', 'Time'), slot('二時', 'word', 'Time'), slot('一時半', 'word', 'Time')]).toEqual(['when', 'clock', 'clock']);
    expect([slot('走る', 'word', null, 'to run'), slot('楽しい'), slot('水')]).toEqual(['verb-plain', 'adj-i', 'noun']);
  });
  const verb = { ...eat, examples: [{ ja: '何か食べるものがありますか。', en: 'Is there anything to eat?' }] };
  it('an own verb is asked among verbs, even when the notebook has almost none', () => {
    for (const list of [[verb, ie, uchi], [verb, wear, cut, ...STARTER]]) for (const s of SEEDS) {
      const ex = ask(verb, 'gap', s, list);
      expect(ex.type).toBe('gap-mc'); expect(ex.options).toHaveLength(4); expect(ex.options).toContain('食べる');
      for (const o of ex.options) expect(slotOf(list.find((w) => w.text === o) ?? { text: o, topic: null, kind: 'verb' }), o).toBe('verb-plain');
    }
  });
  it('every starter word with a sentence gets four options of its own kind', () => {
    const fillers = new Map(Object.entries(SLOT_FILLERS).flatMap(([slot, l]) => l!.map(([t]) => [t, slot] as const)));
    for (const w of STARTER.filter((x) => sentencesFor(x).length)) for (const s of [1, 2, 3]) {
      const ex = ask(w, 'gap', s, STARTER);
      expect(ex.options, w.text).toHaveLength(4);
      for (const o of ex.options) { const x = STARTER.find((y) => y.text === o); expect(x ? slotOf(x) : fillers.get(o), `${w.text}: ${o}`).toBe(slotOf(w)); }
    }
  });
  it('the fillers are of the kind they stand for, with kana readings, and show help under kanji', () => {
    const kind = (slot: string): WordKind => (slot.startsWith('verb') ? 'verb' : slot.startsWith('adj') ? 'adjective' : 'word');
    for (const [slot, list] of Object.entries(SLOT_FILLERS)) for (const [text, reading, meaning] of list!) {
      expect(slotOf({ text, kind: kind(slot), topic: slot === 'clock' || slot === 'when' ? 'Time' : slot === 'adverb' ? 'Frequency' : null, meaning }), text).toBe(slot);
      expect(reading, text).toMatch(/^[\u3041-\u309f]+$/);
    }
    const ex = ask(verb, 'gap', 4, [verb, ie, uchi]);
    const filler = ex.options.find((o) => o !== '食べる')!;
    expect(ex.optionHelp[filler]).toMatch(/^[\u3041-\u309f]+$/);
  });
  it('sentences with a noun phrase are translated as one', () => {
    for (const ja of ['ベトナム人の友達です。', 'イギリス人の友達です。', '明るい友達です。']) expect(SENTENCES.find((s) => s.ja === ja)!.en).toMatch(/^This is my .* friend\.$/);
  });
});
