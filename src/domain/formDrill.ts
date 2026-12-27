import { adjectiveForms, verbForms, type Form, type WordClass } from './conjugate';
import { hasKanji, isKanaOnly } from './kana';
import { slotOf } from './sentences';
import classes from '../data/verb-classes.json';
import type { Attempt, Word } from './types';

/**
 * The verb and adjective drill: 食べる → 食べません, 食べました …, 高い → 高くないです, 静か → 静かじゃないです.
 * Duolingo mostly has you recognise these; here you type them, for the words in your own notebook.
 *
 * How a word changes comes from its ending. Only verbs in -iru/-eru need a list (帰る, 変える): src/data/verb-classes.json,
 * taken from JMdict. A word whose type cannot be told for certain is never asked about.
 */
type Row = { text: string; reading: string };
type Group = 'ichidan' | 'suru' | 'kuru' | 'i' | 'na' | 'polite' | `godan-${string}`;
export interface Inflection {
  /** Words of one group change the same way: every godan verb in む, every ichidan verb … */
  group: Group;
  /** The forms worth asking, easiest first. */
  ask: Form[];
  forms: Partial<Record<Form, Row>>;
  /** Other right answers per form: 静かではないです, 高くありません … */
  also: Partial<Record<Form, string[]>>;
  /** The dictionary form when the word is saved in its polite form: 飲む for 飲みます. */
  base: string;
  baseReading?: string;
}
type W = Pick<Word, 'text' | 'reading' | 'meaning' | 'topic'> & Partial<Pick<Word, 'kind'>>;

const split = (list: string[]) => ({ pair: new Set(list.map((x) => (x.includes(' ') ? x : `${x} ${x}`))), text: new Set(list.map((x) => x.split(' ')[0]!)), sound: new Set(list.map((x) => x.split(' ').pop()!)) });
const ICHIDAN = split(classes.ichidan), GODAN = split(classes.godan);
const E_ROW = 'えけげせぜてでねへべぺめれ', I_ROW = 'いきぎしじちにひびみり', U_ROW = 'うくぐすずつぬふぶむる';

/** Words written in kana only that could be two different verbs: the meaning tells which. Anything else is left out. */
const BY_MEANING: Record<string, { ichidan?: RegExp; godan?: RegExp }> = {
  いる: { godan: /need|requir/i, ichidan: /./ }, かえる: { godan: /return|go home|go back|come (home|back)/i, ichidan: /chang|replac/i },
  きる: { godan: /cut|slic/i, ichidan: /wear|put on/i }, へる: { godan: /decreas|less|reduc|lose/i }, ねる: { ichidan: /sleep|bed|lie down/i, godan: /knead/i },
  かける: { ichidan: /./ }, すべる: { godan: /./ }, しめる: { godan: /damp|wet|moist/i, ichidan: /./ }, あせる: { godan: /hurr|rush|panic|impatien/i },
  おきる: { ichidan: /get up|wake|got up|happen|occur/i, godan: /put|place|set/i }, いきる: { ichidan: /live|alive/i, godan: /go/i },
  かりる: { ichidan: /borrow|rent/i }, おりる: { ichidan: /get off|go down|come down|descend/i, godan: /fold|break/i },
  つきる: { godan: /./ }, ふける: {}, せる: {}, てる: {},
};
/** Dictionary forms that only look polite: 冷ます "to cool". */
const PLAIN_MASU = /^(.*[冷覚醒済澄清励悩騙]ます|さます|すます|だます|はげます|なやます|くらます|膨らます)$/;
/** Two kanji and し that are a verb in す, not a noun with する; and the few single kanji that do take する (愛します). */
const SU_VERB = /(手放|手渡|指差|目指|裏返|見下|見出|見放|見渡|見直|見返|見逃)し$/;
const ONE_KANJI_SURU = /^[愛制休保値即反呈喫害察対屈属得徹恋接損擁有欲決熱画発科称絶罰脱要解資達適関面題類]し$/;
const NOT_A_VERB = /((ござ|下さ|くださ|なさ|おっしゃ|仰)います|^(いただき|頂き|行ってき|いってき|行って来|いらっしゃい)ます|願いします|ねがいします)$/;

function classOfVerb(text: string, reading: string, meaning: string): WordClass | null {
  if (/^(か|こ|す|さ|な)する$/.test(text)) return 'godan';
  if (text.endsWith('する')) return 'suru';
  if (text.endsWith('ずる')) return null;
  if (text.endsWith('来る') || text === 'くる') return 'kuru';
  if (!text.endsWith('る')) return U_ROW.includes(text.slice(-1)) && text.length > 1 ? 'godan' : null;
  if (isKanaOnly(text) && BY_MEANING[text]) return BY_MEANING[text]!.godan?.test(meaning) ? 'godan' : BY_MEANING[text]!.ichidan?.test(meaning) ? 'ichidan' : null;
  const before = reading.slice(-2, -1);
  if (!E_ROW.includes(before) && !(I_ROW + 'ぢ').includes(before)) return 'godan';   // 分かる, 乗る, 送る
  const i = isKanaOnly(text) ? ICHIDAN.sound.has(text) : ICHIDAN.text.has(text), g = isKanaOnly(text) ? GODAN.sound.has(text) : GODAN.text.has(text);
  return i === g ? null : i ? 'ichidan' : 'godan';
}

/** The dictionary form behind a polite one: 食べます → 食べる, 飲みます → 飲む, 来ます → 来る. Null when it could be two verbs. */
function fromPolite(text: string, reading: string, meaning: string): { cls: WordClass; text: string; reading: string } | null {
  const t = text.slice(0, -2), r = reading.slice(0, -2), end = r.slice(-1);
  if (!t || !r) return null;
  // two kanji (or katakana) before し is a noun with する: 勉強します; one kanji is a verb in す: 話します, 思い出します
  if (/(^|[\u3400-\u9fff]{2}|[ァ-ヶー]{2})し$/.test(t) && !SU_VERB.test(t)) return { cls: 'suru', text: t.slice(0, -1) + 'する', reading: r.slice(0, -1) + 'する' };
  if (ONE_KANJI_SURU.test(t)) return { cls: 'suru', text: t.slice(0, -1) + 'する', reading: r.slice(0, -1) + 'する' };
  if (/^[\u3040-\u309f]{4,}し$/.test(t)) return null;                          // べんきょうします, in kana: any of the two
  if (t.endsWith('来')) return { cls: 'kuru', text: t + 'る', reading: r.slice(0, -1) + 'くる' };
  if (r === 'き' && t === 'き') return null;                                  // 来ます or 着ます
  if (hasKanji(t.slice(-1)) || E_ROW.includes(end)) return { cls: 'ichidan', text: t + 'る', reading: r + 'る' };
  const k = I_ROW.indexOf(end);
  if (k < 0) return null;
  const u = 'うくぐすずつぬふぶむる'[k]!, hint = BY_MEANING[r + 'る'], kana = isKanaOnly(text);
  const ichidan = kana ? ICHIDAN.sound.has(r + 'る') : ICHIDAN.pair.has(`${t}る ${r}る`);
  if (ichidan && !(kana && hint)) return { cls: 'ichidan', text: t + 'る', reading: r + 'る' };
  if (kana && hint && ichidan) {
    if (hint.ichidan?.test(meaning) && !hint.godan?.test(meaning)) return { cls: 'ichidan', text: t + 'る', reading: r + 'る' };
    if (!hint.godan?.test(meaning)) return null;
  }
  return { cls: 'godan', text: t.slice(0, -1) + u, reading: r.slice(0, -1) + u };
}

const VERB_ORDER: Form[] = ['masu', 'masen', 'mashita', 'masendeshita', 'te', 'mashou', 'tai', 'nai', 'ta', 'nakatta'];
const ADJ_ORDER: Form[] = ['masen', 'mashita', 'masendeshita', 'te'];
/** Things that happen by themselves: nobody says "let's rain" or "I want to exist". */
const NO_WILL = /^(ある|有る|在る|できる|出来る|わかる|分かる|解る|要る|いる|かかる|掛かる|始まる|はじまる|終わる|おわる|降る|ふる|晴れる|曇る|疲れる|つかれる|見える|みえる|聞こえる|きこえる|困る|こまる|死ぬ|しぬ|閉まる|しまる|開く|あく|落ちる|おちる|壊れる|こわれる|違う|ちがう|足りる|たりる|似合う|にあう|生まれる|うまれる|起こる|おこる|決まる|きまる|減る|増える|ふえる|続く|つづく|変わる|かわる|咲く|さく|乾く|治る|なおる|直る|消える|きえる|見つかる|みつかる|なくなる|無くなる|冷える|売れる|うれる|切れる|きれる|割れる|われる|折れる|おれる|破れる|やぶれる|汚れる|よごれる|濡れる|ぬれる|間に合う|まにあう|鳴る|なる|泊まれる|空く|すく|混む|こむ|吹く|ふく)$/;

const cache = new Map<string, Inflection | null>();
/** How a word changes, or null when it does not or when that cannot be told for certain. */
export function inflect(w: W): Inflection | null {
  const key = `${w.text}|${w.reading}|${w.kind}|${w.topic}|${w.meaning}`;
  let out = cache.get(key);
  if (out === undefined) { out = work(w); cache.set(key, out); }
  return out;
}
function work(w: W): Inflection | null {
  const text = w.text.normalize('NFKC'), reading = (w.reading || w.text).normalize('NFKC');
  const slot = PLAIN_MASU.test(text) ? 'verb-plain' : slotOf(w);
  if (/[^\u3040-\u30ff\u3400-\u9fff々ー]/.test(text)) return null;              // phrases with spaces, 〜, brackets
  const rows = (a: Partial<Record<Form, string>>, b: Partial<Record<Form, string>>, ask: Form[]) => Object.fromEntries(ask.map((f) => [f, { text: a[f]!, reading: b[f]! }])) as Partial<Record<Form, Row>>;
  if (slot === 'verb-polite') {
    if (NOT_A_VERB.test(text) || !reading.endsWith('ます')) return null;
    const b = fromPolite(text, reading, w.meaning);
    const forms = b ? verbForms(b.text, b.cls) : null, sounds = b ? verbForms(b.reading, b.cls) : null;
    if (b && forms && sounds && forms.masu === text && sounds.masu === reading) return { ...verb(b.text, b.cls, forms, sounds, true), baseReading: b.reading };
    // the verb could be two different ones: its polite forms are the same either way
    const polite = (s: string): Partial<Record<Form, string>> => ({ masen: s + 'ません', mashita: s + 'ました', masendeshita: s + 'ませんでした' });
    return { group: 'polite', ask: ['masen', 'mashita', 'masendeshita'], forms: rows(polite(text.slice(0, -2)), polite(reading.slice(0, -2)), ['masen', 'mashita', 'masendeshita']), also: {}, base: '' };
  }
  if (slot === 'verb-plain') {
    const cls = classOfVerb(text, reading, w.meaning), forms = cls && verbForms(text, cls), sounds = cls && verbForms(reading, cls);
    return cls && forms && sounds ? verb(text, cls, forms, sounds, false) : null;
  }
  if (slot === 'adj-i') {
    const a = adjectiveForms(text), b = adjectiveForms(reading);
    if (!a || !b) return null;
    const polite = (x: typeof a): Partial<Record<Form, string>> => ({ masen: x.nai + 'です', mashita: x.ta + 'です', masendeshita: x.nakatta + 'です', te: x.te });
    const old = (x: typeof a) => x.nai.slice(0, -2);
    return {
      group: 'i', ask: ADJ_ORDER, base: '', forms: rows(polite(a), polite(b), ADJ_ORDER),
      also: { masen: [old(a) + 'ありません', old(b) + 'ありません'], masendeshita: [old(a) + 'ありませんでした', old(b) + 'ありませんでした'] },
    };
  }
  if (slot === 'adj-na') {
    if (/[のなに]$/.test(text) || !reading) return null;
    const polite = (x: string): Partial<Record<Form, string>> => ({ masen: x + 'じゃないです', mashita: x + 'でした', masendeshita: x + 'じゃなかったです', te: x + 'で' });
    const both = (...ends: string[]) => [text, reading].flatMap((x) => ends.map((e) => x + e));
    return {
      group: 'na', ask: ADJ_ORDER, base: '', forms: rows(polite(text), polite(reading), ADJ_ORDER),
      also: { masen: both('ではないです', 'じゃありません', 'ではありません'), masendeshita: both('ではなかったです', 'じゃありませんでした', 'ではありませんでした') },
    };
  }
  return null;
}
function verb(base: string, cls: WordClass, forms: Record<Form, string>, sounds: Record<Form, string>, savedPolite: boolean): Inflection {
  const oneKanjiSuru = cls === 'suru' && /^[\u3400-\u9fff]する$/.test(base);        // 愛する: 愛さない and 愛しない are both seen
  const still = NO_WILL.test(base) || /^to be /i.test(base);
  const ask = VERB_ORDER.filter((f) => !(savedPolite && f === 'masu') && !(still && (f === 'mashou' || f === 'tai')) && !(oneKanjiSuru && (f === 'nai' || f === 'nakatta')));
  const also: Inflection['also'] = { masen: [forms.nai + 'です', sounds.nai + 'です'], masendeshita: [forms.nakatta + 'です', sounds.nakatta + 'です'], tai: [forms.tai + 'です', sounds.tai + 'です'] };
  return {
    group: cls === 'godan' ? `godan-${base.slice(-1)}` : (cls as Group), ask, base: savedPolite ? base : '', also,
    forms: Object.fromEntries(VERB_ORDER.map((f) => [f, { text: forms[f], reading: sounds[f] }])) as Record<Form, Row>,
  };
}
export const canInflect = (w: W): boolean => inflect(w) !== null;

/** Everything accepted for a form; the first is the one to show. */
export function formAnswers(x: Inflection, form: Form): string[] {
  const f = x.forms[form]!;
  return [...new Set([f.text, f.reading, ...(x.also[form] ?? [])])];
}
const isAdjective = (x: Inflection) => x.group === 'i' || x.group === 'na';
const CASUAL_OF: Partial<Record<Form, Form>> = { masen: 'nai', mashita: 'ta', masendeshita: 'nakatta' };
const POLITE_OF: Partial<Record<Form, Form>> = { nai: 'masen', ta: 'mashita', nakatta: 'masendeshita' };
const WHAT: Record<Form, string> = {
  masu: 'the polite form', masen: 'the polite “not” form', mashita: 'the polite past', masendeshita: 'the polite “did not” form', mashou: 'the “let’s” form',
  te: 'the て-form', ta: 'the casual past', nai: 'the casual “not” form', nakatta: 'the casual “did not” form', tai: 'the “want to” form',
};
const NAME: Record<Form, string> = {
  masu: 'Polite', masen: 'Polite, not', mashita: 'Polite, past', masendeshita: 'Polite, past, not', mashou: 'Let’s …', te: 'て-form (… and, please …)',
  ta: 'Casual, past', nai: 'Casual, not', nakatta: 'Casual, past, not', tai: 'Want to …',
};
export const formName = (form: Form): string => NAME[form];

/** Right meaning, wrong politeness: a hint and another go, nothing recorded. */
export function formNote(x: Inflection, form: Form, typed: string): string | null {
  const t = typed.normalize('NFKC').trim();
  const is = (f: Form | undefined) => !!f && !!x.forms[f] && [x.forms[f]!.text, x.forms[f]!.reading].includes(t);
  if (isAdjective(x) && [...formAnswers(x, form)].some((a) => a === t + 'です' || a.replace(/です$/, '') === t || a.replace(/でした$/, 'だった') === t)) return 'Right, but casual. Make it polite.';
  if (is(CASUAL_OF[form])) return 'Right, but casual. This one asks for the polite form.';
  if (is(POLITE_OF[form])) return 'Right, but polite. This one asks for the casual form.';
  return null;
}
/** What a wrong answer was, when it is another form of the same word. */
export function formSeen(x: Inflection, typed: string): string | null {
  const t = typed.normalize('NFKC').trim();
  const f = (Object.keys(x.forms) as Form[]).find((k) => formAnswers(x, k).includes(t));
  return f ? `${t} is ${isAdjective(x) ? { masen: 'the “is not” form', mashita: 'the past', masendeshita: 'the “was not” form', te: 'the “… and” form' }[f as 'te'] : WHAT[f]}.` : null;
}

// ---- the question in English ----
const PAST: Record<string, string> = { eat: 'ate', drink: 'drank', read: 'read', write: 'wrote', see: 'saw', watch: 'watched', hear: 'heard', go: 'went', come: 'came', do: 'did', make: 'made', buy: 'bought', sell: 'sold', send: 'sent', wear: 'wore', put: 'put', sleep: 'slept', wake: 'woke', stand: 'stood', sit: 'sat', run: 'ran', swim: 'swam', fly: 'flew', drive: 'drove', ride: 'rode', meet: 'met', teach: 'taught', understand: 'understood', forget: 'forgot', find: 'found', lose: 'lost', leave: 'left', cut: 'cut', hit: 'hit', shut: 'shut', let: 'let', win: 'won', begin: 'began', break: 'broke', bring: 'brought', build: 'built', catch: 'caught', choose: 'chose', cost: 'cost', draw: 'drew', fall: 'fell', feel: 'felt', fight: 'fought', grow: 'grew', hang: 'hung', hide: 'hid', hold: 'held', hurt: 'hurt', keep: 'kept', lay: 'laid', lie: 'lay', lead: 'led', lend: 'lent', pay: 'paid', quit: 'quit', ring: 'rang', rise: 'rose', say: 'said', set: 'set', shake: 'shook', shine: 'shone', sing: 'sang', sink: 'sank', speak: 'spoke', spend: 'spent', steal: 'stole', stick: 'stuck', take: 'took', tell: 'told', think: 'thought', throw: 'threw', get: 'got', give: 'gave', know: 'knew', have: 'had', become: 'became', stop: 'stopped', plan: 'planned', shop: 'shopped', drop: 'dropped', step: 'stepped', chat: 'chatted', bet: 'bet', spread: 'spread', bite: 'bit', blow: 'blew', dig: 'dug', freeze: 'froze', tear: 'tore', travel: 'travelled', commit: 'committed', prefer: 'preferred', occur: 'occurred', slip: 'slipped', wrap: 'wrapped', rub: 'rubbed', hug: 'hugged', grab: 'grabbed', refer: 'referred' };
function past(v: string): string {
  const [first = '', ...rest] = v.split(' ');
  const p = PAST[first] ?? (/e$/.test(first) ? first + 'd' : /[^aeiou]y$/.test(first) ? first.slice(0, -1) + 'ied' : first + 'ed');
  return [p, ...rest].join(' ');
}
/** The first meaning, ready to be put in a sentence: "to eat (a meal), to have" gives "eat". */
const gloss = (meaning: string) => (meaning.replace(/\([^)]*\)/g, ' ').split(/[,;/、]/).map((x) => x.replace(/\s+/g, ' ').trim()).find(Boolean) ?? meaning).replace(/^to /i, '');
const LIKES: Record<string, string> = { like: 'liked', love: 'loved', hate: 'hated', dislike: 'disliked' };

/** What to say, in English: "don’t eat", "ate", "was not expensive". */
export function formCue(w: Pick<Word, 'meaning'>, x: Inflection, form: Form): string {
  const g = gloss(w.meaning), be = /^be /.test(g) ? g.slice(3) : null;
  if (isAdjective(x) && !LIKES[g]) return { masen: `not ${g}`, mashita: `was ${g}`, masendeshita: `was not ${g}`, te: `${g} and …` }[form as 'te'] ?? g;
  const no = be ? `isn’t ${be}` : `don’t ${g}`, did = be ? `was ${be}` : LIKES[g] ?? past(g), didnt = be ? `wasn’t ${be}` : `didn’t ${g}`;
  return { masu: g, masen: no, nai: no, mashita: did, ta: did, masendeshita: didnt, nakatta: didnt, mashou: `let’s ${g}`, tai: `want to ${g}`, te: `${g} and …` }[form];
}

// ---- the rule, shown after answering, and a worked example before ----
const END: Record<Form, string> = { masu: 'ます', masen: 'ません', mashita: 'ました', masendeshita: 'ませんでした', mashou: 'ましょう', tai: 'たい', te: 'て', ta: 'た', nai: 'ない', nakatta: 'なかった' };
export function formRule(w: Pick<Word, 'text'>, x: Inflection, form: Form): string {
  const from = x.base || w.text, last = from.slice(-1), polite = ['masen', 'mashita', 'masendeshita', 'mashou', 'tai'].includes(form);
  if (x.group === 'i') {
    const r = { masen: 'い becomes くないです', mashita: 'い becomes かったです', masendeshita: 'い becomes くなかったです', te: 'い becomes くて' }[form as 'te'];
    return /いい$/.test(w.text) && x.forms.te!.text.endsWith('よくて') ? `いい changes like よい, then ${r}.` : `${r[0]!.toUpperCase()}${r.slice(1)}.`;
  }
  if (x.group === 'na') return { masen: 'Add じゃないです.', mashita: 'Add でした.', masendeshita: 'Add じゃなかったです.', te: 'Add で.' }[form as 'te'];
  if (x.group === 'polite' || (x.base && polite)) return `ます becomes ${END[form]}.`;
  const start = x.base ? `${w.text} comes from ${x.base}. ` : '';
  if (x.group === 'ichidan') return `${start}Drop る, add ${END[form]}.`;
  if (x.group === 'suru') return `${start}する becomes ${verbForms('する', 'suru')![form]}.`;
  if (x.group === 'kuru') return `${start}${from.endsWith('来る') ? '来る (くる)' : 'くる'} becomes ${verbForms('くる', 'kuru')![form]}.`;
  const row = x.forms[form]!.text;
  if (form === 'te' || form === 'ta') return `${start}${last} becomes ${row.slice(from.length - 1)}${/(行く|^いく)$/.test(from) ? ' (行く is the one exception)' : ''}.`;
  if ((form === 'nai' || form === 'nakatta') && /^(ある|有る|在る)$/.test(from)) return `ある has its own “not” form: ${row}.`;
  return `${start}${last} becomes ${row.slice(from.length - 1, from.length)}, then ${END[form]}.`;
}
const MODEL: Partial<Record<Group, string[]>> = {
  ichidan: ['食べる', '見る'], suru: ['勉強する', '料理する'], i: ['高い', '新しい'], na: ['静か', '元気'], polite: ['食べます', '飲みます'],
  'godan-う': ['買う', '会う'], 'godan-つ': ['待つ', '持つ'], 'godan-る': ['乗る', '取る'], 'godan-く': ['書く', '聞く'], 'godan-ぐ': ['泳ぐ', '急ぐ'],
  'godan-す': ['話す', '出す'], 'godan-ぬ': ['死ぬ'], 'godan-ぶ': ['遊ぶ', '呼ぶ'], 'godan-む': ['飲む', '読む'],
};
const MODEL_READING: Record<string, string> = { 食べる: 'たべる', 見る: 'みる', 勉強する: 'べんきょうする', 料理する: 'りょうりする', 高い: 'たかい', 新しい: 'あたらしい', 静か: 'しずか', 元気: 'げんき', 食べます: 'たべます', 飲みます: 'のみます', 買う: 'かう', 会う: 'あう', 待つ: 'まつ', 持つ: 'もつ', 乗る: 'のる', 取る: 'とる', 書く: 'かく', 聞く: 'きく', 泳ぐ: 'およぐ', 急ぐ: 'いそぐ', 話す: 'はなす', 出す: 'だす', 死ぬ: 'しぬ', 遊ぶ: 'あそぶ', 呼ぶ: 'よぶ', 飲む: 'のむ', 読む: 'よむ' };
/** The same change done on another word of the same group: 読む → 読みません, to work out 飲む from. Null when there is no such word. */
export function formExample(w: Pick<Word, 'text' | 'reading'>, x: Inflection, form: Form): { from: string; to: string } | null {
  if (/いい$|(行く|^いく)$/.test(x.base || w.text) || /^(ある|有る|在る)$/.test(x.base || w.text)) return null; // these change in their own way
  const polite = !!x.base || x.group === 'polite';
  for (const m of MODEL[x.group] ?? []) {
    const r = MODEL_READING[m]!;
    if (m === (x.base || w.text) || r === (x.base ? '' : w.reading) || (x.base && verbForms(m, 'ichidan')?.masu === w.text)) continue;
    const y = inflect({ text: m, reading: r, meaning: 'to do', topic: x.group === 'i' || x.group === 'na' ? 'Adjectives' : 'Verbs', kind: 'word' });
    if (!y?.forms[form]) continue;
    const from = polite && x.group !== 'polite' ? y.forms.masu?.text ?? m : m;
    if (from !== w.text) return { from, to: y.forms[form]!.text };
  }
  return null;
}

// ---- which form to ask ----
export interface FormStats {
  /** Per word: the forms asked, oldest first (first tries only). */
  words: Map<string, { form: Form; correct: boolean; ts: number }[]>;
  /** Per group and form, over all words: right answers, and whether the last one was right. */
  patterns: Map<string, { right: number; last: boolean }>;
}
export const NO_FORMS: FormStats = { words: new Map(), patterns: new Map() };
const pattern = (x: Inflection, f: Form) => `${x.group}|${f}`;
/** Worked out from the saved answers: which form was asked is told by the expected answer, so nothing extra is stored. */
export function formStats(words: (W & Pick<Word, 'id'>)[], attempts: Attempt[]): FormStats {
  const byId = new Map(words.map((w) => [w.id, w])), out: FormStats = { words: new Map(), patterns: new Map() };
  for (const a of attempts.filter((x) => x.skill === 'forms' && x.firstTry).sort((x, y) => x.ts - y.ts)) {
    const w = byId.get(a.wordId), x = w && inflect(w);
    const form = x && x.ask.find((f) => x.forms[f]!.text === a.expected);
    if (!x || !form) continue;
    (out.words.get(a.wordId) ?? out.words.set(a.wordId, []).get(a.wordId)!).push({ form, correct: a.correct, ts: a.ts });
    const p = out.patterns.get(pattern(x, form)) ?? { right: 0, last: false };
    out.patterns.set(pattern(x, form), { right: p.right + Number(a.correct), last: a.correct });
  }
  return out;
}
/** Right twice, the last time included: the pattern is known, and the example is no longer shown. */
export const patternKnown = (x: Inflection, form: Form, s: FormStats): boolean => { const p = s.patterns.get(pattern(x, form)); return !!p && p.last && p.right >= 2; };

/** The form to ask of a word: the one missed last, else the first whose pattern is not known yet, else the one not asked for longest. */
export function nextForm(id: string, x: Inflection, s: FormStats): Form {
  const seen = s.words.get(id) ?? [], last = seen[seen.length - 1];
  if (last && !last.correct) return last.form;
  const at = (f: Form) => { for (let i = seen.length - 1; i >= 0; i--) if (seen[i]!.form === f) return seen[i]!.ts; return 0; };
  const fresh = x.ask.find((f) => !patternKnown(x, f, s) && !at(f));
  return fresh ?? [...x.ask].sort((a, b) => at(a) - at(b))[0]!;
}

/**
 * Words for one round of the drill: patterns missed last come first, then new ones in learning order, then known ones.
 * No pattern takes more than three places, so む-verbs do not fill a whole round.
 */
export function drillWords<T extends W & Pick<Word, 'id'>>(words: T[], s: FormStats, limit = 10): T[] {
  const rank = (w: T) => {
    const x = inflect(w)!, f = nextForm(w.id, x, s), p = s.patterns.get(pattern(x, f));
    return { w, key: pattern(x, f), score: p && !p.last ? 0 : !patternKnown(x, f, s) ? 1 + x.ask.indexOf(f) : 20 + (s.words.get(w.id)?.length ?? 0) };
  };
  const list = words.filter(canInflect).map(rank).sort((a, b) => a.score - b.score), used = new Map<string, number>();
  const first = list.filter((r) => { const n = used.get(r.key) ?? 0; used.set(r.key, n + 1); return n < 3; });
  return [...first, ...list.filter((r) => !first.includes(r))].slice(0, limit).map((r) => r.w);
}
