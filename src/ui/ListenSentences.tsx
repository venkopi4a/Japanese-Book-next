import { Focus } from './Layer';
import { Hanamaru } from './Hanamaru';
import { useEffect, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { Icon } from '../app/icons';
import { loadGrammar } from '../app/grammarProgress';
import { recordingUrl, speak } from '../app/speech';
import { mulberry32 } from '../domain/distractors';
import { buildQuestion, GRAMMAR, reviewExamples } from '../domain/grammar';
import { listenRound, type ListenQuestion } from '../domain/listen';
import { buildSentences } from '../domain/sentences';
import { BuildSentence } from './BuildSentence';

/** Words > Practise > Listen to sentences: 8 sentences by ear. Practice only, nothing is saved. */
export function ListenSentences({ onClose }: { onClose: () => void }) {
  const { words, states, profile } = useApp();
  const make = () => {
    const met = new Set(states.filter((s) => s.skill === 'recognition').map((s) => s.wordId)), done = loadGrammar(profile.id), rng = mulberry32(Date.now());
    const pool = [...buildSentences(words, met), ...GRAMMAR.filter((l) => done[l.id]).flatMap(reviewExamples)];
    return listenRound(pool, rng, (ja) => !!recordingUrl(ja)).map((q) => ({ q, build: q.kind === 'build' ? buildQuestion(q, rng) : null }));
  };
  const [round, setRound] = useState(make);
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const done = i >= round.length, item = round[i];
  const next = (right: boolean) => { if (right) setScore((s) => s + 1); setI(i + 1); };
  return (
    <Focus class="kana-session" label="Listen to sentences">
      <div class="topbar">
        <button class="icon-btn" aria-label="End session" onClick={onClose}><Icon name="close" /></button>
        <div style="flex:1"><div class="m step-line"><span>Listen to sentences</span><b class="step-count">{done ? 'Done' : `${i + 1} of ${round.length}`}</b></div></div>
        <span style="width:8px" />
      </div>
      {item && (item.build
        ? <BuildSentence key={i} q={item.build} heard last={i + 1 >= round.length} note="Listen once more and follow each word." onDone={next} />
        : <WhatDoesItMean key={i} q={item.q as Meaning} last={i + 1 >= round.length} onDone={next} />)}
      {done && <div class="q"><div class="stage" style="text-align:center">
        <div class="big" style="font-size:34px">{score} of {round.length}</div>
        <p class="m" style="margin:8px 0 18px">{score === round.length ? 'You caught every sentence.' : 'Hearing whole sentences takes the longest to learn. A round a day is plenty.'}</p>
        <button class="btn primary" onClick={() => { setRound(make()); setI(0); setScore(0); }}>Another round</button>
        <button class="btn" style="width:100%;margin-top:8px" onClick={onClose}>Done</button>
      </div></div>}
    </Focus>
  );
}

type Meaning = Extract<ListenQuestion, { kind: 'meaning' }>;
function WhatDoesItMean({ q, last, onDone }: { q: Meaning; last: boolean; onDone: (right: boolean) => void }) {
  const { settings } = useApp();
  const [picked, setPicked] = useState<string | null>(null);
  const say = (rate = settings.speechRate) => speak(q.ja, rate), right = picked === q.en;
  useEffect(() => { if (settings.autoPlay) say(); }, []);
  return (
    <>
      <div class="q"><div class="stage">
        <div class="qcard">
          <button class="btn sound-btn" aria-label="Play audio" onClick={() => say()}><Icon name="speaker" size={40} /></button>
          <button class="link" style="margin-top:6px" onClick={() => say(settings.speechRate * 0.75)}>Play it slowly</button>
          <div class="hint">What does the sentence say?</div>
            {picked === q.en && <Hanamaru />}
        </div>
        <div class="opts">
          {q.options.map((o) => <button key={o} class={`opt${!picked ? '' : o === q.en ? ' good' : o === picked ? ' bad' : ' dim'}`} disabled={!!picked} onClick={() => setPicked(o)}>{o}</button>)}
        </div>
      </div></div>
      <div class={`answer-bar${picked ? (right ? ' good show' : ' bad show') : ''}`} role="status">
        {picked && <>
          <div><b>{right ? 'Yes!' : 'Not quite.'}</b> <span class="j" lang="ja">{q.ja}</span></div>
          <div style="display:flex;gap:8px;margin-top:10px">
            <button class="btn" style="flex:none" aria-label="Hear the sentence" onClick={() => say()}><Icon name="speaker" size={18} /></button>
            <button class="btn primary" style="flex:1" onClick={() => onDone(right)}>{last ? 'Finish' : 'Next'}</button>
          </div>
        </>}
      </div>
    </>
  );
}
