import { useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { Icon } from '../app/icons';
import { romajiOf } from '../app/exercise';
import { speak, speechSupported } from '../app/speech';
import { formCue, formName, inflect } from '../domain/formDrill';
import type { Word } from '../domain/types';

/** The table on a word's page: how a verb or an adjective changes. The four everyday forms first, the rest on a tap. */
export function WordForms({ word }: { word: Word }) {
  const { settings } = useApp();
  const [all, setAll] = useState(false);
  const x = inflect(word);
  if (!x) return null;
  const list = all ? x.ask : x.ask.slice(0, 4);
  return (
    <div data-forms="">
      <h2 style="margin-top:22px">Forms</h2>
      {x.base && <div class="row"><span class="m" style="font-size:15px">Dictionary form</span><span class="j" lang="ja" style="font-size:19px">{x.base}</span></div>}
      {list.map((f) => {
        const r = x.forms[f]!;
        return (
          <div class="row form-row" key={f}>
            <span><span class="m">{formName(f)}</span><br />{formCue(word, x, f)}</span>
            <span class="form-ja"><span><span class="j" lang="ja">{r.text}</span><br /><span class="m roma">{romajiOf(r.reading)}</span></span>
              {speechSupported() && <button class="say-inline" aria-label={`Hear ${r.text}`} onClick={() => speak(r.reading, settings.speechRate)}><Icon name="speaker" size={18} /></button>}</span>
          </div>
        );
      })}
      {x.ask.length > 4 && <button class="link" style="margin-top:8px" onClick={() => setAll(!all)}>{all ? 'Show fewer forms' : `Show all ${x.ask.length} forms`}</button>}
    </div>
  );
}
