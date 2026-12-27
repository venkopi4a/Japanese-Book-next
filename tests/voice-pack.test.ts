import { existsSync, readdirSync, statSync } from 'node:fs';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { fillExamples, loadTried, mergeTried } from '../src/app/examples';
import { recordingUrl } from '../src/app/speech';
import { clipName, clipsFor, loadVoicePack } from '../src/app/voicePack';
import pack from '../src/data/tatoeba.json';
import voice from '../src/data/voice.json';
import wordSentences from '../src/data/word-sentences.json';
import type { Repo } from '../src/data/repo';
import { checkedExamples, untouched, type Checked, type PackEntry } from '../src/domain/examplePack';
import type { Word } from '../src/domain/types';

const P = pack as PackEntry[], C = wordSentences as unknown as Checked[], names: string[] = voice.names.match(/.{10}/g) ?? [];
const word = (id: string, text: string, reading: string, meaning: string, x: Partial<Word> = {}) => ({ id, text, reading, meaning, kind: 'word', accepted: [], examples: [], source: 'user', topic: null, unit: null, note: null, createdAt: 1, updatedAt: 1, deletedAt: null, favourite: false, libraryId: null, photoId: null, ...x }) as Word;
const mem = new Map<string, string>();
beforeAll(loadVoicePack);
beforeEach(() => { mem.clear(); (globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) }; });

describe('the voice pack', () => {
  it('names clips the same way as scripts/make-voice.py', () => {
    expect(['だいすき', '絵|え', 'これは雑誌です'].map(clipName)).toEqual(['108341373f', '9ba22f78b0', '87f1c0150d']);
  });
  it('the list and the files are the same, and no file is empty', () => {
    expect(names.length).toBeGreaterThan(5000); expect(new Set(names).size).toBe(names.length);
    const files = readdirSync('public/voice').map((f) => f.replace('.m4a', ''));
    expect(files.length).toBe(names.length); expect(files.filter((f) => !names.includes(f))).toEqual([]);
    expect(files.filter((f) => statSync(`public/voice/${f}.m4a`).size < 1500)).toEqual([]);
  }, 20000);
  it('has the words people add first, in the forms Duolingo uses', () => {
    const missing = ['たべる', 'のむ', 'いく', 'みる', 'たべます', 'のみます', 'いきます', 'たべません', 'のみました', 'がっこう', 'でんしゃ', 'ねこ', 'いぬ', 'おかあさん', 'たかい', 'やすい', 'あした'].filter((t) => !recordingUrl(t));
    expect(missing).toEqual([]);
    expect(recordingUrl('ぜんぜんしらないことば')).toBeNull();
  });
  it('words that sound the same but have another melody have their own clip', () => {
    const [chopsticks, bridge] = [recordingUrl('はし', '箸'), recordingUrl('はし', '橋')];
    expect(chopsticks).toMatch(/voice\/[0-9a-f]{10}\.m4a$/); expect(bridge).toMatch(/voice\//); expect(chopsticks).not.toBe(bridge);
    expect(recordingUrl('はし')).toMatch(/voice\//);
  });
  it('a one-syllable word is said as a word, not as the slow kana', () => {
    expect(recordingUrl('め')).toMatch(/audio\//); expect(recordingUrl('め', '目')).toMatch(/voice\//);
  });
  it('a notebook asks only for what its words need: the words first, then sentences and forms', () => {
    const list = clipsFor([word('a', '食べる', 'たべる', 'to eat', { kind: 'verb' }), word('b', '猫', 'ねこ', 'cat', { deletedAt: 5 }), word('c', '珍紛漢紛', 'ちんぷんかんぷん', 'gibberish')]);
    expect(list[0]).toBe(clipName('たべる')); expect(list).toContain(clipName('たべません')); expect(list).not.toContain(clipName('ねこ')); expect(list.length).toBeLessThan(12);
    for (const n of list) expect(existsSync(`public/voice/${n}.m4a`)).toBe(true);
  });
});

describe('recorded sentences', () => {
  it('every one is in the sentence pack and has its recording', () => {
    expect(C.length).toBeGreaterThan(2000);
    const bad = C.filter(([, , list]) => !list.length || list.some((i) => !P[i] || !recordingUrl(P[i]![0]))).map((c) => c[0]);
    expect(bad).toEqual([]);
  });
  it('a word gets a sentence that is about that word', () => {
    expect(checkedExamples({ text: '橋', reading: 'はし' }, C, P).every((e) => e.ja.includes('橋'))).toBe(true);
    expect(checkedExamples({ text: '食べる', reading: 'たべる' }, C, P)[0]!.ja).toMatch(/食べ/);
    expect(checkedExamples({ text: '橋', reading: 'きょう' }, C, P)).toEqual([]);
  });
  const run = async (words: Word[]) => { const out = new Map<string, Word['examples']>(); await fillExamples({ updateWord: async (id: string, p: Partial<Word>) => { out.set(id, p.examples!); } } as unknown as Repo, words, 'p'); return out; };
  it('come first for a new word, also when it was saved in its polite form', async () => {
    const eat = checkedExamples({ text: '食べる', reading: 'たべる' }, C, P)[0]!.ja;
    const got = await run([word('a', '食べる', 'たべる', 'to eat', { kind: 'verb' }), word('b', '食べます', 'たべます', 'to eat', { kind: 'verb' })]);
    expect(got.get('a')![0]!.ja).toBe(eat); expect(got.get('b')![0]!.ja).toBe(eat); expect(got.get('a')!.length).toBeLessThanOrEqual(2);
  });
  it('go in front of the ones a word got earlier, once, and never touch what the learner wrote', async () => {
    const old = P.filter(([ja]) => ja.includes('食べ')).slice(-2).map(([ja, en]) => ({ ja, en })), mine = [{ ja: 'すしを食べる。', en: 'mine' }];
    mergeTried('p', ['a', 'b', 'c']);
    const words = [word('a', '食べる', 'たべる', 'to eat', { examples: old }), word('b', '食べる', 'たべる', 'to eat', { examples: mine }), word('c', '食べる', 'たべる', 'to eat')];
    const got = await run(words);
    expect(got.get('a')).toHaveLength(3); expect(got.get('a')!.slice(1)).toEqual(old); expect(got.has('b')).toBe(false); expect(got.has('c')).toBe(false); // removed by the learner: stays removed
    expect(loadTried('p').has('v:a')).toBe(true); expect((await run(words)).size).toBe(0);
    expect(untouched({ examples: old }, P)).toBe(true); expect(untouched({ examples: mine }, P)).toBe(false);
  });
});
