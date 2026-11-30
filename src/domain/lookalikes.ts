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
