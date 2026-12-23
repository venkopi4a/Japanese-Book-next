import { useRef, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { Blossom, Icon } from '../app/icons';
import { isPerfect, loadGrammar, saveGrammar } from '../app/grammarProgress';
import { speak } from '../app/speech';
import { mulberry32 } from '../domain/distractors';
import { GRAMMAR, GRAMMAR_GROUPS, afterOf, beforeOf, blankOf, grammarBuild, grammarCheck, lessonTotal, type GrammarLesson } from '../domain/grammar';
import { BuildSentence } from './BuildSentence';

/** Words > Grammar: particles first, then the polite sentence endings. One short lesson each. */
export function GrammarList() {
  const { profile } = useApp();
  const [done, setDone] = useState(() => loadGrammar(profile.id));
  const [open, setOpen] = useState<GrammarLesson | null>(null);
  return (
    <>
      <p class="m" style="margin:0 0 10px">Each lesson: the rule, three recorded examples, a quick check, then you build two of the sentences yourself.</p>
      {GRAMMAR_GROUPS.map((g) => (
        <div key={g.kind} class="section" style="margin-top:14px">
          <h2 style="margin-bottom:2px">{g.title}</h2>
          <p class="m" style="margin:0 0 6px">{g.intro}</p>
          <div class="list" data-grammar={g.kind}>
            {GRAMMAR.filter((l) => l.kind === g.kind).map((l) => {
              const best = done[l.id];
              return (
                <button key={l.id} class="row tap grammar-row" data-lesson={l.id} onClick={() => setOpen(l)}>
                  <span class={`particle j${l.particle.length > 1 ? ' long' : ''}`} lang="ja">{l.particle}</span>
                  <span style="flex:1;min-width:0;text-align:left"><b>{l.title}</b><span class="m" style="display:block">{best ? `Best: ${best.score} of ${best.total}` : 'Not started'}</span></span>
                  {isPerfect(best) && <span style="color:var(--ok)"><Blossom size={18} /></span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <p class="m" style="margin-top:14px">Practice only: grammar is not part of your word schedule. Your best scores are saved in the backup file.</p>
      {open && <GrammarLessonView lesson={open} onClose={(score) => { if (score !== null) setDone(saveGrammar(profile.id, open.id, score, lessonTotal(open))); setOpen(null); }} />}
    </>
  );
}

function GrammarLessonView({ lesson, onClose }: { lesson: GrammarLesson; onClose: (score: number | null) => void }) {
  const { settings } = useApp();
  const rng = useRef(mulberry32(Date.now()));
  const [phase, setPhase] = useState<'learn' | 'check' | 'build' | 'end'>('learn');
  const [qs, setQs] = useState(() => grammarCheck(lesson, rng.current));
  const [bs, setBs] = useState(() => grammarBuild(lesson, rng.current));
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const total = qs.length + bs.length;
  const q = qs[i];
  const say = (t: string) => speak(t, settings.speechRate);
  const pick = (o: string) => { if (picked || !q) return; setPicked(o); if (o === q.answer) setScore((s) => s + 1); };
  const next = () => { setPicked(null); if (i + 1 >= qs.length) { setI(0); setPhase('build'); } else setI(i + 1); };
  const built = (right: boolean) => { if (right) setScore((s) => s + 1); if (i + 1 >= bs.length) setPhase('end'); else setI(i + 1); };
  const again = () => { setQs(grammarCheck(lesson, rng.current)); setBs(grammarBuild(lesson, rng.current)); setI(0); setScore(0); setPicked(null); setPhase('check'); };
  const step = phase === 'learn' ? 'Learn' : phase === 'check' ? `${i + 1} of ${total}` : phase === 'build' ? `${qs.length + i + 1} of ${total}` : 'Done';

  return (
    <div class="overlay kana-session" role="dialog" aria-modal="true" aria-label={`${lesson.particle} ${lesson.title}`}><div class="inner">
      <div class="topbar">
        <button class="icon-btn" aria-label="End session" onClick={() => onClose(phase === 'end' ? score : null)}><Icon name="close" /></button>
        <div style="flex:1"><div class="m step-line"><span>Grammar · {lesson.title}{phase === 'build' ? ' · Build it' : ''}</span><b class="step-count">{step}</b></div></div>
        <span style="width:8px" />
      </div>

      {phase === 'learn' && <>
        <div class="q"><div class="stage" style="align-items:stretch">
          <div class={`particle-big j${lesson.particle.length > 1 ? ' long' : ''}`} lang="ja">{lesson.particle}{lesson.sound && <small>said “{lesson.sound}”</small>}</div>
          <p style="text-align:center;margin:0 0 14px;font-size:17px">{lesson.rule}</p>
          {lesson.examples.map((e) => (
            <button key={e.ja} class="example" data-example="" onClick={() => say(e.ja)}>
              <span class="j" lang="ja" style="font-size:21px">{beforeOf(e)}<mark>{lesson.particle}</mark>{afterOf(e)}</span>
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
            <div class="hint">{lesson.kind === 'particle' ? 'Which particle fits the gap?' : 'Which ending fits the gap?'}</div>
          </div>
          <div class="opts grammar-opts">
            {q.options.map((o) => {
              const cls = !picked ? '' : o === q.answer ? ' good' : o === picked ? ' bad' : ' dim';
              return <button key={o} class={`opt ja kana-opt${o.length > 3 ? ' xlong' : o.length > 1 ? ' long' : ''}${cls}`} lang="ja" disabled={!!picked} onClick={() => pick(o)}>{o.length > 3 ? o.replace(/(.)(です)$/, '$1\u200B$2') : o}</button>;
            })}
          </div>
        </div></div>
        <div class={`answer-bar${picked ? (picked === q.answer ? ' good show' : ' bad show') : ''}`} role="status">
          {picked && <>
            <div><b>{picked === q.answer ? 'Yes!' : 'Not quite.'}</b> <span class="j" lang="ja">{q.example.ja}</span></div>
            {picked !== q.answer && lesson.why[picked] && <div class="m why" data-why="" style="margin-top:4px">{lesson.why[picked]}</div>}
            <div style="display:flex;gap:8px;margin-top:10px">
              <button class="btn" style="flex:none" aria-label="Hear the sentence" onClick={() => say(q.example.ja)}><Icon name="speaker" size={18} /></button>
              <button class="btn primary" style="flex:1" onClick={next}>Next</button>
            </div>
          </>}
        </div>
      </>}

      {phase === 'build' && bs[i] && <BuildSentence key={`b${i}`} q={bs[i]!} last={i + 1 >= bs.length} onDone={built} />}

      {phase === 'end' && <div class="q"><div class="stage" style="text-align:center">
        <div class="big" style="font-size:34px">{score} of {total}</div>
        <p class="m" style="margin:8px 0 18px">{score === total ? `${lesson.particle} is yours.` : 'Read the three examples once more, then try again.'}</p>
        {score < total && <button class="btn primary" onClick={again}>Try again</button>}
        <button class={`btn${score < total ? '' : ' primary'}`} style="width:100%;margin-top:8px" onClick={() => onClose(score)}>Done</button>
      </div></div>}
    </div></div>
  );
}
