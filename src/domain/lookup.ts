import { toHiragana, toRomaji } from 'wanakana';
import { adjectiveForms, FORM_NAME, verbForms, type Form, type WordClass } from './conjugate';
import { EVERYDAY } from './everyday';
import type { WordKind } from './types';

/**
 * One dictionary entry: [written form, reading, part of speech, commonness rank (0 = most common), senses (each a list of
 * English glosses), marks]. Marks: g/i/s/k = how it changes (see `classOf`), c = one of about 10,000 basic words.
 */
export type DictEntry = [string, string, string, number, string[][], string?];

export interface Match {
  text: string; reading: string; meaning: string; pos: string; kind: WordKind; rank: number;
  /** The query was a changed form of this word ("tabemasu" for 食べる): the form as written, and what it is called. */
  form?: { text: string; name: string };
  /** The polite form of a verb: the one Duolingo teaches first. */
  polite?: { text: string; reading: string };
}
interface Hit { e: number; s: number; g: number; v: boolean }
interface FormHit { e: number; text: string; form: Form }
export interface DictIndex { entries: DictEntry[]; whole: Map<string, Hit[]>; token: Map<string, Hit[]>; sounds?: Sound[]; forms?: Map<string, FormHit[]> }
/** How an entry sounds in romaji: exactly as Hepburn spells it, and with spelling variants folded together (see `loose`). */
interface Sound { e: number; strict: string; loose: string }

/** Lower-case, drop "(...)" notes and a leading to/a/an/the, so "to eat" and "eat" and "a cat (domestic)" all line up. */
export const norm = (s: string) => {
  let t = s.toLowerCase();
  for (let prev = ''; prev !== t;) { prev = t; t = t.replace(/\([^()]*\)/g, ' '); }   // nested notes too: "dog (Canis (lupus) familiaris)"
  return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9' -]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(to|a|an|the) (?=\S)/, '');
};

const push = (m: Map<string, Hit[]>, k: string, h: Hit) => { const a = m.get(k); a ? a.push(h) : m.set(k, [h]); };

export function buildIndex(entries: DictEntry[]): DictIndex {
  const whole = new Map<string, Hit[]>(), token = new Map<string, Hit[]>();
  entries.forEach((en, e) => en[4].forEach((glosses, s) => glosses.forEach((raw, g) => {
    const n = norm(raw);
    if (!n) return;
    const h = { e, s, g, v: /^to /i.test(raw.trim()) };
    push(whole, n, h);
    for (const t of new Set(n.split(' '))) if (t.length > 1) push(token, t, h);
  })));
  return { entries, whole, token };
}

export function kindOf(pos: string): WordKind {
  switch (pos) {
    case 'verb': return 'verb';
    case 'i-adjective': case 'na-adjective': return 'adjective';
    case 'noun': return 'noun';
    case 'particle': return 'particle';
    case 'expression': case 'interjection': return 'expression';
    default: return 'word';
  }
}

/** A gloss without its "(...)" notes: "cat (esp. the domestic cat, Felis catus)" becomes "cat". */
const clean = (g: string) => {
  let t = g;
  for (let prev = ''; prev !== t;) { prev = t; t = t.replace(/\s*\([^()]*\)/g, ''); }
  t = t.replace(/\s+/g, ' ').trim();
  return t || g.trim();
};

/** The meaning to show and save: the glosses of the sense that matched, notes removed, at most three. Short on purpose; the person can edit it later. */
export function meaningOf(senses: string[][], first = 0): string {
  const out: string[] = [];
  for (const g of (senses[first] ?? senses[0] ?? []).map(clean)) if (g && !out.some((o) => o.toLowerCase() === g.toLowerCase())) out.push(g);
  return out.slice(0, 3).join(', ');
}

/** Typed romaji, tidied: lower case, macrons spelled out (ō -> ou), no spaces, apostrophes or hyphens. */
export const strictRomaji = (s: string) =>
  s.toLowerCase().replace(/ā/g, 'aa').replace(/ī/g, 'ii').replace(/ū/g, 'uu').replace(/ē/g, 'ee').replace(/ō/g, 'ou').replace(/[^a-z]/g, '');

/**
 * Folds the ways people spell the same Japanese sound, so "ookii", "ōkii", "ohkii" are not needed one by one:
 * long vowels collapse (ou, oo -> o), Hepburn and Nihon-shiki meet (shi/si, chi/ti, tsu/tu, fu/hu, ji/zi, sha/sya), wo -> o.
 */
export const loose = (romaji: string) =>
  strictRomaji(romaji)
    .replace(/shi/g, 'si').replace(/sh([aueo])/g, 'sy$1').replace(/chi/g, 'ti').replace(/ch([aueo])/g, 'ty$1')
    .replace(/tsu/g, 'tu').replace(/fu/g, 'hu').replace(/ji/g, 'zi').replace(/j([aueo])/g, 'zy$1').replace(/wo/g, 'o')
    .replace(/ou|oo/g, 'o').replace(/uu/g, 'u').replace(/aa/g, 'a').replace(/ii/g, 'i').replace(/ee|ei/g, 'e');

/** Builds the romaji spellings and the verb forms ahead of the first search, so typing never stalls. */
export const warmUp = (ix: DictIndex) => { soundsOf(ix); formsOf(ix); };

/** How an entry changes its ending, or null when it does not (or is a noun that takes する). */
export function classOf(en: DictEntry): WordClass | null {
  if (en[2] === 'i-adjective') return 'i-adjective';
  if (en[2] !== 'verb') return null;
  const m = en[5] ?? '';
  return m.includes('i') ? 'ichidan' : m.includes('g') ? 'godan' : m.includes('s') ? 'suru' : m.includes('k') ? 'kuru' : null;
}

/** Every form of every verb and い-adjective, by its written form and by its reading: 食べます and たべます both lead to 食べる. */
function formsOf(ix: DictIndex): Map<string, FormHit[]> {
  if (ix.forms) return ix.forms;
  const out = new Map<string, FormHit[]>();
  ix.entries.forEach((en, e) => {
    const cls = classOf(en);
    if (!cls) return;
    const all = (w: string) => (cls === 'i-adjective' ? adjectiveForms(w) : verbForms(w, cls)) as Partial<Record<Form, string>> | null;
    const text = all(en[0]), reading = all(en[1]);
    if (!text || !reading) return;
    for (const form of Object.keys(text) as Form[]) for (const k of new Set([text[form]!, reading[form]!])) {
      const hit = { e, text: text[form]!, form }, a = out.get(k);
      a ? a.push(hit) : out.set(k, [hit]);
    }
  });
  return (ix.forms = out);
}

/** 勉強します, 勉強する …: a noun with する. The noun is what the dictionary holds. */
const SURU = /^(.{2,}?)(?:を)?(する|します|しません|しました|しませんでした|しましょう|して|した|しない|しなかった|したい)$/;
const DESU = /^(.{2,}?)(です|でした|だ)$/;

function soundsOf(ix: DictIndex): Sound[] {
  if (ix.sounds) return ix.sounds;
  const out: Sound[] = [];
  ix.entries.forEach((en, e) => {
    const readings = [en[1]];
    // "konnichiwa" is spelled こんにちは: the particle は, へ at the end of a word sounds like わ, え
    if (/[はへ]$/.test(en[1]) && en[1].length > 2) readings.push(en[1].slice(0, -1) + (en[1].endsWith('は') ? 'わ' : 'え'));
    for (const r of readings) { const strict = strictRomaji(toRomaji(r)); if (strict) out.push({ e, strict, loose: loose(strict) }); }
  });
  return (ix.sounds = out);
}

const JA = /[\u3040-\u30ff\u3400-\u9fff]/;
const WEAK_POS = new Set(['suffix', 'prefix', 'counter']);
const KATAKANA_ONLY = /^[ァ-ヶー]+$/;

const politeOf = (text: string, reading: string, cls: WordClass | null): Match['polite'] => {
  const t = cls && verbForms(text, cls)?.masu, r = cls && verbForms(reading, cls)?.masu;
  return t && r ? { text: t, reading: r } : undefined;
};

/** The hand-written first answers for this query (see everyday.ts). */
const everyday = (q: string): Match[] => {
  const key = (/^to /i.test(q) ? 'to ' : '') + norm(q);
  return (EVERYDAY[key] ?? []).map(([text, reading, meaning, pos]) => ({ text, reading, meaning, pos, kind: kindOf(pos), rank: 0 }));
};

/**
 * Finds Japanese words for an English query and ranks them by a score (lower is better). The score is the log of the word's
 * commonness rank plus penalties: the English only starts or ends with the query ("railway station") or merely contains it,
 * it is a later gloss or a minor sense, the word is a suffix/prefix/counter, a loanword (アップル is the company; りんご the fruit),
 * or the query was "to eat" and the word is not a verb. Basic words get a head start. The weights were chosen by trying
 * them on about 390 everyday words (tests/lookup-everyday.test.ts keeps the result).
 * A Japanese query (kana, kanji or romaji) matches forms and readings that start with it, and changed forms: "tabemasu",
 * 食べました and "takakunai" find 食べる and 高い, "benkyou shimasu" finds 勉強.
 */
export function lookup(ix: DictIndex, query: string, limit = 8): Match[] {
  const q = query.trim();
  const byHand = everyday(q);
  if (q.length < 2 && !JA.test(q)) return byHand;
  const best = new Map<number, { score: number; first: number; form?: Match['form'] }>();
  const offer = (e: number, base: number, s: number, g: number, verbOk = true, form?: Match['form']) => {
    const en = ix.entries[e]!;
    const score = 100 * Math.log(en[3] + 1000) + base + Math.min(s, 4) * 180 + Math.min(g, 3) * 120 + (WEAK_POS.has(en[2]) ? 500 : 0) + (verbOk ? 0 : 250)
      - (en[5]?.includes('c') ? 120 : 0) + (KATAKANA_ONLY.test(en[0]) ? 60 : 0);
    const cur = best.get(e);
    if (!cur || score < cur.score) best.set(e, { score, first: s, ...(form ? { form } : {}) });
  };
  /** Changed forms: the query, in kana or kanji, is 食べます, 高くない, 勉強します or 元気です. */
  const offerForms = (ja: string, base: number) => {
    for (const h of formsOf(ix).get(ja) ?? []) offer(h.e, base, 0, 0, true, { text: h.text, name: FORM_NAME[h.form] });
    const noun = SURU.exec(ja)?.[1], plain = DESU.exec(ja)?.[1];
    if (noun) ix.entries.forEach((en, e) => { if ((en[0] === noun || en[1] === noun) && en[2] === 'noun' && en[5]?.includes('s')) offer(e, base, 0, 0, true, { text: `${en[0]}${ja.slice(noun.length).replace(/^を/, '')}`, name: 'する form' }); });
    if (plain) ix.entries.forEach((en, e) => { if (en[0] === plain || en[1] === plain) offer(e, base, 0, 0); });
  };
  if (JA.test(q)) {
    ix.entries.forEach((en, e) => { if (en[0] === q || en[1] === q) offer(e, 0, 0, 0); else if (en[0].startsWith(q) || en[1].startsWith(q)) offer(e, 250, 0, 0); });
    offerForms(q.replace(/[\s。、]/g, ''), 60);
  } else {
    const n = norm(q);
    if (!n) return [];
    const wantVerb = /^to /i.test(q);
    for (const h of ix.whole.get(n) ?? []) offer(h.e, 0, h.s, h.g, !wantVerb || h.v);
    const words = n.split(' ').filter((w) => w.length > 1);
    if (words.length) {
      // candidates share the rarest word of the query; keep the ones whose gloss has every word
      const rarest = words.map((w) => ix.token.get(w) ?? []).sort((a, b) => a.length - b.length)[0]!;
      for (const h of rarest) {
        const gl = norm(ix.entries[h.e]![4][h.s]![h.g]!);
        if (gl === n) continue;
        const toks = new Set(gl.split(' '));
        if (!words.every((w) => toks.has(w))) continue;
        offer(h.e, gl.startsWith(n + ' ') || gl.endsWith(' ' + n) ? 200 : 450, h.s, h.g, !wantVerb || h.v);
      }
    }
    // the same letters may be Japanese in romaji ("neko", "arigatou"): match readings. English matches win ties.
    const typed = strictRomaji(q), typedLoose = loose(q);
    if (/^[a-zāīūēō' -]+$/i.test(q) && typed.length >= 2) {
      for (const so of soundsOf(ix)) {
        if (so.strict === typed) offer(so.e, 150, 0, 0);
        else if (so.loose === typedLoose) offer(so.e, 210, 0, 0);
        else if (typedLoose.length >= 3 && so.loose.startsWith(typedLoose)) offer(so.e, 500, 0, 0);
      }
      // "kite" is a kite before it is 着て: a changed form gives way when the letters are an English word
      const kana = toHiragana(typed);
      if (/^[\u3041-\u3096ー]+$/.test(kana)) offerForms(kana, ix.whole.has(n) ? 700 : 150);
    }
  }
  const found = [...best.entries()]
    .sort(([, a], [, b]) => a.score - b.score)
    .slice(0, limit)
    .map(([e, b]): Match => {
      const [text, reading, pos, rank, senses] = ix.entries[e]!;
      return { text, reading, pos, kind: kindOf(pos), rank, meaning: meaningOf(senses, b.first), ...(b.form ? { form: b.form } : {}), polite: politeOf(text, reading, classOf(ix.entries[e]!)) };
    });
  if (!byHand.length) return found;
  // the hand-written answers go first; the same word found again below them is dropped
  const top = byHand.map((m) => { const same = found.find((f) => f.text === m.text && f.reading === m.reading); return { ...m, rank: same?.rank ?? m.rank, polite: same?.polite ?? politeOf(m.text, m.reading, /する$/.test(m.text) && m.pos === 'verb' ? 'suru' : null) }; });
  return [...top, ...found.filter((f) => !top.some((t) => t.text === f.text && t.reading === f.reading))].slice(0, limit);
}

/** Splits a pasted list into separate words: one per line, or separated by commas, 、 or ・. Duplicates and blanks are dropped; at most 30. */
export function splitList(text: string): string[] {
  const seen = new Set<string>();
  return text.split(/[\n\r,，、;；・]+/).map((s) => s.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter((s) => {
    const k = s.toLowerCase();
    if (!s || seen.has(k)) return false;
    seen.add(k); return true;
  }).slice(0, 30);
}

export interface ListRow { query: string; options: Match[] }
/** Looks up every word of a pasted list: the best few matches each (the first is the one that will be added). */
export const lookupList = (ix: DictIndex, text: string, per = 4): ListRow[] => splitList(text).map((query) => ({ query, options: lookup(ix, query, per) }));
