import { Icon } from '../app/icons';
import type { Word } from '../domain/types';

export interface Side { text: string; reading?: string; meaning: string; say?: () => void }

/** After a wrong pick the card splits: what was asked on the left, what was picked on the right, each with its sound. */
export function Versus({ asked, picked }: { asked: Side; picked: Side }) {
  const half = (label: string, s: Side) => (
    <div class={`half${s.text.length > 5 ? ' long' : ''}`}>
      <small>{label}</small>
      <div class="w" lang="ja">{s.text}</div>
      {s.reading && s.reading !== s.text && <div class="m" lang="ja">{s.reading}</div>}
      <div class="en">{s.meaning}</div>
      {s.say && <button type="button" class="say-inline" aria-label={`Hear ${s.text}`} onClick={s.say}><Icon name="speaker" size={18} /></button>}
    </div>
  );
  return <>{half('Asked', asked)}{half('You picked', picked)}</>;
}

/** The word behind a wrong option, if the option was a word's meaning or its spelling. */
export const pickedWord = (words: Word[], answer: Word, option: string, optionsJa: boolean): Word | undefined =>
  words.find((x) => !x.deletedAt && x.id !== answer.id && (optionsJa ? x.text === option : x.meaning === option));
export const wordSide = (w: Word, say?: (w: Word) => void): Side => ({ text: w.text, reading: w.reading, meaning: w.meaning, say: say && (() => say(w)) });
