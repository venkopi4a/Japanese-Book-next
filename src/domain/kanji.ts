/** One kanji: [strokes, school grade (0 = none), old JLPT level (0 = none, 4 = easiest), meanings, on readings, kun readings]. */
export type KanjiInfo = [number, number, number, string[], string[], string[]];
export type KanjiTable = Record<string, KanjiInfo>;

const KANJI = /[一-鿿㐀-䶿]/g;

/** The distinct kanji in a piece of text, in order. */
export function kanjiIn(text: string): string[] {
  return [...new Set(text.match(KANJI) ?? [])];
}

export interface KanjiCard { char: string; strokes: number; grade: number; jlpt: number; meanings: string[]; on: string[]; kun: string[] }

/** Cards for the kanji of a word, skipping any the table does not know. */
export function kanjiCards(text: string, table: KanjiTable): KanjiCard[] {
  return kanjiIn(text).flatMap((char) => {
    const k = table[char];
    return k ? [{ char, strokes: k[0], grade: k[1], jlpt: k[2], meanings: k[3], on: k[4], kun: k[5] }] : [];
  });
}

export const gradeLabel = (grade: number) => (grade >= 1 && grade <= 6 ? `taught in school year ${grade}` : grade >= 8 ? 'common, taught in junior high' : '');
