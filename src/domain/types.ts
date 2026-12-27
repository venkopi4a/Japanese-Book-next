export type Skill = 'recognition' | 'recall' | 'reading' | 'listening' | 'sound' | 'gap' | 'spelling' | 'dictation' | 'forms' | 'kanji';
export const SKILLS: Skill[] = ['recognition', 'recall', 'reading', 'listening', 'sound', 'gap', 'spelling', 'dictation', 'forms', 'kanji'];
/** Skills answered by typing Japanese. */
export const isTypedSkill = (s: Skill) => s === 'spelling' || s === 'dictation' || s === 'forms';
/**
 * Skills about a pattern (how verbs change, how a kanji looks), not about remembering this one word. They never change a word's
 * level or colour, and a miss brings the word back tomorrow without halving its step: not knowing 飲まなかった, or taking 持つ for
 * 待つ, does not mean the word is forgotten.
 */
export const isPatternSkill = (s: Skill) => s === 'forms' || s === 'kanji';
/** Skills where the learner hears the word and does not see it. */
export const isAudioSkill = (s: Skill) => s === 'listening' || s === 'sound' || s === 'dictation';

export type WordKind = 'kanji' | 'word' | 'expression' | 'verb' | 'adjective' | 'noun' | 'particle' | 'grammar';

export interface Example { ja: string; en: string }

export interface Word {
  id: string;
  kind: WordKind;
  text: string;          // as written: kanji, kana or a mix
  reading: string;       // kana, in the script the word is normally written in
  meaning: string;
  topic: string | null;
  unit: string | null;   // optional lesson or unit label
  note: string | null;
  examples: Example[];
  accepted: string[];    // extra written forms accepted as correct spelling
  source: 'library' | 'user' | 'photo';
  libraryId: string | null;
  photoId: string | null;  // the photo this word was read from, if it was kept
  favourite: boolean;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}

/** Words the learner added (typed, looked up, from a photo), as opposed to the starter library. */
export const isOwn = (w: Pick<Word, 'source'>): boolean => w.source !== 'library';

export interface SkillState {
  wordId: string;
  skill: Skill;
  box: number;           // 0 to 6
  dueAt: number;         // epoch ms
  correct: number;       // first-try correct answers
  lapses: number;
  introducedAt: number;
  lastAt: number | null;
  lastCorrect: boolean | null;
}

export type ExerciseType =
  | 'flashcard' | 'meaning-mc' | 'recall-mc' | 'reading-mc' | 'reading-type' | 'listening-mc' | 'sound-mc' | 'gap-mc' | 'spelling-type' | 'dictation-type' | 'form-type' | 'kanji-mc' | 'romaji-type'
  | 'kana-sound-mc' | 'kana-listen-mc';

export type MistakeKind =
  | 'dakuten' | 'handakuten' | 'small-kana' | 'long-vowel' | 'script' | 'confusable' | 'substitution' | 'missing' | 'extra';

export interface MistakeDetail {
  kind: MistakeKind;
  expected: string | null;
  got: string | null;
  index: number;
}

// Append-only: attempts are never edited or deleted.
export interface Attempt {
  id: string;
  wordId: string;
  sessionId: string;
  ts: number;
  exercise: ExerciseType;
  skill: Skill;
  shown: string;
  expected: string;
  submitted: string;
  correct: boolean;
  firstTry: boolean;
  boxBefore: number | null;
  responseMs: number | null;
  mistakes: MistakeDetail[];
  options: string[] | null;
  appVersion: string;
  deviceId: string;
}
