import { Focus } from './Layer';
import { Hanamaru } from './Hanamaru';
import { useMemo, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { Icon } from '../app/icons';
import { useKanjiTable } from '../app/kanjiTable';
import { speakWord, speechSupported } from '../app/speech';
import { mulberry32 } from '../domain/distractors';
import { kanjiRound, type KanjiQuestion } from '../domain/kanjiPractice';

/** Words > Practise > Kanji in your words: ten questions about kanji the learner already met inside words. Nothing is saved. */
export function KanjiPractice({ onClose }: { onClose: () => void }) {
  const { words, states, settings } = useApp();
  const { table, failed } = useKanjiTable(true);
  const [seed, setSeed] = useState(() => Date.now());
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const round = useMemo<KanjiQuestion[]>(() => (table ? kanjiRound(words, new Set(states.filter((s) => s.skill === 'recognition').map((s) => s.wordId)), table, mulberry32(seed)) : []), [table, seed]);
  const q = round[i], done = !!table && !q, right = !!q && picked === q.answer;
  const next = () => { setPicked(null); setI(i + 1); };
  const pickedMeaning = q && picked && q.kind === 'look' && !right ? (table?.[picked]?.[3] ?? []).slice(0, 2).join(', ') : '';
  return (
    <Focus class="kana-session" label="Kanji in your words">
      <div class="topbar">
        <button class="icon-btn" aria-label="End session" onClick={onClose}><Icon name="close" /></button>
        <div style="flex:1"><div class="m step-line"><span>Kanji in your words</span><b class="step-count">{done ? 'Done' : round.length ? `${i + 1} of ${round.length}` : ''}</b></div></div>
        <span style="width:8px" />
      </div>
      {!table && <div class="q"><div class="stage"><p class="m" style="text-align:center">{failed ? 'The kanji table could not load. Check your connection once, then try again.' : 'Loading…'}</p></div></div>}
      {q && <>
        <div class="q"><div class="stage">
          <div class="qcard" key={`${seed}-${i}`}>
            {q.kind === 'look' ? <div class="en">{q.item.meaning}</div> : <div class="ja kanji-ask" lang="ja">{q.item.char}</div>}
            <div class="hint">{q.kind === 'meaning' ? 'What does this kanji mean?' : q.kind === 'look' ? 'Which kanji is it?' : 'Which word is written with it?'}</div>
            {picked && right && <Hanamaru />}
          </div>
          <div key={`o${seed}-${i}`} class={`opts${q.kind === 'look' ? ` grammar-opts${q.options.length === 4 ? ' four' : ''}` : ''}`}>
            {q.options.map((o) => <button key={o.key} class={`opt${o.ja ? ' ja' : ''}${q.kind === 'look' ? ' kana-opt' : ''}${!picked ? '' : o.key === q.answer ? ' good' : o.key === picked ? ' bad' : ' dim'}`} lang={o.ja ? 'ja' : undefined} disabled={!!picked}
              onClick={() => { setPicked(o.key); if (o.key === q.answer) setScore((s) => s + 1); }}>{o.key}{o.small && <small class="ohelp">{o.small}</small>}</button>)}
          </div>
        </div></div>
        <div class={`answer-bar${picked ? (right ? ' good show' : ' bad show') : ''}`} role="status">
          {picked && <>
            <div><b>{right ? 'Yes!' : 'Not quite.'}</b> <span class="j" lang="ja" style="font-size:22px">{q.item.char}</span> {q.item.meaning}</div>
            {pickedMeaning && <div class="m">You picked <span lang="ja">{picked}</span>: {pickedMeaning}.</div>}
            <div class="kanji-words">{q.item.words.slice(0, 3).map((w) => <button key={w.id} class="chip" onClick={() => speakWord(w, settings.speechRate)}><span lang="ja">{w.text}</span><small lang="ja">{w.reading}</small>{speechSupported() && <Icon name="speaker" size={14} />}</button>)}</div>
            <button class="btn primary" style="width:100%;margin-top:10px" onClick={next}>{i + 1 >= round.length ? 'Finish' : 'Next'}</button>
          </>}
        </div>
      </>}
      {done && <div class="q"><div class="stage" style="text-align:center">
        {round.length ? <>
          <div class="big" style="font-size:34px">{score} of {round.length}</div>
          <p class="m" style="margin:8px 0 18px">{score === round.length ? 'Every kanji recognised.' : 'Kanji stick to words: look at the one you missed inside a word you know.'}</p>
          <button class="btn primary" onClick={() => { setSeed(Date.now()); setI(0); setScore(0); }}>Another round</button>
        </> : <p class="m" style="margin-bottom:18px">Learn a few words with kanji first.</p>}
        <button class="btn" style="width:100%;margin-top:8px" onClick={onClose}>Done</button>
      </div></div>}
    </Focus>
  );
}
