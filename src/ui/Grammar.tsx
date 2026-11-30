import { useRef, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { Blossom, Icon } from '../app/icons';
import { loadGrammar, saveGrammar } from '../app/grammarProgress';
import { speak } from '../app/speech';
import { mulberry32 } from '../domain/distractors';
import { GRAMMAR, blankOf, grammarCheck, type GrammarLesson } from '../domain/grammar';

/** Words > Grammar: the particles that hold sentences together, one short lesson each. */
export function GrammarList() {
  const { profile } = useApp();
  const [done, setDone] = useState(() => loadGrammar(profile.id));
  const [open, setOpen] = useState<GrammarLesson | null>(null);
  return (
    <>
      <p class="m" style="margin:0 0 10px">Particles are the small words that show what each word does in a sentence. Each lesson: the rule, three recorded examples, then a three-question check.</p>
      <div class="list" data-grammar="">
        {GRAMMAR.map((l) => {
          const best = done[l.id];
          return (
            <button key={l.id} class="row tap grammar-row" data-lesson={l.id} onClick={() => setOpen(l)}>
              <span class="particle j" lang="ja">{l.particle}</span>
              <span style="flex:1;min-width:0;text-align:left"><b>{l.title}</b><span class="m" style="display:block">{best === undefined ? 'Not started' : `Best check: ${best} of 3`}</span></span>
              {best === 3 && <span style="color:var(--ok)"><Blossom size={18} /></span>}
            </button>
          );
        })}
      </div>
      <p class="m" style="margin-top:14px">Practice only: grammar checks are not part of your word schedule, and the scores stay on this phone.</p>
      {open && <GrammarLessonView lesson={open} onClose={(score) => { if (score !== null) setDone(saveGrammar(profile.id, open.id, score)); setOpen(null); }} />}
    </>
  );
}

function GrammarLessonView({ lesson, onClose }: { lesson: GrammarLesson; onClose: (score: number | null) => void }) {
  const { settings } = useApp();
  const rng = useRef(mulberry32(Date.now()));
  const [phase, setPhase] = useState<'learn' | 'check' | 'end'>('learn');
  const [qs, setQs] = useState(() => grammarCheck(lesson, rng.current));
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const q = qs[i];
  const say = (t: string) => speak(t, settings.speechRate);
  const pick = (o: string) => { if (picked || !q) return; setPicked(o); if (o === q.answer) setScore((s) => s + 1); };
  const next = () => { setPicked(null); if (i + 1 >= qs.length) { setPhase('end'); } else setI(i + 1); };
  const again = () => { setQs(grammarCheck(lesson, rng.current)); setI(0); setScore(0); setPicked(null); setPhase('check'); };

  return (
    <div class="overlay kana-session" role="dialog" aria-modal="true" aria-label={`${lesson.particle} ${lesson.title}`}><div class="inner">
      <div class="topbar">
        <button class="icon-btn" aria-label="End session" onClick={() => onClose(phase === 'end' ? score : null)}><Icon name="close" /></button>
        <div style="flex:1"><div class="m step-line"><span>Grammar · {lesson.title}</span><b class="step-count">{phase === 'learn' ? 'Learn' : phase === 'check' ? `${i + 1} of ${qs.length}` : 'Done'}</b></div></div>
        <span style="width:8px" />
      </div>

      {phase === 'learn' && <>
        <div class="q"><div class="stage" style="align-items:stretch">
          <div class="particle-big j" lang="ja">{lesson.particle}{lesson.sound && <small>said “{lesson.sound}”</small>}</div>
          <p style="text-align:center;margin:0 0 14px;font-size:17px">{lesson.rule}</p>
          {lesson.examples.map((e) => (
            <button key={e.ja} class="example" data-example="" onClick={() => say(e.ja)}>
              <span class="j" lang="ja" style="font-size:21px">{e.ja.slice(0, e.at)}<mark>{e.ja[e.at]}</mark>{e.ja.slice(e.at + 1)}</span>
              <span class="m">{e.en}</span><Icon name="speaker" size={18} />
            </button>
          ))}
        </div></div>
        <div class="foot"><button class="btn primary" name="start-check" onClick={() => setPhase('check')}>Check what I learned</button></div>
      </>}

      {phase === 'check' && q && <>
        <div class="q"><div class="stage">
          <div class="qcard" key={i}>
            <div class="ja sentence" lang="ja">{blankOf(q.example)}</div>
            <div class="en gloss">{q.example.en}</div>
            <div class="hint">Which particle fits the gap?</div>
          </div>
          <div class="opts" style="grid-template-columns:repeat(3,1fr);display:grid;gap:10px">
            {q.options.map((o) => {
              const cls = !picked ? '' : o === q.answer ? ' good' : o === picked ? ' bad' : ' dim';
              return <button key={o} class={`opt ja kana-opt${cls}`} lang="ja" disabled={!!picked} onClick={() => pick(o)}>{o}</button>;
            })}
          </div>
        </div></div>
        <div class={`answer-bar${picked ? (picked === q.answer ? ' good show' : ' bad show') : ''}`} role="status">
          {picked && <>
            <div><b>{picked === q.answer ? 'Yes!' : 'Not quite.'}</b> <span class="j" lang="ja">{q.example.ja}</span></div>
            <div style="display:flex;gap:8px;margin-top:10px">
              <button class="btn" style="flex:none" aria-label="Hear the sentence" onClick={() => say(q.example.ja)}><Icon name="speaker" size={18} /></button>
              <button class="btn primary" style="flex:1" onClick={next}>{i + 1 >= qs.length ? 'Finish' : 'Next'}</button>
            </div>
          </>}
        </div>
      </>}

      {phase === 'end' && <div class="q"><div class="stage" style="text-align:center">
        <div class="big" style="font-size:34px">{score} of {qs.length}</div>
        <p class="m" style="margin:8px 0 18px">{score === qs.length ? `${lesson.particle} is yours.` : 'Read the three examples once more, then try again.'}</p>
        {score < qs.length && <button class="btn primary" onClick={again}>Try again</button>}
        <button class={`btn${score < qs.length ? '' : ' primary'}`} style="width:100%;margin-top:8px" onClick={() => onClose(score)}>Done</button>
      </div></div>}
    </div></div>
  );
}
