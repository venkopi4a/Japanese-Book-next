import { Focus } from './Layer';
import { useRef, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { Blossom, Icon } from '../app/icons';
import { isPerfect, loadGrammar, saveGrammar } from '../app/grammarProgress';
import { speak } from '../app/speech';
import { mulberry32 } from '../domain/distractors';
import { GRAMMAR, GRAMMAR_GROUPS, afterOf, beforeOf, blankOf, grammarBuild, grammarCheck, lessonTotal, type GrammarExample, type GrammarLesson } from '../domain/grammar';
import { isGrammarDue, type GrammarQuiz } from '../domain/grammarReview';
import { BuildSentence } from './BuildSentence';
import { Hanamaru } from './Hanamaru';

/** Words > Grammar: particles first, then the polite sentence endings. One short lesson each. */
export function GrammarList() {
  const { profile } = useApp();
  const [done, setDone] = useState(() => loadGrammar(profile.id));
  const [open, setOpen] = useState<GrammarLesson | null>(null);
  return (
    <>
      <p class="m" style="margin:0 0 10px">Each lesson: the rule, three recorded examples, a quick check, then you build two of the sentences yourself. After that it comes back in your daily reviews.</p>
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
                  <span style="flex:1;min-width:0;text-align:left"><b>{l.title}</b><span class="m" style="display:block">{best ? `Best: ${best.score} of ${best.total} · ${isGrammarDue(best, Date.now()) ? 'due for review' : 'in your reviews'}` : 'Not started'}</span></span>
                  {isPerfect(best) && <span style="color:var(--ok)"><Blossom size={18} /></span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <p class="m" style="margin-top:14px">At most three grammar questions a day are mixed into your word reviews. Scores and dates are saved in the backup file.</p>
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
  const [score, setScore] = useState(0);
  const total = qs.length + bs.length;
  const q = qs[i];
  const say = (t: string) => speak(t, settings.speechRate);
  const next = (right: boolean) => { if (right) setScore((s) => s + 1); if (i + 1 >= qs.length) { setI(0); setPhase('build'); } else setI(i + 1); };
  const built = (right: boolean) => { if (right) setScore((s) => s + 1); if (i + 1 >= bs.length) setPhase('end'); else setI(i + 1); };
  const again = () => { setQs(grammarCheck(lesson, rng.current)); setBs(grammarBuild(lesson, rng.current)); setI(0); setScore(0); setPhase('check'); };
  const step = phase === 'learn' ? 'Learn' : phase === 'check' ? `${i + 1} of ${total}` : phase === 'build' ? `${qs.length + i + 1} of ${total}` : 'Done';

  return (
    <Focus class="kana-session" label={`${lesson.particle} ${lesson.title}`}>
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

      {phase === 'check' && q && <GapQuestion key={`g${i}`} lesson={lesson} example={q.example} options={q.options} answer={q.answer} onDone={next} />}

      {phase === 'build' && bs[i] && <BuildSentence key={`b${i}`} q={bs[i]!} last={i + 1 >= bs.length} onDone={built} />}

      {phase === 'end' && <div class="q"><div class="stage" style="text-align:center">
        {score === total && <Hanamaru big />}
        <div class="big" style="font-size:34px">{score} of {total}</div>
        <p class="m" style="margin:8px 0 18px">{score === total ? `${lesson.particle} is yours.` : 'Read the three examples once more, then try again.'}</p>
        {score < total && <button class="btn primary" onClick={again}>Try again</button>}
        <button class={`btn${score < total ? '' : ' primary'}`} style="width:100%;margin-top:8px" onClick={() => onClose(score)}>Done</button>
      </div></div>}
    </Focus>
  );
}

/** One sentence with the taught part missing: pick it, see why if it was wrong. review: also remind of the rule. */
function GapQuestion({ lesson, example, options, answer, review, onDone }: { lesson: GrammarLesson; example: GrammarExample; options: string[]; answer: string; review?: boolean; onDone: (right: boolean) => void }) {
  const { settings } = useApp();
  const [picked, setPicked] = useState<string | null>(null);
  const right = picked === answer;
  return (
    <>
      <div class="q"><div class="stage">
        <div class="qcard">
          {review && <span class="tag">Grammar</span>}
          <div class="ja sentence" lang="ja">{blankOf(example)}</div>
          <div class="en gloss">{example.en}</div>
          <div class="hint">{lesson.kind === 'particle' ? 'Which particle fits the gap?' : 'Which ending fits the gap?'}</div>
          {right && <Hanamaru />}
        </div>
        <div class="opts grammar-opts">
          {options.map((o) => {
            const cls = !picked ? '' : o === answer ? ' good' : o === picked ? ' bad' : ' dim';
            return <button key={o} class={`opt ja kana-opt${o.length > 3 ? ' xlong' : o.length > 1 ? ' long' : ''}${cls}`} lang="ja" disabled={!!picked} onClick={() => setPicked(o)}>{o.length > 3 ? o.replace(/(.)(です)$/, '$1\u200B$2') : o}</button>;
          })}
        </div>
      </div></div>
      <div class={`answer-bar${picked ? (right ? ' good show' : ' bad show') : ''}`} role="status">
        {picked && <>
          <div><b>{right ? 'Yes!' : 'Not quite.'}</b> <span class="j" lang="ja">{example.ja}</span></div>
          {!right && lesson.why[picked] && <div class="m why" data-why="" style="margin-top:4px">{lesson.why[picked]}</div>}
          {!right && review && <div class="m" style="margin-top:4px"><b lang="ja">{lesson.particle}</b> {lesson.rule}</div>}
          <div style="display:flex;gap:8px;margin-top:10px">
            <button class="btn" style="flex:none" aria-label="Hear the sentence" onClick={() => speak(example.ja, settings.speechRate)}><Icon name="speaker" size={18} /></button>
            <button class="btn primary" style="flex:1" onClick={() => onDone(right)}>Next</button>
          </div>
        </>}
      </div>
    </>
  );
}

/** A finished lesson coming back in the daily reviews: pick the missing part, build the sentence, or build what you hear. */
export function GrammarAsk({ quiz, onDone }: { quiz: GrammarQuiz; onDone: (right: boolean) => void }) {
  if (quiz.kind === 'gap') return <GapQuestion lesson={quiz.lesson} example={quiz.example} options={quiz.options} answer={quiz.answer} review onDone={onDone} />;
  return <BuildSentence q={quiz.build} heard={quiz.kind === 'listen'} tag="Grammar" last={false} note={<><b lang="ja">{quiz.lesson.particle}</b> {quiz.lesson.rule}</>} onDone={onDone} />;
}
