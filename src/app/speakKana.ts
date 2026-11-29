import { KANA_EXAMPLES } from '../domain/kanaExamples';
import { speak, speakSequence } from './speech';

/** Says a kana slowly, then (for basic hiragana) its example word, so the sound is heard inside a real word. */
export function speakKana(char: string, rate = 0.9) {
  const ex = KANA_EXAMPLES[char];
  if (ex) speakSequence([char, ex[0]], rate); else speak(char, rate);
}
