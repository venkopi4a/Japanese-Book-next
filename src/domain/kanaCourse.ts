import { toKatakana } from './kana';
import { KANA_PICTURE } from './kanaPictures';

/**
 * The kana course: hiragana first, then katakana. Each script has three stages
 * (basic 46, voiced 25, combinations 33), taught one row at a time in the usual あいうえお order.
 * Kana progress uses the normal skill states and attempts, with ids that start with "kana:".
 */
export type Script = 'hiragana' | 'katakana';
export type KanaStage = 'basic' | 'voiced' | 'combo';
export interface KanaChar { id: string; char: string; romaji: string; script: Script; stage: KanaStage; row: string; hint: string; emoji?: string }
export interface KanaRow { id: string; script: Script; stage: KanaStage; label: string; chars: KanaChar[] }

export const KANA_PREFIX = 'kana:';
export const isKanaId = (id: string) => id.startsWith(KANA_PREFIX);

// [row id, characters, romaji] in course order. Blank cells in the chart are not listed.
const BASIC: [string, string, string][] = [
  ['a', 'あいうえお', 'a i u e o'], ['k', 'かきくけこ', 'ka ki ku ke ko'], ['s', 'さしすせそ', 'sa shi su se so'],
  ['t', 'たちつてと', 'ta chi tsu te to'], ['n', 'なにぬねの', 'na ni nu ne no'], ['h', 'はひふへほ', 'ha hi fu he ho'],
  ['m', 'まみむめも', 'ma mi mu me mo'], ['y', 'やゆよ', 'ya yu yo'], ['r', 'らりるれろ', 'ra ri ru re ro'],
  ['w', 'わをん', 'wa wo n'],
];
const VOICED: [string, string, string][] = [
  ['g', 'がぎぐげご', 'ga gi gu ge go'], ['z', 'ざじずぜぞ', 'za ji zu ze zo'], ['d', 'だぢづでど', 'da ji zu de do'],
  ['b', 'ばびぶべぼ', 'ba bi bu be bo'], ['p', 'ぱぴぷぺぽ', 'pa pi pu pe po'],
];
const COMBO: [string, string, string][] = [
  ['ky', 'きゃ きゅ きょ', 'kya kyu kyo'], ['sh', 'しゃ しゅ しょ', 'sha shu sho'], ['ch', 'ちゃ ちゅ ちょ', 'cha chu cho'],
  ['ny', 'にゃ にゅ にょ', 'nya nyu nyo'], ['hy', 'ひゃ ひゅ ひょ', 'hya hyu hyo'], ['my', 'みゃ みゅ みょ', 'mya myu myo'],
  ['ry', 'りゃ りゅ りょ', 'rya ryu ryo'], ['gy', 'ぎゃ ぎゅ ぎょ', 'gya gyu gyo'], ['j', 'じゃ じゅ じょ', 'ja ju jo'],
  ['by', 'びゃ びゅ びょ', 'bya byu byo'], ['py', 'ぴゃ ぴゅ ぴょ', 'pya pyu pyo'],
];

/** Voiced and combined characters get a rule instead of a picture (basic ones: see kanaPictures.ts). */
const VOICED_HINT: Record<string, string> = {
  g: 'The two little marks (゛) turn k into g.', z: 'The two little marks (゛) turn s into z. じ is "ji".',
  d: 'The two little marks (゛) turn t into d. ぢ and づ sound like じ and ず and are rare.', b: 'The two little marks (゛) turn h into b.',
  p: 'The little circle (゜) turns h into p.',
};

function build(script: Script): KanaRow[] {
  const conv = (s: string) => (script === 'katakana' ? toKatakana(s) : s);
  const rows: KanaRow[] = [];
  const add = (stage: KanaStage, list: [string, string, string][]) => {
    for (const [row, chars, roma] of list) {
      const cs = stage === 'combo' ? chars.split(' ') : Array.from(chars);
      const rs = roma.split(' ');
      const id = `${script[0]}-${stage}-${row}`;
      const items = cs.map((c, i): KanaChar => {
        const char = conv(c);
        const pic = stage === 'basic' ? KANA_PICTURE[char] : undefined;
        const hint = stage === 'basic' ? pic?.[1] ?? '' : stage === 'voiced' ? VOICED_HINT[row]! : `${conv(c[0]!)} + small ${conv(c[1]!)} blend into one sound: ${rs[i]}.`;
        return { id: `${KANA_PREFIX}${script[0]}:${char}`, char, romaji: rs[i]!, script, stage, row: id, hint, ...(pic ? { emoji: pic[0] } : {}) };
      });
      rows.push({ id, script, stage, label: items.map((c) => c.char).join(' '), chars: items });
    }
  };
  add('basic', BASIC); add('voiced', VOICED); add('combo', COMBO);
  return rows;
}

export const KANA_ROWS: KanaRow[] = [...build('hiragana'), ...build('katakana')];
export const KANA: KanaChar[] = KANA_ROWS.flatMap((r) => r.chars);
export const KANA_BY_ID = new Map(KANA.map((k) => [k.id, k]));
export const kanaOf = (script: Script) => KANA.filter((k) => k.script === script);
export const STAGE_NAMES: Record<KanaStage, string> = { basic: 'Basic', voiced: 'With ゛ and ゜', combo: 'Combinations' };
