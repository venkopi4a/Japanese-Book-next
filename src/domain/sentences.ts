import type { Example, Word } from './types';

/**
 * Short beginner sentences for the starter words. `gap` lists the words (exactly as written in the library) that can be
 * blanked out of the sentence for a fill-the-gap question. Each target must appear exactly once in `ja`.
 * Keyed by written form, so a word the learner adds themselves (say 水) gets them too.
 */
export interface Sentence extends Example { gap: string[] }

export const SENTENCES: Sentence[] = [
  { ja: 'これは雑誌です。', en: 'This is a magazine.', gap: ['雑誌'] },
  { ja: 'わたしの本はここです。', en: 'My book is here.', gap: ['本', 'ここ'] },
  { ja: 'よく本を読みます。', en: 'I often read books.', gap: ['よく', '本', '読みます'] },
  { ja: 'ときどき映画を見ます。', en: 'I sometimes watch movies.', gap: ['ときどき', '映画', '見ます'] },
  { ja: 'ニュースを見ます。', en: 'I watch the news.', gap: ['ニュース', '見ます'] },
  { ja: 'わたしは野球が好きです。', en: 'I like baseball.', gap: ['野球', '好き'] },
  { ja: 'アニメは面白いです。', en: 'Anime is interesting.', gap: ['アニメ', '面白い'] },
  { ja: '漫画を読みます。', en: 'I read comic books.', gap: ['漫画', '読みます'] },
  { ja: 'ロックを聞きます。', en: 'I listen to rock.', gap: ['ロック', '聞きます'] },
  { ja: 'ジャズも聞きます。', en: 'I listen to jazz too.', gap: ['ジャズ', '聞きます'] },
  { ja: 'バスケットボールが好きです。', en: 'I like basketball.', gap: ['バスケットボール', '好き'] },
  { ja: '映画は面白いです。', en: 'The movie is interesting.', gap: ['映画', '面白い'] },
  { ja: 'ここは静かな町です。', en: 'This is a quiet town.', gap: ['ここ', '静か', '町'] },
  { ja: 'とても大きい都市です。', en: 'It is a very big city.', gap: ['とても', '大きい', '都市'] },
  { ja: '町は賑やかです。', en: 'The town is lively.', gap: ['町', '賑やか'] },
  { ja: 'わたしの友達は優しいです。', en: 'My friend is nice.', gap: ['友達', '優しい'] },
  { ja: '友達は学生です。', en: 'My friend is a student.', gap: ['友達', '学生'] },
  { ja: '赤いかばんです。', en: 'It is a red bag.', gap: ['赤い', 'かばん'] },
  { ja: '白い靴です。', en: 'They are white shoes.', gap: ['白い', '靴'] },
  { ja: '手袋と帽子とコートです。', en: 'It is gloves, a hat and a coat.', gap: ['手袋', '帽子', 'コート'] },
  { ja: '空港はあそこです。', en: 'The airport is over there.', gap: ['空港', 'あそこ'] },
  { ja: 'ホテルはどこですか。', en: 'Where is the hotel?', gap: ['ホテル', 'どこ'] },
  { ja: 'バス停はそこです。', en: 'The bus stop is there.', gap: ['バス停', 'そこ'] },
  { ja: '日本の大学です。', en: 'It is a university in Japan.', gap: ['日本', '大学'] },
  { ja: 'デパートとコンビニはここです。', en: 'The department store and the convenience store are here.', gap: ['デパート', 'コンビニ', 'ここ'] },
  { ja: '今、二時です。', en: 'It is two o’clock now.', gap: ['今', '二時'] },
  { ja: '一時半です。', en: 'It is half past one.', gap: ['一時半'] },
  { ja: '地下鉄の切符です。', en: 'It is a subway ticket.', gap: ['地下鉄', '切符'] },
  { ja: '地図とパスポートです。', en: 'It is a map and a passport.', gap: ['地図', 'パスポート'] },
  { ja: '傘は白いです。', en: 'The umbrella is white.', gap: ['傘', '白い'] },
  { ja: 'ラーメンはおいしいです。', en: 'Ramen is tasty.', gap: ['ラーメン', 'おいしい'] },
  { ja: 'カレーも好きです。', en: 'I like curry too.', gap: ['カレー', '好き'] },
  { ja: 'ピザとケーキです。', en: 'It is pizza and cake.', gap: ['ピザ', 'ケーキ'] },
  { ja: 'ご飯と水です。', en: 'It is rice and water.', gap: ['ご飯', '水'] },
  { ja: 'ご飯はおいしいです。', en: 'The rice is tasty.', gap: ['ご飯', 'おいしい'] },
  { ja: 'わたしの友達は医者です。', en: 'My friend is a doctor.', gap: ['友達', '医者'] },
  { ja: 'あの人は弁護士です。', en: 'That person is a lawyer.', gap: ['人', '弁護士'] },
  { ja: '友達は優しい人です。', en: 'My friend is a nice person.', gap: ['友達', '優しい', '人'] },
  { ja: 'ベトナム人の友達です。', en: 'This is my Vietnamese friend.', gap: ['ベトナム人', '友達'] },
  { ja: 'カナダ人の学生です。', en: 'I am a Canadian student.', gap: ['カナダ人', '学生'] },
  { ja: 'ブラジル人の医者です。', en: 'He is a Brazilian doctor.', gap: ['ブラジル人', '医者'] },
  { ja: 'イギリス人の友達です。', en: 'This is my British friend.', gap: ['イギリス人', '友達'] },
  { ja: 'カナダは大きいです。', en: 'Canada is big.', gap: ['カナダ', '大きい'] },
  { ja: 'ブラジルの友達です。', en: 'It is a friend from Brazil.', gap: ['ブラジル', '友達'] },
  { ja: 'イギリスの雑誌です。', en: 'It is a magazine from Britain.', gap: ['イギリス', '雑誌'] },
  { ja: 'スマホは小さいです。', en: 'The smartphone is small.', gap: ['スマホ', '小さい'] },
  { ja: 'パソコンは大きいです。', en: 'The computer is big.', gap: ['パソコン', '大きい'] },
  { ja: '日本のアニメです。', en: 'It is Japanese anime.', gap: ['日本', 'アニメ'] },
  { ja: 'わたしは日本出身です。', en: 'I am from Japan.', gap: ['日本', '出身'] },
  { ja: 'きれいな町です。', en: 'It is a clean town.', gap: ['きれい', '町'] },
  { ja: '明るい友達です。', en: 'This is my cheerful friend.', gap: ['明るい', '友達'] },
  { ja: 'かっこいい帽子です。', en: 'It is a cool hat.', gap: ['かっこいい', '帽子'] },
  { ja: '小さいかばんです。', en: 'It is a small bag.', gap: ['小さい', 'かばん'] },
  { ja: '大きいコートです。', en: 'It is a big coat.', gap: ['大きい', 'コート'] },
];

/** Sentences that can be used to blank out this word: the built-in ones plus any the learner wrote that contain it exactly once. */
export function sentencesFor(word: Pick<Word, 'text' | 'examples'>): Sentence[] {
  const own = (word.examples ?? []).filter((e) => e.ja && word.text && e.ja.split(word.text).length === 2).map((e) => ({ ...e, gap: [word.text] }));
  const built = SENTENCES.filter((s) => s.gap.includes(word.text));
  const seen = new Set<string>();
  return [...built, ...own].filter((s) => !seen.has(s.ja) && (seen.add(s.ja), true));
}

export const GAP = '＿＿';
/** The sentence with the word blanked out, and with it filled in. */
export function gapped(s: Sentence, text: string): { blank: string; filled: string } {
  const i = s.ja.indexOf(text);
  return { blank: s.ja.slice(0, i) + GAP + s.ja.slice(i + text.length), filled: s.ja };
}

export type Slot = 'verb-polite' | 'verb-plain' | 'adj-i' | 'adj-na' | 'adverb' | 'clock' | 'when' | 'noun' | 'other';
/** な-adjectives that happen to end in い. */
const NA_IN_I = /(きれい|嫌い|きらい)$/;
const ADVERBS = new Set(['よく', 'ときどき', '時々', 'いつも', 'とても', '多分', 'たぶん', 'もう', 'まだ', 'ちょっと', '少し', 'ゆっくり', 'すぐ', 'すぐに', '一緒に', 'たくさん', '全然', 'ぜんぜん', 'あまり', 'また', 'たまに', '本当に', 'もっと', '一番', 'やっぱり', '早く', '初めて', 'はじめて', 'ちょうど', 'きっと', '絶対に']);
const OTHER_TOPICS = new Set(['Grammar', 'Greetings', 'Numbers']);
const OTHER_KINDS = new Set(['expression', 'particle', 'grammar']);

/**
 * The kind of word that fits the same slot, so wrong options are not given away by grammar: 食べる next to three nouns answers
 * itself, and so does 静か next to three い-adjectives. Uses the word's own type when it has one (looked-up words do), then its
 * topic (starter words), then its ending.
 */
export function slotOf(w: Pick<Word, 'text' | 'topic'> & Partial<Pick<Word, 'kind' | 'meaning'>>): Slot {
  const { text, topic } = w, kind = w.kind ?? 'word';
  if (ADVERBS.has(text) || topic === 'Frequency') return 'adverb';
  if (topic === 'Time') return /[一二三四五六七八九十]+時半?$/.test(text) ? 'clock' : text === '時' ? 'other' : 'when';
  if ((topic && OTHER_TOPICS.has(topic)) || OTHER_KINDS.has(kind)) return 'other';
  if (/.ます$/.test(text)) return 'verb-polite';
  const plain = /[うくぐすつぬぶむる]$/.test(text);
  if (kind === 'verb' || topic === 'Verbs') return plain ? 'verb-plain' : 'other';
  const i = /.い$/.test(text) && !NA_IN_I.test(text);
  if (kind === 'adjective' || topic === 'Adjectives') return i ? 'adj-i' : 'adj-na';
  if (topic === 'Colors') return i ? 'adj-i' : 'noun';
  if (kind === 'word' && !topic) { // typed by hand, type unknown
    if (plain && /^to /i.test(w.meaning ?? '')) return 'verb-plain';
    if (/しい$/.test(text)) return 'adj-i';
  }
  return 'noun';
}

/** Common words to fill up a question when the notebook has fewer than three others of the same kind: [written, reading, meaning]. */
export const SLOT_FILLERS: Partial<Record<Slot, [string, string, string][]>> = {
  'verb-polite': [['食べます', 'たべます', 'eat'], ['飲みます', 'のみます', 'drink'], ['行きます', 'いきます', 'go'], ['買います', 'かいます', 'buy'], ['書きます', 'かきます', 'write']],
  'verb-plain': [['行く', 'いく', 'to go'], ['見る', 'みる', 'to see, to watch'], ['買う', 'かう', 'to buy'], ['話す', 'はなす', 'to speak, to talk'], ['寝る', 'ねる', 'to sleep'], ['書く', 'かく', 'to write']],
  'adj-i': [['高い', 'たかい', 'high, expensive, tall'], ['新しい', 'あたらしい', 'new'], ['寒い', 'さむい', 'cold'], ['楽しい', 'たのしい', 'fun, enjoyable'], ['長い', 'ながい', 'long']],
  'adj-na': [['静か', 'しずか', 'quiet'], ['元気', 'げんき', 'healthy, well'], ['便利', 'べんり', 'convenient'], ['大切', 'たいせつ', 'important'], ['有名', 'ゆうめい', 'famous']],
  clock: [['三時', 'さんじ', 'three o’clock'], ['六時', 'ろくじ', 'six o’clock'], ['九時', 'くじ', 'nine o’clock'], ['十時半', 'じゅうじはん', 'ten thirty']],
  when: [['明日', 'あした', 'tomorrow'], ['昨日', 'きのう', 'yesterday'], ['今朝', 'けさ', 'this morning'], ['今晩', 'こんばん', 'tonight']],
  adverb: [['いつも', 'いつも', 'always'], ['よく', 'よく', 'often, well'], ['ときどき', 'ときどき', 'sometimes'], ['少し', 'すこし', 'a little'], ['ゆっくり', 'ゆっくり', 'slowly']],
};

/** Words that point (this, that, here …): always one tile. */
const DEMONSTRATIVES = ['この', 'その', 'あの', 'どの', 'これ', 'それ', 'あれ', 'どれ', 'ここ', 'そこ', 'あそこ', 'どこ'];

/** Particles that become their own tile when a sentence is cut up for "build it". */
const PARTICLES = new Set(['は', 'を', 'の', 'が', 'も', 'と', 'か', 'に', 'で', 'へ', 'や']);

/**
 * Cuts a sentence into word tiles for "build it": the known words (longest first) and the particles become tiles,
 * anything else between them becomes one tile, and a single leftover character that is not a particle (な in 静かな)
 * joins the tile before it. Returns null when the sentence cannot be cut into 3-8 tiles that spell it exactly.
 */
export function sentenceTiles(ja: string, known: string[]): string[] | null {
  const s = ja.replace(/[。、？！?!\s]/g, '');
  // pointing words contain の/こ/そ/あ and must never be split (あの is one word, not あ + の)
  const words = [...new Set([...known, ...DEMONSTRATIVES].filter((k) => k && k.length > 0))].sort((a, b) => b.length - a.length);
  const out: string[] = [];
  let rest = '';
  const flush = () => {
    if (!rest) return;
    if (rest.length === 1 && !PARTICLES.has(rest) && out.length) out[out.length - 1] += rest;
    else out.push(rest);
    rest = '';
  };
  for (let i = 0; i < s.length;) {
    const w = words.find((k) => s.startsWith(k, i));
    if (w) { flush(); out.push(w); i += w.length; continue; }
    const c = s[i]!;
    if (PARTICLES.has(c) && i > 0) { flush(); out.push(c); i++; continue; }   // a sentence never starts with a particle
    rest += c; i++;
  }
  flush();
  return out.join('') === s && out.length >= 3 && out.length <= 8 ? out : null;
}

export interface BuildSentenceItem { ja: string; en: string; build: string }
/**
 * Sentences for Words > Practise > Build sentences: the built-in sentences and the learner's own examples whose words
 * have all been met (when at least `min` such exist; otherwise any), each cut into tiles by the starter and notebook words.
 */
export function buildSentences(words: Pick<Word, 'id' | 'text' | 'examples' | 'deletedAt'>[], met: Set<string>, min = 4): BuildSentenceItem[] {
  const live = words.filter((w) => !w.deletedAt);
  const known = live.map((w) => w.text);
  const metTexts = new Set(live.filter((w) => met.has(w.id)).map((w) => w.text));
  const pool: (Example & { words: string[] })[] = [
    ...SENTENCES.map((s) => ({ ...s, words: s.gap })),
    ...live.flatMap((w) => (w.examples ?? []).filter((e) => e.ja && e.en).map((e) => ({ ...e, words: [w.text] }))),
  ];
  const seen = new Set<string>();
  const items = pool.flatMap((s) => {
    if (seen.has(s.ja)) return [];
    seen.add(s.ja);
    const tiles = sentenceTiles(s.ja, known);
    return tiles ? [{ ja: s.ja, en: s.en, build: tiles.join('|'), ready: s.words.every((t) => metTexts.has(t)) }] : [];
  });
  const ready = items.filter((x) => x.ready);
  return (ready.length >= min ? ready : items).map(({ ja, en, build }) => ({ ja, en, build }));
}
