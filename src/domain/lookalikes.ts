import { KANA, KANA_BY_ID, kanaOf, type Script } from './kanaCourse';
import type { KanaForm } from './kanaPlan';

/** Kana that learners mix up by sight. Groups, not pairs: ぬ is easily taken for め, ね, れ and わ. */
export const LOOKALIKE_GROUPS: string[][] = [
  ['さ', 'き', 'ち'], ['ぬ', 'め', 'ね', 'れ', 'わ'], ['る', 'ろ'], ['は', 'ほ'], ['ま', 'も'], ['い', 'り'], ['あ', 'お'], ['う', 'ら'], ['こ', 'に'],
  ['シ', 'ツ'], ['ソ', 'ン'], ['ク', 'ケ', 'タ'], ['ウ', 'フ', 'ワ'], ['ア', 'マ'], ['チ', 'テ'], ['コ', 'ユ'], ['ノ', 'メ', 'ヌ'], ['ナ', 'メ'], ['ス', 'ヌ'],
];

/** Every kana that is easily mistaken for this one (same script, never the kana itself). */
export function lookalikesOf(char: string): string[] {
  const out = new Set<string>();
  for (const g of LOOKALIKE_GROUPS) if (g.includes(char)) for (const c of g) if (c !== char) out.add(c);
  return [...out];
}

const TONE_RANK: Record<string, number> = { red: 0, yellow: 1, green: 2 };

/**
 * Look-alike drill: kana you have answered that have a look-alike you have also answered, weakest first.
 * (Hear the sound, choose among the look-alikes.) Returns nothing until there is something worth drilling.
 */
export function lookalikeIds(form: Map<string, KanaForm>, limit = 10, script?: Script): string[] {
  const seen = (id: string) => (form.get(id)?.tone ?? 'none') !== 'none';
  const byChar = new Map(KANA.map((k) => [k.char, k]));
  const pool = script ? kanaOf(script) : KANA;
  return pool
    .filter((k) => seen(k.id) && lookalikesOf(k.char).some((c) => { const m = byChar.get(c); return !!m && m.script === k.script && seen(m.id); }))
    .sort((a, b) => TONE_RANK[form.get(a.id)!.tone]! - TONE_RANK[form.get(b.id)!.tone]!)
    .slice(0, limit)
    .map((k) => KANA_BY_ID.get(k.id)!.id);
}

/** One line per look-alike kana on what tells it apart from its twins (shown after it is mixed up). */
export const TELL_APART: Record<string, string> = {
  さ: 'one line on top; the bottom curve opens to the right, like a “c”',
  き: 'two lines on top',
  ち: 'one line on top; the bottom bulges out to the right, like the bottom of a 5',
  ぬ: 'like め, but ends in a small loop',
  め: 'no loop at the end: the tail just curves away',
  ね: 'straight line on the left, ends in a small loop',
  れ: 'straight line on the left, ends with a tail kicking out to the right',
  わ: 'straight line on the left, ends in a round curve: no loop, no tail',
  る: 'ends in a small loop at the bottom',
  ろ: 'no loop at the bottom: the curve stays open',
  は: 'the right part has one crossbar',
  ほ: 'the right part is closed on top: two bars',
  ま: 'the line through the two bars ends in a loop',
  も: 'no loop: the line hooks up to the right at the bottom',
  い: 'two short strokes about the same height',
  り: 'the right stroke is long and sweeps down',
  あ: 'a slanted line runs down through the middle',
  お: 'a small dot sits at the top right',
  う: 'the body starts right under the dash, curving round',
  ら: 'the body starts with a short line straight down on the left',
  こ: 'just two short lines',
  に: 'like こ with a line down the left side',
  シ: 'the two dots are stacked on the left; the long stroke rises from the bottom up',
  ツ: 'the two dots sit side by side on top; the long stroke falls from the top down',
  ソ: 'the dot is on top; the long stroke falls from the top down',
  ン: 'the dot is on the left; the long stroke rises from the bottom up',
  ク: 'two strokes, nothing inside',
  ケ: 'a line runs across to the right from the middle',
  タ: 'like ク with a small stroke inside',
  ウ: 'a dot on top and a short line on the left under the roof',
  フ: 'one stroke: just the roof bending down',
  ワ: 'a short line on the left under the roof, no dot on top',
  ア: 'the second stroke runs down from the middle',
  マ: 'the second stroke is a small dash to the lower right',
  チ: 'a short slanted stroke on top, then the cross line',
  テ: 'two flat lines on top, nothing slanted',
  コ: 'open on the left',
  ユ: 'open on top; the bottom line runs out past the side',
  ノ: 'one stroke',
  メ: 'two slanting strokes crossing, no flat line',
  ヌ: 'like フ with a short stroke crossing it',
  ナ: 'a flat line crossed by a line bending left',
  ス: 'the second stroke starts at the bend and goes out to the right without crossing',
};

/** After picking `picked` when the answer was `answer`: how to tell them apart, or null if they are not look-alikes. */
export function tellApart(answer: string, picked: string): { answer: string; picked: string } | null {
  if (answer === picked || !lookalikesOf(answer).includes(picked)) return null;
  const a = TELL_APART[answer], p = TELL_APART[picked];
  return a && p ? { answer: a, picked: p } : null;
}
