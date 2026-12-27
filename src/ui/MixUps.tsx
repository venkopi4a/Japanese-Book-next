import { Focus } from './Layer';
import { Hanamaru } from './Hanamaru';
import { useMemo, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { Icon } from '../app/icons';
import { romajiOf } from '../app/exercise';
import { speak, speakWord, speechSupported } from '../app/speech';
import { mixUps, pairRound, type MixUp } from '../domain/mixups';
import type { Word } from '../domain/types';

export const useMixUps = (): MixUp[] => { const { words, attempts } = useApp(); return useMemo(() => mixUps(words, attempts, Date.now()), [words, attempts]); };

/** Words > Practise: the pairs that keep being taken for each other. Nothing is shown when there are none. */
export function MixUpList({ pairs, onOpen }: { pairs: MixUp[]; onOpen: (p: MixUp) => void }) {
  if (!pairs.length) return null;
  return (
    <div class="section" data-mixups=""><h2>You mix these up</h2>
      {pairs.slice(0, 4).map((p) => (
        <button key={`${p.a.id}|${p.b.id}`} class="row tap" onClick={() => onOpen(p)}>
          <span><span class="j" lang="ja" style="font-size:20px">{p.a.text}</span> <span class="m">and</span> <span class="j" lang="ja" style="font-size:20px">{p.b.text}</span><br /><span class="m">{p.a.meaning} · {p.b.meaning}</span></span>
          <span class="m" style="white-space:nowrap">{p.times} times</span>
        </button>
      ))}
    </div>
  );
}

/** Two words side by side, then six quick choices between just those two. Practice only: the reviews decide when it is solved. */
export function MixUpDrill({ pair, onClose }: { pair: Pick<MixUp, 'a' | 'b'>; onClose: () => void }) {
  const { settings } = useApp();
  const [phase, setPhase] = useState<'look' | 'ask' | 'end'>('look');
  const [round, setRound] = useState(() => pairRound(pair, Date.now(), speechSupported()));
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<Word | null>(null);
  const [score, setScore] = useState(0);
  const q = round[i], both = [pair.a, pair.b];
  const say = (w: Word) => speakWord(w, settings.speechRate);
  const go = (n: number) => { setPicked(null); if (n >= round.length) setPhase('end'); else { setI(n); if (round[n]!.kind === 'sound') say(round[n]!.word); } };
  const pick = (w: Word) => {
    if (picked || !q) return;
    setPicked(w);
    if (w === q.word) { setScore((s) => s + 1); window.setTimeout(() => go(i + 1), 800); }
  };
  const start = () => { setRound(pairRound(pair, Date.now(), speechSupported())); setScore(0); setPhase('ask'); setPicked(null); setI(0); };
  return (
    <Focus class="kana-session" label="Side by side">
      <div class="topbar">
        <button class="icon-btn" aria-label="End session" onClick={onClose}><Icon name="close" /></button>
        <div style="flex:1"><div class="m step-line"><span>Side by side</span><b class="step-count">{phase === 'look' ? 'Look' : phase === 'ask' ? `${i + 1} of ${round.length}` : 'Done'}</b></div></div>
        <span style="width:8px" />
      </div>
      {phase === 'look' && <>
        <div class="q"><div class="stage" style="align-items:stretch">
          <p class="m" style="text-align:center;margin:0 0 12px">You have taken these for each other. Find one thing that is different, and say both out loud.</p>
          {both.map((w) => (
            <div class="card pair-card" key={w.id}>
              <button class="say" aria-label={`Hear ${w.text}`} onClick={() => say(w)}><Icon name="speaker" size={18} /></button>
              <div class="ja" lang="ja">{w.text}</div>
              <div class="reading" lang="ja">{w.reading !== w.text ? `${w.reading} · ` : ''}{romajiOf(w.reading || w.text, w.meaning)}</div>
              <div class="en">{w.meaning}</div>
              {w.examples?.[0] && <button class="example" onClick={() => speak(w.examples[0]!.ja, settings.speechRate)}><span class="j" lang="ja">{w.examples[0].ja}</span><span class="m">{w.examples[0].en}</span></button>}
            </div>
          ))}
        </div></div>
        <div class="foot"><button class="btn primary" name="start-pair" onClick={() => { start(); if (round[0]?.kind === 'sound') say(round[0].word); }}>Now tell them apart</button></div>
      </>}
      {phase === 'ask' && q && <>
        <div class="q"><div class="stage">
          <div class="qcard" key={i}>
            {q.kind === 'sound' ? <button class="btn sound-btn" aria-label="Play audio" onClick={() => say(q.word)}><Icon name="speaker" size={40} /></button>
              : q.kind === 'word' ? <div class="ja" lang="ja">{q.word.text}</div> : <div class="en">{q.word.meaning}</div>}
            <div class="hint">{q.kind === 'sound' ? 'Which one do you hear?' : q.kind === 'word' ? 'What does it mean?' : 'Which one is it?'}</div>
            {picked === q.word && <Hanamaru />}
          </div>
          <div class="opts" key={`o${i}`}>
            {both.map((w) => <button key={w.id} class={`opt${q.kind === 'word' ? '' : ' ja'}${!picked ? '' : w === q.word ? ' good' : w === picked ? ' bad' : ' dim'}`} lang={q.kind === 'word' ? undefined : 'ja'} disabled={!!picked} onClick={() => pick(w)}>{q.kind === 'word' ? w.meaning : w.text}</button>)}
          </div>
        </div></div>
        <div class={`answer-bar${picked && picked !== q.word ? ' bad show' : ''}`} role="status">
          {picked && picked !== q.word && <>
            {both.map((w) => <div key={w.id}><span class="j" lang="ja">{w.text}</span> <span class="m" lang="ja">{w.reading !== w.text ? w.reading : ''}</span> {w.meaning}</div>)}
            <button class="btn primary" style="width:100%;margin-top:10px" onClick={() => go(i + 1)}>Next</button>
          </>}
        </div>
      </>}
      {phase === 'end' && <div class="q"><div class="stage" style="text-align:center">
        <div class="big" style="font-size:34px">{score} of {round.length}</div>
        <p class="m" style="margin:8px 0 18px">{score === round.length ? 'Clear. In your reviews they will be offered against each other until both are right twice.' : 'Once more now, while you still see the difference.'}</p>
        {score < round.length && <button class="btn primary" onClick={() => setPhase('look')}>Once more</button>}
        <button class={`btn${score < round.length ? '' : ' primary'}`} style="width:100%;margin-top:8px" onClick={onClose}>Done</button>
      </div></div>}
    </Focus>
  );
}
