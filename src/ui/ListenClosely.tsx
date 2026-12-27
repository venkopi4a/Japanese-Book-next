import { Focus } from './Layer';
import { Hanamaru } from './Hanamaru';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { Icon } from '../app/icons';
import { speak } from '../app/speech';
import { mulberry32 } from '../domain/distractors';
import { contrastRound, type ContrastQuestion } from '../domain/contrasts';

/**
 * Ear training: hear a word, choose its spelling. The two spellings differ only in length (long vowel or small っ).
 * Practice only: nothing here is saved or graded, like the matching game.
 */
export function ListenClosely({ onClose }: { onClose: () => void }) {
  const { settings } = useApp();
  const rng = useRef(mulberry32(Date.now()));
  const [round, setRound] = useState<ContrastQuestion[]>(() => contrastRound(rng.current));
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const q = round[i];
  const finished = i >= round.length;
  useEffect(() => { if (q && settings.autoPlay) speak(q.contrast[q.heard].text, settings.speechRate); }, [i, round]);

  const pick = (o: string) => {
    if (!q || picked) return;
    setPicked(o);
    if (o === q.answer) setScore((s) => s + 1);
  };
  const next = () => { setPicked(null); setI((n) => n + 1); };
  const again = () => { setRound(contrastRound(rng.current)); setI(0); setScore(0); setPicked(null); };

  return (
    <Focus class="kana-session" label="Long or short?">
      <div class="topbar">
        <button class="icon-btn" aria-label="End session" onClick={onClose}><Icon name="close" /></button>
        <div style="flex:1"><div class="m step-line"><span>Long or short? · listen closely</span><b class="step-count">{Math.min(i + 1, round.length)} of {round.length}</b></div></div>
        <span style="width:8px" />
      </div>
      {finished ? (
        <div class="q"><div class="stage" style="text-align:center">
          <div class="big" style="font-size:34px">{score} of {round.length}</div>
          <p class="m" style="margin:8px 0 18px">{score === round.length ? 'Sharp ears.' : score >= round.length - 2 ? 'Nearly there. The length is the whole difference, so it takes a few rounds.' : 'Hard at first. Listen for the extra beat in the long word, then try again.'}</p>
          <button class="btn primary" onClick={again}>Another round</button>
          <button class="btn" style="width:100%;margin-top:8px" onClick={onClose}>Done</button>
          <p class="m" style="margin-top:14px">Practice only: this is not saved or graded.</p>
        </div></div>
      ) : q && (
        <>
          <div class="q"><div class="stage">
            <div class="qcard" key={i}>
              <button class="btn sound-btn" aria-label="Play audio" onClick={() => speak(q.contrast[q.heard].text, settings.speechRate)}><Icon name="speaker" size={40} /></button>
              <div class="hint">Which one did you hear?</div>
            {picked === q.answer && <Hanamaru />}
            </div>
            <div class="opts grid2" key={`o${i}`}>
              {q.options.map((o) => {
                const cls = !picked ? '' : o === q.answer ? ' good' : o === picked ? ' bad' : ' dim';
                return <button key={o} class={`opt ja kana-opt${cls}`} lang="ja" disabled={!!picked} onClick={() => pick(o)}>{o}</button>;
              })}
            </div>
          </div></div>
          <div class={`answer-bar${picked ? (picked === q.answer ? ' good show' : ' bad show') : ''}`} role="status">
            {picked && <>
              <div><b>{picked === q.answer ? 'Yes!' : 'Not quite.'}</b> <span class="j" lang="ja">{q.contrast.short.text}</span> = {q.contrast.short.en} · <span class="j" lang="ja">{q.contrast.long.text}</span> = {q.contrast.long.en}</div>
              <div class="m" style="margin-top:2px">{q.contrast.kind === 'small っ' ? 'The small っ is a short pause before the next sound.' : 'A long vowel is held for two beats.'}</div>
              <div style="display:flex;gap:8px;margin-top:10px">
                <button class="btn" style="flex:none" onClick={() => speak(q.contrast.short.text, settings.speechRate)} lang="ja">▶ {q.contrast.short.text}</button>
                <button class="btn" style="flex:none" onClick={() => speak(q.contrast.long.text, settings.speechRate)} lang="ja">▶ {q.contrast.long.text}</button>
                <button class="btn primary" style="flex:1" onClick={next}>{i + 1 >= round.length ? 'Finish' : 'Next'}</button>
              </div>
            </>}
          </div>
        </>
      )}
    </Focus>
  );
}
