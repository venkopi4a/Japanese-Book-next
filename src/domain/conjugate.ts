/**
 * How Japanese verbs and adjectives change their ending: 食べる → 食べます, 食べません, 食べました …
 * The dictionary (src/data/dictionary.json) says which class a word belongs to; the written form alone does not
 * (帰る is godan, 変える is ichidan). Everything works on the written form and on the kana reading alike, because only the
 * end of the word changes; 来る is the one word whose kanji hides a changing sound (くる, きます, こない).
 */
export type WordClass = 'godan' | 'ichidan' | 'suru' | 'kuru' | 'i-adjective';
export type Form = 'masu' | 'masen' | 'mashita' | 'masendeshita' | 'mashou' | 'te' | 'ta' | 'nai' | 'nakatta' | 'tai';

/** What each form is called, in plain words. */
export const FORM_NAME: Record<Form, string> = {
  masu: 'polite form', masen: 'polite “not” form', mashita: 'polite past', masendeshita: 'polite “did not” form', mashou: '“let’s” form',
  te: 'て-form', ta: 'past form', nai: '“not” form', nakatta: '“did not” form', tai: '“want to” form',
};

/** The godan endings in the い, あ and た/て rows. */
const GODAN: Record<string, [i: string, a: string, te: string, ta: string]> = {
  う: ['い', 'わ', 'って', 'った'], つ: ['ち', 'た', 'って', 'った'], る: ['り', 'ら', 'って', 'った'],
  く: ['き', 'か', 'いて', 'いた'], ぐ: ['ぎ', 'が', 'いで', 'いだ'], す: ['し', 'さ', 'して', 'した'],
  ぬ: ['に', 'な', 'んで', 'んだ'], ぶ: ['び', 'ば', 'んで', 'んだ'], む: ['み', 'ま', 'んで', 'んだ'],
};
/** Polite verbs whose ます-stem ends in い, not り: くださる → くださいます. */
const ARU = /(くださ|下さ|なさ|いらっしゃ|おっしゃ|仰|仰っしゃ|仰しゃ|ござ|御座)る$/;
/** いい compounds change like よい (かっこいい → かっこよくない); かわいい does not. */
const II = /(^|かっこ|カッコ|格好|気持ち|きもち|ちょうど|丁度|頭が|あたまが|仲が|なかが|仲|なか)いい$/;

const forms = (iStem: string, naiStem: string, te: string, ta: string): Record<Form, string> => ({
  masu: iStem + 'ます', masen: iStem + 'ません', mashita: iStem + 'ました', masendeshita: iStem + 'ませんでした', mashou: iStem + 'ましょう',
  te, ta, nai: naiStem + 'ない', nakatta: naiStem + 'なかった', tai: iStem + 'たい',
});

/** Every form of a verb in its dictionary form, or null when it does not end the way its class says it must. */
export function verbForms(word: string, cls: WordClass): Record<Form, string> | null {
  const stem = word.slice(0, -1), end = word.slice(-1);
  if (cls === 'ichidan') return end === 'る' && stem ? forms(stem, stem, stem + 'て', stem + 'た') : null;
  if (cls === 'suru') return word.endsWith('する') ? forms(word.slice(0, -2) + 'し', word.slice(0, -2) + 'し', word.slice(0, -2) + 'して', word.slice(0, -2) + 'した') : null;
  if (cls === 'kuru') {
    if (word.endsWith('来る')) return forms(stem, stem, stem + 'て', stem + 'た');
    if (!word.endsWith('くる')) return null;
    const head = word.slice(0, -2);
    return forms(head + 'き', head + 'こ', head + 'きて', head + 'きた');
  }
  const row = GODAN[end];
  if (cls !== 'godan' || !row || !stem) return null;
  if (ARU.test(word)) return forms(stem + 'い', stem + 'ら', stem + 'って', stem + 'った');
  if (word === 'ある' || word === '有る' || word === '在る') return { ...forms(stem + 'り', '', stem + 'って', stem + 'った') };
  if (/(行く|^いく)$/.test(word)) return forms(stem + 'き', stem + 'か', stem + 'って', stem + 'った');   // 行って, not 行いて
  if (/(問う|請う|乞う)$/.test(word)) return forms(stem + 'い', stem + 'わ', stem + 'うて', stem + 'うた');
  return forms(stem + row[0], stem + row[1], stem + row[2], stem + row[3]);
}

/** The everyday forms of an い-adjective: 高い → 高くない, 高かった, 高くなかった, 高くて. */
export function adjectiveForms(word: string): Pick<Record<Form, string>, 'nai' | 'ta' | 'nakatta' | 'te'> | null {
  if (!word.endsWith('い') || word.length < 2) return null;
  const stem = word.endsWith('良い') ? word.slice(0, -1) : II.test(word) ? word.slice(0, -2) + 'よ' : word.slice(0, -1);
  return { nai: stem + 'くない', ta: stem + 'かった', nakatta: stem + 'くなかった', te: stem + 'くて' };
}

/**
 * The polite forms a verb could have when its class is not known. る-verbs give two candidates (帰る: 帰ます / 帰ります);
 * good enough to recognise that someone typed the polite form of a word they know, never shown as an answer.
 */
export function politeCandidates(word: string): string[] {
  const out = new Set<string>();
  for (const cls of ['suru', 'kuru', 'godan', 'ichidan'] as const) { const f = verbForms(word, cls); if (f) out.add(f.masu); }
  return [...out];
}
