import { useMemo } from 'preact/hooks';
import { useApp } from '../app/state';
import { weakWordItems, wordForms } from '../domain/wordForm';
import { isWordDue } from '../domain/wordSchedule';
import type { KanaTone } from '../domain/kanaPlan';
import type { SessionItem } from './Session';

export const useWordForms = () => { const { words, attempts } = useApp(); return useMemo(() => wordForms(words, attempts), [words, attempts]); };

const WORD: Record<KanaTone, string> = { none: 'not answered yet', red: 'needs work', yellow: 'getting there', green: 'going well' };
/** A small coloured dot for a word's recent form. Renders nothing for words never answered. */
export function FormDot({ tone }: { tone: KanaTone | undefined }) {
  if (!tone || tone === 'none') return <i class="fdot" aria-label="not answered yet" />;
  return <i class={`fdot t-${tone}`} role="img" aria-label={WORD[tone]} />;
}

/** Counts of red / yellow / green words and a one-tap practice of the weak ones. */
export function WordFormStrip({ onStart }: { onStart: (title: string, items: SessionItem[]) => void }) {
  const { attempts, schedule } = useApp();
  const forms = useWordForms();
  const n = (t: KanaTone) => [...forms.values()].filter((f) => f.tone === t).length;
  const red = n('red'), yellow = n('yellow'), green = n('green');
  const items = useMemo(() => weakWordItems(forms, attempts).map((i) => ({ ...i, promote: isWordDue(schedule.get(i.wordId), Date.now()) })), [forms, attempts, schedule]);
  if (red + yellow + green === 0) return null;
  return (
    <div class="formstrip" data-wordform="">
      <div class="counts" role="group" aria-label={`${red} need work, ${yellow} getting there, ${green} going well`}>
        <span class="t-red"><i />{red} need work</span><span class="t-yellow"><i />{yellow} getting there</span><span class="t-green"><i />{green} good</span>
      </div>
      {items.length > 0 && (
        <button class="drill wide" name="practise-weak-words" onClick={() => onStart(red ? 'Weak words' : 'Words to steady', items)}>
          <span class="glyph" lang="ja" aria-hidden="true">弱</span>
          <span><b>{red ? 'Weak words' : 'Words to steady'}</b><small>{red ? 'The ones you keep missing, first' : 'Almost there, a little more practice'}</small></span><span class="m">{items.length}</span>
        </button>
      )}
    </div>
  );
}
