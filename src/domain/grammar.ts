import { shuffle, type Rng } from './distractors';

/**
 * Grammar lessons: particles, then the polite sentence endings beginners meet first (です, ません, ました …).
 * Each has a one-line rule, three example sentences (all with recordings), a check where the taught part is blanked
 * out and picked from three options, and a "build it" round where the sentence is put together from word tiles.
 *
 * `at`/`len` mark the taught part inside `ja` (len defaults to 1, a single particle). `wrong` lists options that are
 * clearly wrong in that spot (chosen by hand: は, が and も often fit the same blank, so they are never offered as wrong
 * answers), and the English line says which one is meant. `build` is the sentence cut into word tiles with "|";
 * joined, the tiles are exactly `ja` without its punctuation. `why` explains, in one line, why each wrong option
 * does not fit (shown after a wrong pick).
 */
export interface GrammarExample { ja: string; en: string; at: number; len?: number; wrong: [string, string]; build: string }
export interface GrammarLesson { id: string; particle: string; sound?: string; title: string; rule: string; kind: 'particle' | 'ending'; why: Record<string, string>; examples: GrammarExample[] }

export const GRAMMAR: GrammarLesson[] = [
  { id: 'wa', kind: 'particle', particle: 'は', sound: 'wa', title: 'Topic', rule: 'Marks what the sentence is about: “as for …”. Written は, but said “wa”.',
    why: { を: 'を marks the thing an action is done to, and です is not an action.', に: 'に marks a place you go to or a time, not what the sentence is about.' }, examples: [
    { ja: 'わたしは学生です。', en: 'I am a student.', at: 3, wrong: ['を', 'に'], build: 'わたし|は|学生|です' },
    { ja: '友達は医者です。', en: 'My friend is a doctor.', at: 2, wrong: ['を', 'に'], build: '友達|は|医者|です' },
    { ja: 'カナダは大きいです。', en: 'Canada is big.', at: 3, wrong: ['を', 'に'], build: 'カナダ|は|大きい|です' } ] },
  { id: 'o', kind: 'particle', particle: 'を', sound: 'o', title: 'Object', rule: 'Marks the thing an action is done to. Written を, but said “o”.',
    why: { に: 'に marks where you go or a time. What you watch, read or hear takes を.', の: 'の links two nouns (“X’s Y”); here a noun is followed by a verb.' }, examples: [
    { ja: 'ニュースを見ます。', en: 'I watch the news.', at: 4, wrong: ['に', 'の'], build: 'ニュース|を|見ます' },
    { ja: '漫画を読みます。', en: 'I read comic books.', at: 2, wrong: ['に', 'の'], build: '漫画|を|読みます' },
    { ja: 'ロックを聞きます。', en: 'I listen to rock.', at: 3, wrong: ['に', 'の'], build: 'ロック|を|聞きます' } ] },
  { id: 'no', kind: 'particle', particle: 'の', title: 'Of / ’s', rule: 'Links two nouns: “X’s Y” or “the Y of X”.',
    why: { を: 'を comes before a verb. Here two nouns are joined, which needs の.', に: 'に marks a place you go to or a time. Joining two nouns needs の.' }, examples: [
    { ja: 'わたしの本はここです。', en: 'My book is here.', at: 3, wrong: ['を', 'に'], build: 'わたし|の|本|は|ここ|です' },
    { ja: '日本の大学です。', en: 'It is a university in Japan.', at: 2, wrong: ['を', 'に'], build: '日本|の|大学|です' },
    { ja: '地下鉄の切符です。', en: 'It is a subway ticket.', at: 3, wrong: ['を', 'に'], build: '地下鉄|の|切符|です' } ] },
  { id: 'ga', kind: 'particle', particle: 'が', title: 'Subject / like', rule: 'Marks the subject. With 好き (like) it marks the thing you like.',
    why: { に: 'With 好き, the thing you like takes が, not に.', の: 'の would join two nouns, but 好き is not a noun you own.' }, examples: [
    { ja: 'わたしは野球が好きです。', en: 'I like baseball.', at: 6, wrong: ['に', 'の'], build: 'わたし|は|野球|が|好き|です' },
    { ja: 'バスケットボールが好きです。', en: 'I like basketball.', at: 8, wrong: ['に', 'の'], build: 'バスケットボール|が|好き|です' },
    { ja: 'わたしは映画が好きです。', en: 'I like movies.', at: 6, wrong: ['に', 'の'], build: 'わたし|は|映画|が|好き|です' } ] },
  { id: 'mo', kind: 'particle', particle: 'も', title: 'Also', rule: 'Means “also” or “too”. It takes the place of は or を.',
    why: { に: 'に marks a place or a time; “too” is も.', の: 'の joins two nouns; “too” is も.', を: 'The English says “too”, so も replaces を.' }, examples: [
    { ja: 'ジャズも聞きます。', en: 'I listen to jazz too.', at: 3, wrong: ['に', 'の'], build: 'ジャズ|も|聞きます' },
    { ja: 'カレーも好きです。', en: 'I like curry too.', at: 3, wrong: ['に', 'の'], build: 'カレー|も|好き|です' },
    { ja: '友達も学生です。', en: 'My friend is a student too.', at: 2, wrong: ['を', 'に'], build: '友達|も|学生|です' } ] },
  { id: 'to', kind: 'particle', particle: 'と', title: 'And', rule: 'Means “and” between nouns. Use it between each item in a list.',
    why: { を: 'を marks the object of a verb; between two things in a list you need と.', に: 'に marks a place or a time; “and” between nouns is と.' }, examples: [
    { ja: '手袋と帽子とコートです。', en: 'It is gloves, a hat and a coat.', at: 2, wrong: ['を', 'に'], build: '手袋|と|帽子|と|コート|です' },
    { ja: '地図とパスポートです。', en: 'It is a map and a passport.', at: 2, wrong: ['を', 'に'], build: '地図|と|パスポート|です' },
    { ja: 'ご飯と水です。', en: 'It is rice and water.', at: 2, wrong: ['を', 'に'], build: 'ご飯|と|水|です' } ] },
  { id: 'ka', kind: 'particle', particle: 'か', title: 'Question', rule: 'Put it at the end of a sentence to make a question. Nothing else changes.',
    why: { を: 'を never ends a sentence. A question ends with か.', に: 'に never ends a sentence. A question ends with か.' }, examples: [
    { ja: 'ホテルはどこですか？', en: 'Where is the hotel?', at: 8, wrong: ['を', 'に'], build: 'ホテル|は|どこ|です|か' },
    { ja: 'あなたは学生ですか？', en: 'Are you a student?', at: 8, wrong: ['を', 'に'], build: 'あなた|は|学生|です|か' },
    { ja: 'これは雑誌ですか？', en: 'Is this a magazine?', at: 7, wrong: ['を', 'に'], build: 'これ|は|雑誌|です|か' } ] },
  { id: 'ni', kind: 'particle', particle: 'に', title: 'To / at (time)', rule: 'Marks a destination or a point in time. With 行きます (go) it is the place you go to.',
    why: { を: 'With 行きます (go), the place you go to takes に, not を.', の: 'の joins two nouns; before a verb like 行きます you need に.' }, examples: [
    { ja: '日本に行きます。', en: 'I go to Japan.', at: 2, wrong: ['を', 'の'], build: '日本|に|行きます' },
    { ja: '二時に行きます。', en: 'I will go at two o’clock.', at: 2, wrong: ['を', 'の'], build: '二時|に|行きます' },
    { ja: 'ホテルに行きます。', en: 'I go to the hotel.', at: 3, wrong: ['を', 'の'], build: 'ホテル|に|行きます' } ] },
  { id: 'de', kind: 'particle', particle: 'で', title: 'At / by', rule: 'Marks where an action happens, or the means you use: “at”, “in”, “by”.',
    why: { を: 'を marks what you eat or watch. Where it happens, or how you travel, takes で.', に: 'に is where you go to. Where an action happens takes で.', の: 'の joins two nouns; how you travel takes で.' }, examples: [
    { ja: 'ホテルでご飯を食べます。', en: 'I eat a meal at the hotel.', at: 3, wrong: ['を', 'に'], build: 'ホテル|で|ご飯|を|食べます' },
    { ja: 'ここで映画を見ます。', en: 'I watch a movie here.', at: 2, wrong: ['を', 'に'], build: 'ここ|で|映画|を|見ます' },
    { ja: '地下鉄で行きます。', en: 'I go by subway.', at: 3, wrong: ['を', 'の'], build: '地下鉄|で|行きます' } ] },

  // ---- sentence endings ----
  { id: 'desu', kind: 'ending', particle: 'です', title: 'Is (polite)', rule: 'Ends a sentence politely after a noun or adjective: A は B です means “A is B”.',
    why: { ます: 'ます goes after a verb (見ます, 食べます). After a noun like 学生 you need です.', を: 'を needs a verb after it, and the sentence has none.' }, examples: [
    { ja: 'わたしは学生です。', en: 'I am a student.', at: 6, len: 2, wrong: ['ます', 'を'], build: 'わたし|は|学生|です' },
    { ja: 'これは本です。', en: 'This is a book.', at: 4, len: 2, wrong: ['ます', 'を'], build: 'これ|は|本|です' },
    { ja: 'ホテルはここです。', en: 'The hotel is here.', at: 6, len: 2, wrong: ['ます', 'を'], build: 'ホテル|は|ここ|です' } ] },
  { id: 'masen', kind: 'ending', particle: 'ません', title: 'Don’t (verbs)', rule: 'Change ます to ません to say you do not do something: 食べます (eat) → 食べません (don’t eat).',
    why: { ます: 'ます is the positive: “I do”. The English says “don’t”, so it is ません.', ました: 'ました is the past: “I did”. The English says “don’t”, so it is ません.' }, examples: [
    { ja: 'お茶を飲みません。', en: 'I don’t drink tea.', at: 5, len: 3, wrong: ['ます', 'ました'], build: 'お茶|を|飲みません' },
    { ja: '肉を食べません。', en: 'I don’t eat meat.', at: 4, len: 3, wrong: ['ます', 'ました'], build: '肉|を|食べません' },
    { ja: 'テレビを見ません。', en: 'I don’t watch TV.', at: 5, len: 3, wrong: ['ます', 'ました'], build: 'テレビ|を|見ません' } ] },
  { id: 'mashita', kind: 'ending', particle: 'ました', title: 'Did (verbs, past)', rule: 'Change ます to ました for the past: 見ます (watch) → 見ました (watched).',
    why: { ます: 'ます is now or usually. The English is in the past, so it is ました.', ません: 'ません is “don’t”. The English says it happened, so it is ました.' }, examples: [
    { ja: '映画を見ました。', en: 'I watched a movie.', at: 4, len: 3, wrong: ['ます', 'ません'], build: '映画|を|見ました' },
    { ja: '本を読みました。', en: 'I read a book (yesterday).', at: 4, len: 3, wrong: ['ます', 'ません'], build: '本|を|読みました' },
    { ja: '昨日、すしを食べました。', en: 'I ate sushi yesterday.', at: 8, len: 3, wrong: ['ます', 'ません'], build: '昨日|すし|を|食べました' } ] },
  { id: 'janai', kind: 'ending', particle: 'じゃないです', title: 'Is not (nouns)', rule: 'After a noun, じゃないです means “is not”: 学生じゃないです = (I) am not a student.',
    why: { です: 'です is “is”. The English says “not”, so it is じゃないです.', ません: 'ません goes after a verb. After a noun, “not” is じゃないです.' }, examples: [
    { ja: 'わたしは学生じゃないです。', en: 'I am not a student.', at: 6, len: 6, wrong: ['です', 'ません'], build: 'わたし|は|学生|じゃないです' },
    { ja: 'これは水じゃないです。', en: 'This is not water.', at: 4, len: 6, wrong: ['です', 'ません'], build: 'これ|は|水|じゃないです' },
    { ja: '今日は休みじゃないです。', en: 'Today is not a day off.', at: 5, len: 6, wrong: ['です', 'ません'], build: '今日|は|休み|じゃないです' } ] },
  { id: 'deshita', kind: 'ending', particle: 'でした', title: 'Was (nouns)', rule: 'です becomes でした in the past: 雨です (it is rainy) → 雨でした (it was rainy).',
    why: { です: 'です is now. The English says “was”, so it is でした.', ました: 'ました goes after a verb. After a noun or a な-word like 親切, the past is でした.' }, examples: [
    { ja: '昨日は雨でした。', en: 'It was rainy yesterday.', at: 4, len: 3, wrong: ['です', 'ました'], build: '昨日|は|雨|でした' },
    { ja: 'テストは昨日でした。', en: 'The test was yesterday.', at: 6, len: 3, wrong: ['です', 'ました'], build: 'テスト|は|昨日|でした' },
    { ja: '先生は親切でした。', en: 'The teacher was kind.', at: 5, len: 3, wrong: ['です', 'ました'], build: '先生|は|親切|でした' } ] },
  { id: 'kunai', kind: 'ending', particle: 'くない', title: 'Not (い-adjectives)', rule: 'For い-adjectives, drop the last い and add くないです: 大きい (big) → 大きくないです (not big).',
    why: { いじゃない: 'A common mistake: じゃない is for nouns. An い-adjective swaps its い for くない.', ない: 'The い is not simply dropped: it turns into く, then ない.' }, examples: [
    { ja: 'この部屋は大きくないです。', en: 'This room is not big.', at: 7, len: 3, wrong: ['いじゃない', 'ない'], build: 'この|部屋|は|大きくないです' },
    { ja: '今日は寒くないです。', en: 'It is not cold today.', at: 4, len: 3, wrong: ['いじゃない', 'ない'], build: '今日|は|寒くないです' },
    { ja: 'このラーメンは高くないです。', en: 'This ramen is not expensive.', at: 8, len: 3, wrong: ['いじゃない', 'ない'], build: 'この|ラーメン|は|高くないです' } ] },
];

/**
 * Three more sentences per lesson, used when a finished lesson comes back in the daily reviews, so it is the rule that is
 * remembered and not the three examples. Same shape as the examples above; the lesson screen does not show them.
 */
const MORE: Record<string, GrammarExample[]> = {
  wa: [
    { ja: '空港はあそこです。', en: 'The airport is over there.', at: 2, wrong: ['を', 'に'], build: '空港|は|あそこ|です' },
    { ja: '傘は白いです。', en: 'The umbrella is white.', at: 1, wrong: ['を', 'に'], build: '傘|は|白い|です' },
    { ja: '町は賑やかです。', en: 'The town is lively.', at: 1, wrong: ['を', 'に'], build: '町|は|賑やか|です' },
  ],
  o: [
    { ja: 'よく本を読みます。', en: 'I often read books.', at: 3, wrong: ['に', 'の'], build: 'よく|本|を|読みます' },
    { ja: 'ときどき映画を見ます。', en: 'I sometimes watch movies.', at: 6, wrong: ['に', 'の'], build: 'ときどき|映画|を|見ます' },
    { ja: '水を飲みます。', en: 'I drink water.', at: 1, wrong: ['に', 'の'], build: '水|を|飲みます' },
  ],
  no: [
    { ja: '日本のアニメです。', en: 'It is Japanese anime.', at: 2, wrong: ['を', 'に'], build: '日本|の|アニメ|です' },
    { ja: 'ブラジルの友達です。', en: 'It is a friend from Brazil.', at: 4, wrong: ['を', 'に'], build: 'ブラジル|の|友達|です' },
    { ja: 'イギリスの雑誌です。', en: 'It is a magazine from Britain.', at: 4, wrong: ['を', 'に'], build: 'イギリス|の|雑誌|です' },
  ],
  ga: [
    { ja: 'わたしは猫が好きです。', en: 'I like cats.', at: 5, wrong: ['に', 'の'], build: 'わたし|は|猫|が|好き|です' },
    { ja: 'アニメが好きです。', en: 'I like anime.', at: 3, wrong: ['に', 'の'], build: 'アニメ|が|好き|です' },
    { ja: '日本語が好きです。', en: 'I like Japanese.', at: 3, wrong: ['に', 'の'], build: '日本語|が|好き|です' },
  ],
  mo: [
    { ja: 'わたしも行きます。', en: 'I will go too.', at: 3, wrong: ['に', 'の'], build: 'わたし|も|行きます' },
    { ja: 'これも本です。', en: 'This is a book too.', at: 2, wrong: ['を', 'に'], build: 'これ|も|本|です' },
    { ja: '水も飲みます。', en: 'I drink water too.', at: 1, wrong: ['に', 'の'], build: '水|も|飲みます' },
  ],
  to: [
    { ja: 'ピザとケーキです。', en: 'It is pizza and cake.', at: 2, wrong: ['を', 'に'], build: 'ピザ|と|ケーキ|です' },
    { ja: 'デパートとコンビニはここです。', en: 'The department store and the convenience store are here.', at: 4, wrong: ['を', 'に'], build: 'デパート|と|コンビニ|は|ここ|です' },
    { ja: 'パンと卵を食べます。', en: 'I eat bread and eggs.', at: 2, wrong: ['を', 'に'], build: 'パン|と|卵|を|食べます' },
  ],
  ka: [
    { ja: 'これは何ですか？', en: 'What is this?', at: 6, wrong: ['を', 'に'], build: 'これ|は|何|です|か' },
    { ja: 'お茶を飲みますか？', en: 'Do you drink tea?', at: 7, wrong: ['を', 'に'], build: 'お茶|を|飲みます|か' },
    { ja: '今、何時ですか？', en: 'What time is it now?', at: 6, wrong: ['を', 'に'], build: '今|何時|です|か' },
  ],
  ni: [
    { ja: '学校に行きます。', en: 'I go to school.', at: 2, wrong: ['を', 'の'], build: '学校|に|行きます' },
    { ja: '明日、東京に行きます。', en: 'I will go to Tokyo tomorrow.', at: 5, wrong: ['を', 'の'], build: '明日|東京|に|行きます' },
    { ja: 'デパートに行きます。', en: 'I go to the department store.', at: 4, wrong: ['を', 'の'], build: 'デパート|に|行きます' },
  ],
  de: [
    { ja: 'バスで行きます。', en: 'I go by bus.', at: 2, wrong: ['を', 'の'], build: 'バス|で|行きます' },
    { ja: 'レストランで食べます。', en: 'I eat at a restaurant.', at: 5, wrong: ['を', 'に'], build: 'レストラン|で|食べます' },
    { ja: 'ここで待ちます。', en: 'I wait here.', at: 2, wrong: ['を', 'に'], build: 'ここ|で|待ちます' },
  ],
  desu: [
    { ja: '一時半です。', en: 'It is half past one.', at: 3, len: 2, wrong: ['ます', 'を'], build: '一時半|です' },
    { ja: 'あの人は弁護士です。', en: 'That person is a lawyer.', at: 7, len: 2, wrong: ['ます', 'を'], build: 'あの|人|は|弁護士|です' },
    { ja: 'これは雑誌です。', en: 'This is a magazine.', at: 5, len: 2, wrong: ['ます', 'を'], build: 'これ|は|雑誌|です' },
  ],
  masen: [
    { ja: 'コーヒーを飲みません。', en: 'I don’t drink coffee.', at: 7, len: 3, wrong: ['ます', 'ました'], build: 'コーヒー|を|飲みません' },
    { ja: '今日は行きません。', en: 'I am not going today.', at: 5, len: 3, wrong: ['ます', 'ました'], build: '今日|は|行きません' },
    { ja: '漫画を読みません。', en: 'I don’t read comic books.', at: 5, len: 3, wrong: ['ます', 'ました'], build: '漫画|を|読みません' },
  ],
  mashita: [
    { ja: '水を飲みました。', en: 'I drank water.', at: 4, len: 3, wrong: ['ます', 'ません'], build: '水|を|飲みました' },
    { ja: '昨日、東京に行きました。', en: 'I went to Tokyo yesterday.', at: 8, len: 3, wrong: ['ます', 'ません'], build: '昨日|東京|に|行きました' },
    { ja: '音楽を聞きました。', en: 'I listened to music.', at: 5, len: 3, wrong: ['ます', 'ません'], build: '音楽|を|聞きました' },
  ],
  janai: [
    { ja: 'わたしは先生じゃないです。', en: 'I am not a teacher.', at: 6, len: 6, wrong: ['です', 'ません'], build: 'わたし|は|先生|じゃないです' },
    { ja: 'ここは駅じゃないです。', en: 'This is not the station.', at: 4, len: 6, wrong: ['です', 'ません'], build: 'ここ|は|駅|じゃないです' },
    { ja: 'それは本じゃないです。', en: 'That is not a book.', at: 4, len: 6, wrong: ['です', 'ません'], build: 'それ|は|本|じゃないです' },
  ],
  deshita: [
    { ja: '昨日は休みでした。', en: 'Yesterday was a day off.', at: 5, len: 3, wrong: ['です', 'ました'], build: '昨日|は|休み|でした' },
    { ja: '町は静かでした。', en: 'The town was quiet.', at: 4, len: 3, wrong: ['です', 'ました'], build: '町|は|静か|でした' },
    { ja: 'とてもきれいでした。', en: 'It was very pretty.', at: 6, len: 3, wrong: ['です', 'ました'], build: 'とても|きれい|でした' },
  ],
  kunai: [
    { ja: 'この本は面白くないです。', en: 'This book is not interesting.', at: 6, len: 3, wrong: ['いじゃない', 'ない'], build: 'この|本|は|面白くないです' },
    { ja: '部屋は明るくないです。', en: 'The room is not bright.', at: 5, len: 3, wrong: ['いじゃない', 'ない'], build: '部屋|は|明るくないです' },
    { ja: 'このかばんは小さくないです。', en: 'This bag is not small.', at: 8, len: 3, wrong: ['いじゃない', 'ない'], build: 'この|かばん|は|小さくないです' },
  ],
};
/** Every sentence a review can use: the lesson's own three and three it has not shown. */
export const reviewExamples = (lesson: GrammarLesson): GrammarExample[] => [...lesson.examples, ...(MORE[lesson.id] ?? [])];

export const GRAMMAR_GROUPS: { kind: GrammarLesson['kind']; title: string; intro: string }[] = [
  { kind: 'particle', title: 'Particles', intro: 'The small words that show what each word does in a sentence.' },
  { kind: 'ending', title: 'Sentence endings', intro: 'How a polite sentence ends: is, is not, was, do, don’t, did.' },
];

const lenOf = (e: GrammarExample) => e.len ?? 1;
export const blankOf = (e: GrammarExample) => `${e.ja.slice(0, e.at)}＿＿${e.ja.slice(e.at + lenOf(e))}`;
/** The taught part of the sentence (a particle, or an ending such as ません). */
export const particleOf = (e: GrammarExample) => e.ja.slice(e.at, e.at + lenOf(e));
export const beforeOf = (e: GrammarExample) => e.ja.slice(0, e.at);
export const afterOf = (e: GrammarExample) => e.ja.slice(e.at + lenOf(e));

export interface GrammarQuestion { example: GrammarExample; options: string[]; answer: string }
/** The check for one lesson: each example once, options shuffled. */
export const grammarCheck = (lesson: GrammarLesson, rng: Rng): GrammarQuestion[] =>
  shuffle(lesson.examples, rng).map((example) => ({ example, answer: particleOf(example), options: shuffle([particleOf(example), ...example.wrong], rng) }));

/** A sentence without its punctuation: what the tiles must spell. */
export const plainOf = (ja: string) => ja.replace(/[。、？！?!\s]/g, '');
export const tilesOf = (e: { build: string }) => e.build.split('|');

export interface BuildQuestion { ja: string; en: string; answer: string[]; tiles: string[] }
/** Tiles in a shuffled order that is never already the answer (unless the sentence is a single tile). */
export function buildQuestion(s: { ja: string; en: string; build: string }, rng: Rng): BuildQuestion {
  const answer = tilesOf(s);
  let tiles = shuffle(answer, rng);
  for (let i = 0; i < 6 && answer.length > 1 && tiles.join('|') === answer.join('|'); i++) tiles = shuffle(answer, rng);
  if (answer.length > 1 && tiles.join('|') === answer.join('|')) tiles = [...answer.slice(1), answer[0]!];
  return { ja: s.ja, en: s.en, answer, tiles };
}
/** Right when the tiles spell the sentence: two tiles with the same text (と … と) may be swapped. */
export const buildIsRight = (q: BuildQuestion, picked: string[]) => picked.join('') === q.answer.join('');
/** The "build it" round of a lesson: two of its examples. */
export const grammarBuild = (lesson: GrammarLesson, rng: Rng): BuildQuestion[] => shuffle(lesson.examples, rng).slice(0, 2).map((e) => buildQuestion(e, rng));
/** Questions in one lesson: the check plus the build round. */
export const lessonTotal = (lesson: GrammarLesson) => lesson.examples.length + Math.min(2, lesson.examples.length);
