import { shuffle, type Rng } from './distractors';

/**
 * Particle lessons. Each has a one-line rule, three example sentences (all with recordings) and a check:
 * the particle is blanked out and the learner picks it from three options. `wrong` lists options that are clearly
 * ungrammatical in that spot (chosen by hand: は, が and も often fit the same blank, so they are never offered as wrong answers),
 * and the English line says which one is meant.
 */
export interface GrammarExample { ja: string; en: string; at: number; wrong: [string, string] }
export interface GrammarLesson { id: string; particle: string; sound?: string; title: string; rule: string; examples: GrammarExample[] }

export const GRAMMAR: GrammarLesson[] = [
  { id: 'wa', particle: 'は', sound: 'wa', title: 'Topic', rule: 'Marks what the sentence is about: “as for …”. Written は, but said “wa”.', examples: [
    { ja: 'わたしは学生です。', en: 'I am a student.', at: 3, wrong: ['を', 'に'] },
    { ja: '友達は医者です。', en: 'My friend is a doctor.', at: 2, wrong: ['を', 'に'] },
    { ja: 'カナダは大きいです。', en: 'Canada is big.', at: 3, wrong: ['を', 'に'] } ] },
  { id: 'o', particle: 'を', sound: 'o', title: 'Object', rule: 'Marks the thing an action is done to. Written を, but said “o”.', examples: [
    { ja: 'ニュースを見ます。', en: 'I watch the news.', at: 4, wrong: ['に', 'の'] },
    { ja: '漫画を読みます。', en: 'I read comic books.', at: 2, wrong: ['に', 'の'] },
    { ja: 'ロックを聞きます。', en: 'I listen to rock.', at: 3, wrong: ['に', 'の'] } ] },
  { id: 'no', particle: 'の', title: 'Of / ’s', rule: 'Links two nouns: “X’s Y” or “the Y of X”.', examples: [
    { ja: 'わたしの本はここです。', en: 'My book is here.', at: 3, wrong: ['を', 'に'] },
    { ja: '日本の大学です。', en: 'It is a university in Japan.', at: 2, wrong: ['を', 'に'] },
    { ja: '地下鉄の切符です。', en: 'It is a subway ticket.', at: 3, wrong: ['を', 'に'] } ] },
  { id: 'ga', particle: 'が', title: 'Subject / like', rule: 'Marks the subject. With 好き (like) it marks the thing you like.', examples: [
    { ja: 'わたしは野球が好きです。', en: 'I like baseball.', at: 6, wrong: ['に', 'の'] },
    { ja: 'バスケットボールが好きです。', en: 'I like basketball.', at: 8, wrong: ['に', 'の'] },
    { ja: 'わたしは映画が好きです。', en: 'I like movies.', at: 6, wrong: ['に', 'の'] } ] },
  { id: 'mo', particle: 'も', title: 'Also', rule: 'Means “also” or “too”. It takes the place of は or を.', examples: [
    { ja: 'ジャズも聞きます。', en: 'I listen to jazz too.', at: 3, wrong: ['に', 'の'] },
    { ja: 'カレーも好きです。', en: 'I like curry too.', at: 3, wrong: ['に', 'の'] },
    { ja: '友達も学生です。', en: 'My friend is a student too.', at: 2, wrong: ['を', 'に'] } ] },
  { id: 'to', particle: 'と', title: 'And', rule: 'Means “and” between nouns. Use it between each item in a list.', examples: [
    { ja: '手袋と帽子とコートです。', en: 'It is gloves, a hat and a coat.', at: 2, wrong: ['を', 'に'] },
    { ja: '地図とパスポートです。', en: 'It is a map and a passport.', at: 2, wrong: ['を', 'に'] },
    { ja: 'ご飯と水です。', en: 'It is rice and water.', at: 2, wrong: ['を', 'に'] } ] },
  { id: 'ka', particle: 'か', title: 'Question', rule: 'Put it at the end of a sentence to make a question. Nothing else changes.', examples: [
    { ja: 'ホテルはどこですか？', en: 'Where is the hotel?', at: 8, wrong: ['を', 'に'] },
    { ja: 'あなたは学生ですか？', en: 'Are you a student?', at: 8, wrong: ['を', 'に'] },
    { ja: 'これは雑誌ですか？', en: 'Is this a magazine?', at: 7, wrong: ['を', 'に'] } ] },
  { id: 'ni', particle: 'に', title: 'To / at (time)', rule: 'Marks a destination or a point in time. With 行きます (go) it is the place you go to.', examples: [
    { ja: '日本に行きます。', en: 'I go to Japan.', at: 2, wrong: ['を', 'の'] },
    { ja: '二時に行きます。', en: 'I will go at two o’clock.', at: 2, wrong: ['を', 'の'] },
    { ja: 'ホテルに行きます。', en: 'I go to the hotel.', at: 3, wrong: ['を', 'の'] } ] },
  { id: 'de', particle: 'で', title: 'At / by', rule: 'Marks where an action happens, or the means you use: “at”, “in”, “by”.', examples: [
    { ja: 'ホテルでご飯を食べます。', en: 'I eat a meal at the hotel.', at: 3, wrong: ['を', 'に'] },
    { ja: 'ここで映画を見ます。', en: 'I watch a movie here.', at: 2, wrong: ['を', 'に'] },
    { ja: '地下鉄で行きます。', en: 'I go by subway.', at: 3, wrong: ['を', 'の'] } ] },
];

export const blankOf = (e: GrammarExample) => `${e.ja.slice(0, e.at)}＿＿${e.ja.slice(e.at + 1)}`;
export const particleOf = (e: GrammarExample) => e.ja[e.at]!;

export interface GrammarQuestion { example: GrammarExample; options: string[]; answer: string }
/** The check for one lesson: each example once, options shuffled. */
export const grammarCheck = (lesson: GrammarLesson, rng: Rng): GrammarQuestion[] =>
  shuffle(lesson.examples, rng).map((example) => ({ example, answer: particleOf(example), options: shuffle([particleOf(example), ...example.wrong], rng) }));
