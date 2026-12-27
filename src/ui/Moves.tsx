import { useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { daysText, type Move } from '../domain/moves';

const FIRST = 5;
/** The end of a round, in words rather than points: 食べる could wait 4 days, now it waits 8. */
export function Moves({ moves }: { moves: Move[] }) {
  const { words } = useApp();
  const [all, setAll] = useState(false);
  const up = moves.filter((m) => !m.back), back = moves.length - up.length;
  if (!moves.length) return null;
  const shown = all ? moves : moves.slice(0, FIRST);
  return (
    <div class="section" data-moves=""><h2>{up.length ? `${up.length} ${up.length === 1 ? 'word' : 'words'} can wait longer` : 'These come back tomorrow'}</h2>
      <p class="m" style="margin:0 0 8px">{up.length ? `The longer a word can wait, the better you know it.${back ? ` ${back} ${back === 1 ? 'comes' : 'come'} back tomorrow.` : ''}` : 'Seeing them again soon is what makes them stick.'}</p>
      <div class="card moves">
        {shown.map((m) => { const w = words.find((x) => x.id === m.wordId); return w && (
          <div key={m.wordId} class={`move${m.back ? ' back' : ''}`}><span class="j" lang="ja">{w.text}</span>
            <span class="gap">{m.back ? <b>back tomorrow</b> : <><span class="m">{daysText(m.from)}</span><span aria-hidden="true">→</span><b aria-label={`now ${daysText(m.to)}`}>{daysText(m.to)}</b></>}</span></div>
        ); })}
        {moves.length > FIRST && <button class="link" style="width:100%" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${moves.length}`}</button>}
      </div>
    </div>
  );
}
