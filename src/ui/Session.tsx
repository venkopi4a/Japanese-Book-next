import { Focus } from './Layer';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { buildExercise, explainMistakes, readingsKnown, romajiOf, type Exercise, type Known } from '../app/exercise';
import { speak, speechSupported, speakWord } from '../app/speech';
import { Blossom, Icon } from '../app/icons';
import { checkTyped, nearDiff } from '../domain/answer';
import { formNote, formSeen, formStats, inflect } from '../domain/formDrill';
import { mulberry32 } from '../domain/distractors';
import { twinNote } from '../domain/fair';
import { gradeTyped } from '../domain/grade';
import { checkRomaji, previewKana } from '../domain/romaji';
import { typedLast, type PlanItem } from '../domain/session';
import { streak } from '../domain/stats';
import { isAudioSkill, isPatternSkill, type Attempt, type MistakeDetail, type Skill, type Word } from '../domain/types';
import { GRAMMAR } from '../domain/grammar';
import { grammarQuiz } from '../domain/grammarReview';
import { loadGrammar, saveGrammarReview } from '../app/grammarProgress';
import { GrammarAsk } from './Grammar';
import { mixUps, mixedWith, stubbornWords } from '../domain/mixups';
import { swapped } from '../domain/kanjiLook';
import { useKanjiTable } from '../app/kanjiTable';
import { roundMoves } from '../domain/moves';
import { Hanamaru } from './Hanamaru';
import { Moves } from './Moves';
import { Scene } from './Scene';
import { Versus, pickedWord, wordSide } from './Versus';

/** grammar: a grammar question instead of a word (the id of its lesson; wordId is empty then). */
export interface SessionItem extends PlanItem { promote: boolean; grammar?: string }
export const grammarItem = (id: string, promote = true): SessionItem => ({ wordId: '', skill: 'recognition', kind: 'review', reason: 'Grammar', promote, grammar: id });
/** flash: a new word, taught with a lesson card (no test). second: the one extra try a missed item gets at the end of the session. */
/** relearn: the lesson card of a word that keeps being missed, shown right after the miss (not a question, not counted). */
interface Q extends SessionItem { uid: number; firstTry: boolean; flash: boolean; second: boolean; relearn?: boolean }
interface Feedback { correct: boolean; mistakes: MistakeDetail[]; variantNote: string | null; picked: string | null }

let uid = 0;
/** Tapping a button must not take the focus from the field, or the keyboard closes between two typed questions. */
const keepFocus = (e: Event) => { if (document.activeElement?.tagName === 'INPUT') e.preventDefault(); };
function initialQueue(items: SessionItem[], readingTyped: boolean): Q[] {
  const mk = (it: SessionItem, flash: boolean): Q => ({ ...it, uid: ++uid, firstTry: true, flash, second: false });
  return [...typedLast(items.filter((i) => i.kind === 'review'), readingTyped).map((i) => mk(i, false)), ...items.filter((i) => i.kind === 'new').map((i) => mk(i, true))];
}

/** left: how many more questions wait after this round. */
export function Session({ title, items, left = 0, onMore, onClose, onAgain }: { title: string; items: SessionItem[]; left?: number; onMore: () => void; onClose: () => void; onAgain: (items: SessionItem[]) => void }) {
  const { repo, words, states, attempts, settings, reload, katakanaDone, profile, schedule } = useApp();
  const before = useRef(schedule); // how long each word could wait when the round began
  const asked = useRef(new Set<string>());
  const usable = useMemo(() => items.filter((i) => !isAudioSkill(i.skill) || speechSupported()), [items]);
  const [queue, setQueue] = useState<Q[]>(() => initialQueue(usable, settings.readingMode !== 'choice'));
  const [fb, setFb] = useState<Feedback | null>(null);
  const [typed, setTyped] = useState('');
  const [nudge, setNudge] = useState<string | null>(null); // "right too, but not the word asked": nothing is recorded, type again
  const [busy, setBusy] = useState(false);
  const [combo, setCombo] = useState(0);
  const total = useRef(queue.length);
  const resolved = useRef(0);
  const stats = useRef({ answered: 0, firstOk: 0, learned: 0 });
  const missed = useRef(new Map<string, SessionItem>());
  const session = useRef('');
  const shownAt = useRef(Date.now());
  const rng = useRef(mulberry32(Date.now()));
  const inputRef = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const nudged = useRef(0); // the question that already had its nudge: one each
  const answeredAt = useRef(0);
  const timer = useRef(0);

  const q = queue[0];
  const word = q ? words.find((w) => w.id === q.wordId) : undefined;
  const forms = useMemo(() => formStats(words, attempts), [words, attempts]);
  const mixed = useMemo(() => mixedWith(mixUps(words, attempts, Date.now())), [words, attempts]);
  const known = useMemo<Known>(() => ({
    met: new Set(states.filter((s) => s.skill === 'recognition').map((s) => s.wordId)),
    readingKnown: readingsKnown(states),
    katakanaDone,
    forms, mixed,
  }), [q?.uid]);
  const ex: Exercise | null = useMemo(() => (q && word && !q.flash ? buildExercise(word, q.skill, words, settings, rng.current, known) : null), [q?.uid]);

  useEffect(() => { repo.startSession('practice').then((s) => { session.current = s.id; }); return () => window.clearTimeout(timer.current); }, []);
  useEffect(() => {
    shownAt.current = Date.now();
    setTyped(''); setFb(null); setNudge(null); setBusy(false);
    if (q && word && settings.autoPlay && (q.flash || (ex && ex.promptKind !== 'en' && ex.promptKind !== 'sentence'))) speakWord(word, settings.speechRate);
    if (ex?.typed) setTimeout(() => inputRef.current?.focus(), 60);
  }, [q?.uid]);
  // the answer appears under the field: with the keyboard open there is no room for both, so bring it into view
  useEffect(() => { if (fb && ex?.typed && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight; }, [fb]);

  const advance = (requeue?: Q, first?: Q) => {
    window.clearTimeout(timer.current);
    setQueue((cur) => {
      const rest = cur.slice(1);
      if (first) rest.unshift(first);
      if (requeue) rest.push(requeue); // a missed item gets one more try at the end, not an immediate loop
      if (!rest.length) void reload();
      return rest;
    });
  };
  // leaving early counts too: Today must know what was answered, or the same words are asked and moved up again tonight
  const close = async () => { window.clearTimeout(timer.current); await reload(); onClose(); };
  const again = (item: Q): Q | undefined => (item.second ? undefined : { ...item, uid: ++uid, firstTry: false, second: true });

  // ---- a new word: a lesson card with everything visible, no test. The first quiz comes tomorrow. ----
  const learn = async () => {
    if (!q || !word || busy) return;
    if (q.relearn) return advance();
    setBusy(true);
    await repo.introduce(word.id, 'recognition');
    stats.current.learned++; resolved.current++; advance();
  };

  // ---- a review: a quiz question ----
  const submit = async (value: string) => {
    if (!q || !word || !ex || busy || fb) return;
    setBusy(true);
    let correct = false, mistakes: MistakeDetail[] = [], variantNote: string | null = null;
    if (ex.type === 'flashcard') correct = value === 'yes';
    else if (ex.typed === 'romaji') { const r = checkRomaji(word.reading, value); correct = r.correct; mistakes = r.mistakes; }
    else if (ex.form) {
      // which character differs says nothing here (せ for し is another form, not a mixed-up kana), so no diagnosis is kept
      const r = checkTyped(ex.form.accepts, value), x = inflect(word)!; correct = r.correct;
      if (r.correct && r.variant) variantNote = value.trim() === ex.form.say ? `Usual spelling: ${ex.answer}` : `Right. The everyday way: ${ex.answer}`;
      const note = r.correct || nudged.current === q.uid ? null : formNote(x, ex.form.form, value);
      if (note) { nudged.current = q.uid; setNudge(note); setBusy(false); inputRef.current?.focus(); return; }
    } else if (ex.typed) {
      const r = gradeTyped(word, q.skill, value); correct = r.correct; mistakes = r.mistakes;
      if (r.correct && r.variant) variantNote = `Usual spelling: ${word.text}`;
      const twin = r.correct || nudged.current === q.uid ? null : twinNote(word, q.skill, value, words);
      if (twin) { nudged.current = q.uid; setNudge(twin); setTyped(''); setBusy(false); inputRef.current?.focus(); return; }
    } else {
      correct = value === ex.answer;
      if (!correct && q.skill === 'reading') mistakes = nearDiff(ex.answer, value);
    }
    const submitted = ex.typed === 'romaji' ? `${value} (${previewKana(value)})` : value;
    await repo.recordAnswer({
      word, skill: q.skill, exercise: ex.type === 'flashcard' ? 'flashcard' : ex.type, shown: ex.prompt || word.reading, expected: ex.answer, submitted,
      correct, firstTry: q.firstTry, responseMs: Date.now() - shownAt.current, mistakes, options: ex.options.length ? ex.options : null,
      sessionId: session.current, promote: q.promote,
    });
    if (q.firstTry) { asked.current.add(q.wordId); stats.current.answered++; if (correct) stats.current.firstOk++; else missed.current.set(`${q.wordId}|${q.skill}`, { wordId: q.wordId, skill: q.skill, kind: 'review', reason: 'Worth another look', promote: false }); }
    setCombo((c) => (correct && q.firstTry ? c + 1 : correct ? c : 0));
    answeredAt.current = Date.now(); setNudge(null);
    setFb({ correct, mistakes, variantNote, picked: value });
    if (correct) {
      resolved.current++;
      if (!mistakes.length) timer.current = window.setTimeout(() => advance(), variantNote ? 1500 : 800);
    } else if (!again(q)) resolved.current++;
  };
  // ---- a grammar question in between ----
  const lesson = q?.grammar ? GRAMMAR.find((l) => l.id === q.grammar) : undefined;
  const steps = useRef(loadGrammar(profile.id)); // as they were at the start, so a second try is asked the same way
  const quiz = useMemo(() => (lesson ? grammarQuiz(lesson, steps.current[lesson.id]?.step ?? 0, rng.current, speechSupported()) : null), [q?.uid]);
  const answered = (right: boolean) => {
    if (!q || !lesson) return;
    if (q.firstTry) {
      stats.current.answered++; if (right) stats.current.firstOk++; else missed.current.set(`g|${lesson.id}`, grammarItem(lesson.id, false));
      if (q.promote) saveGrammarReview(profile.id, lesson.id, right);
    }
    setCombo((c) => (right ? c + Number(q.firstTry) : 0));
    const more = right ? undefined : again(q);
    if (!more) resolved.current++;
    advance(more);
  };
  const next = () => {
    if (!q || !fb || fb.correct) return advance();
    // a word that keeps being missed needs another look more than another question
    const now = Date.now(), missedNow = { wordId: q.wordId, skill: q.skill, ts: now, firstTry: true, correct: false } as Attempt;
    const look = q.firstTry && !isPatternSkill(q.skill) && stubbornWords([...attempts, missedNow], now).has(q.wordId);
    advance(again(q), look ? { ...q, uid: ++uid, flash: true, relearn: true } : undefined);
  };

  // ---- the end ----
  if (!q) {
    const s = stats.current;
    const days = streak(attempts, Date.now(), [...states.map((x) => x.introducedAt), ...(s.learned ? [Date.now()] : [])]);
    const pct = s.answered ? Math.round((s.firstOk / s.answered) * 100) : null;
    const done = s.answered + s.learned > 0;
    return (
      <Overlay>
        <div class="topbar" style="position:absolute;right:0;left:0;top:0;z-index:2;justify-content:flex-end;pointer-events:none"><button class="icon-btn ring" style="pointer-events:auto" aria-label="Close" onClick={close}><Icon name="close" /></button></div>
        <div class="q" style="padding-top:0">
          <EndScene to={left ? total.current / (total.current + left) : 1} petals={pct === 100} />
          <div style="text-align:center;margin-top:-22px;position:relative">
            {pct === 100 && s.answered >= 5 && <Hanamaru big />}
            <div class="j" style="font-size:34px;line-height:1.2">{!done ? 'Nothing to practise' : left ? 'Round complete' : 'Session complete'}</div>
            {done && <div class="m" style="margin-top:6px">{pct === 100 ? 'Every answer right first time. Beautiful.' : pct !== null && pct >= 70 ? 'Well done. That is how words stay.' : 'Good work. The tricky ones come back soon, and that is how they stick.'}</div>}
          </div>
          {done && (
            <div class="card" style="margin-top:18px"><div class="stat" style="justify-content:space-around;text-align:center;gap:8px">
              {s.learned > 0 && <div><div class="big" style="font-size:34px">{s.learned}</div><div class="m">new {s.learned === 1 ? 'word' : 'words'}</div></div>}
              {s.answered > 0 && <div><div class="big" style="font-size:34px">{s.answered}</div><div class="m">reviewed</div></div>}
              {pct !== null && <div><div class="big" style="font-size:34px">{pct}%</div><div class="m">right first time</div></div>}
              <div><div class="big" style="font-size:34px">{days}</div><div class="m">day streak</div></div>
            </div></div>
          )}
          <Moves moves={roundMoves(asked.current, before.current, schedule, Date.now())} />
          {missed.current.size > 0 && (
            <div class="section"><h2>Worth another look</h2>
              {[...missed.current.values()].map((m) => { const g = m.grammar && GRAMMAR.find((l) => l.id === m.grammar); if (g) return <div class="row" key={`g${g.id}`}><span class="j" lang="ja" style="font-size:20px">{g.particle}</span><span class="m">Grammar: {g.title}</span></div>; const w = words.find((x) => x.id === m.wordId)!; return <div class="row" key={m.wordId + m.skill}><span><span class="j" lang="ja" style="font-size:20px">{w.text}</span> <span class="m" lang="ja">{w.reading}</span></span><span class="m">{w.meaning}</span></div>; })}
            </div>
          )}
        </div>
        <div class="foot">
          {left > 0 && <button class="btn primary" name="next-round" onClick={onMore}>Keep going ({left} left)</button>}
          {missed.current.size > 0 && <button class={`btn ${left ? 'accent' : 'primary'}`} style={left ? 'width:100%;margin-top:6px' : ''} onClick={() => onAgain([...missed.current.values()])}>Practise these again</button>}
          <button class={`btn ${missed.current.size || left ? 'accent' : 'primary'}`} style={missed.current.size || left ? 'width:100%;margin-top:6px' : ''} onClick={close}>Done</button>
        </div>
      </Overlay>
    );
  }
  const progress = Math.min(100, Math.round((resolved.current / Math.max(1, total.current)) * 100));
  const count = `${Math.min(resolved.current + 1, total.current)} of ${total.current}`;
  if (quiz) return <Overlay><Top progress={progress} count={count} onClose={close} label={q.second ? 'One more try' : `Grammar · ${quiz.lesson.title}`} /><GrammarAsk key={q.uid} quiz={quiz} onDone={answered} /></Overlay>;
  if (!word) return null;

  // new word: lesson card
  if (q.flash) {
    const roma = romajiOf(word.reading || word.text, word.meaning);
    return (
      <Overlay>
        <Top progress={progress} count={count} onClose={close} label={q.relearn ? 'Look again' : 'New word'} />
        <div class="q"><div class="stage">
          <div class="qcard lesson" key={q.uid}>
            <span class="tag">{q.relearn ? 'This one keeps slipping' : 'New word'}</span>
            <div class="ja" lang="ja" style="margin-top:14px">{word.text}</div>
            {word.reading && word.reading !== word.text && <div class="reading" lang="ja">{word.reading}</div>}
            <div class="roma">{roma}</div>
            <div class="en" style="font-size:28px;margin-top:6px">{word.meaning}</div>
            {word.note && <div class="hint">{word.note}</div>}
            {speechSupported() && <button class="btn" style="margin-top:14px" onClick={() => speakWord(word, settings.speechRate)}><Icon name="speaker" /> Listen</button>}
            {!q.relearn && <div class="hint" style="margin-top:12px">Take a good look. You will be asked about it tomorrow.</div>}
          </div>
          {q.relearn && <>
            {word.examples?.[0] && <button class="example relearn-example" onClick={() => speak(word.examples[0]!.ja, settings.speechRate)}><span class="j" lang="ja">{word.examples[0].ja}</span><span class="m">{word.examples[0].en}</span><Icon name="speaker" size={18} /></button>}
            <Trick key={q.uid} word={word} />
          </>}
        </div></div>
        <div class="foot"><button class="btn primary" disabled={busy} onClick={learn}>Got it</button></div>
      </Overlay>
    );
  }
  if (!ex) return null;

  const showKana = ex.typed === 'romaji' && typed ? previewKana(typed) : '';
  const other = fb && !fb.correct && ex.options.length > 0 && ex.skill !== 'reading' ? pickedWord(words, word, fb.picked ?? '', ex.optionsJa) : undefined;
  const sayWord = speechSupported() ? (w: Word) => speakWord(w, settings.speechRate) : undefined;
  const needsNext = !!fb && (!fb.correct || fb.mistakes.length > 0);
  return (
    <Overlay>
      <Top progress={progress} count={count} onClose={close} label={q.second ? 'One more try' : q.reason} />
      <div class="q" ref={scroller}><div class="stage">
        {combo >= 3 && <div style="text-align:center;margin-bottom:8px"><span class="combo" key={combo}><Blossom size={16} /> {combo} in a row</span></div>}
        {other ? <div class="qcard split" data-versus="" key={`v${q.uid}`}><Versus asked={wordSide(word, sayWord)} picked={wordSide(other, sayWord)} /></div> : <div class="qcard" key={q.uid}>
          {q.second && <span class="tag">One more try</span>}
          {ex.promptKind === 'audio'
            ? <button class="btn sound-btn" aria-label="Play audio" onClick={() => speakWord(word, settings.speechRate)}><Icon name="speaker" size={40} /></button>
            : <>
              {ex.promptKind === 'ja' && <button class="say" aria-label="Hear the word" onClick={() => speakWord(word, settings.speechRate)}><Icon name="speaker" size={18} /></button>}
              {ex.promptKind === 'sentence'
                ? <><div class="ja sentence" lang="ja">{ex.prompt}</div><div class="en gloss">{ex.gloss}</div></>
                : <><div class={ex.promptKind === 'ja' ? 'ja' : 'en'} lang={ex.promptKind === 'ja' ? 'ja' : undefined}>{ex.prompt}</div>{ex.gloss && <div class="en gloss">{ex.gloss}</div>}</>}
            </>}
          {ex.help && <div class="reading help" lang="ja">{ex.help}</div>}
          {ex.form && <div class="form-ask"><span class="tag">{ex.form.name}</span><div class="en cue">{ex.form.cue}</div>
            {ex.form.example && <div class="m">Like <span lang="ja">{ex.form.example.from} → <b>{ex.form.example.to}</b></span></div>}</div>}
          <div class="hint">{ex.hint}</div>
          {fb?.correct && <Hanamaru />}
        </div>}

        {ex.type === 'flashcard' && !fb && <div class="opts"><button class="opt" onClick={() => submit('yes')}>I knew it</button><button class="opt" onClick={() => submit('no')}>I didn’t</button></div>}
        {ex.options.length > 0 && (
          <div class="opts" key={`o${q.uid}`}>
            {ex.options.map((o) => {
              const cls = !fb ? '' : o === ex.answer ? ' good' : o === fb.picked ? ' bad' : ' dim';
              return <button key={o} class={`opt${ex.optionsJa ? ' ja' : ''}${cls}`} lang={ex.optionsJa ? 'ja' : undefined} disabled={!!fb} onClick={() => submit(o)}>{o}{ex.optionHelp[o] && <small class="ohelp" lang="ja">{ex.optionHelp[o]}</small>}</button>;
            })}
          </div>
        )}
        {ex.typed && (
          // the field is never disabled or replaced: that closes the iPhone keyboard after every answer. Return also means Next.
          <form class="opts" onSubmit={(e) => { e.preventDefault(); if (fb) { if (Date.now() - answeredAt.current > 400) next(); } else if (typed.trim()) void submit(typed); }}>
            <input ref={inputRef} class={`input${ex.typed === 'romaji' ? '' : ' ja'}${fb ? ' done' : ''}`} lang={ex.typed === 'romaji' ? 'en' : 'ja'} value={typed} autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck={false} enterkeyhint="done"
              aria-label="Your answer" placeholder={ex.typed === 'romaji' ? 'romaji' : 'Japanese'} onInput={(e) => { const el = e.target as HTMLInputElement; if (fb) el.value = typed; else setTyped(el.value); }} />
            {nudge && !fb && <div class="nudge" role="status">{nudge}</div>}
            {showKana && <div class="m" lang="ja">{showKana}</div>}
            {!fb && !nudge && ex.typed !== 'romaji' && <div class="m">Use the Japanese keyboard. Romaji is not accepted here.</div>}
            {!fb && <button class="btn primary" type="submit" onMouseDown={keepFocus} disabled={!typed.trim() || busy}>Check</button>}
          </form>
        )}

        {fb && (
          <div class={`feedback rich ${fb.correct ? 'good' : 'bad'}`} role="status">
            <b>{fb.correct ? (fb.mistakes.length ? 'Correct' : 'Lovely') : 'Not quite'}</b>
            {ex.form && !fb.correct && formSeen(inflect(word)!, fb.picked ?? '') && <div class="m" style="margin-top:2px">{formSeen(inflect(word)!, fb.picked ?? '')}</div>}
            {!fb.correct && ex.skill === 'kanji' && <KanjiPair picked={fb.picked ?? ''} answer={ex.answer} />}
            {ex.filled && <div class="filled"><span class="j" lang="ja">{ex.filled}</span><button class="say-inline" aria-label="Hear the sentence" onClick={() => speak(ex.filled!, settings.speechRate)}><Icon name="speaker" size={18} /></button></div>}
            {!fb.correct && ex.typed && <div style="margin-top:4px">Answer: <span class="j" lang="ja" style="font-size:20px">{ex.answer}</span></div>}
            {ex.form && <div class="rule"><span lang="ja">{ex.form.rule}</span>{speechSupported() && <button type="button" class="say-inline" aria-label="Hear the answer" onMouseDown={keepFocus} onClick={() => speak(ex.form!.say, settings.speechRate)}><Icon name="speaker" size={18} /></button>}</div>}
            {fb.mistakes.length > 0 && explainMistakes(fb.mistakes).map((l) => <div class="m" key={l} style="margin-top:2px">{l}</div>)}
            {fb.variantNote && <div class="m" style="margin-top:2px">{fb.variantNote}</div>}
            {!other && <div class="m" style="margin-top:6px"><span lang="ja">{word.text}</span> · <span lang="ja">{word.reading}</span> · {romajiOf(word.reading || word.text, word.meaning)} · {word.meaning}</div>}
            {!fb.correct && !q.second && <div class="m" style="margin-top:6px">It will come back once more at the end.</div>}
          </div>
        )}
      </div></div>
      <div class="foot">{needsNext && <button class="btn primary" onMouseDown={ex.typed ? keepFocus : undefined} onClick={next}>Next</button>}</div>
    </Overlay>
  );
}

/** After a wrong look-alike kanji: what each of the two means. */
function KanjiPair({ picked, answer }: { picked: string; answer: string }) {
  const pair = swapped(picked, answer);
  const { table } = useKanjiTable(!!pair);
  const mean = (c: string) => (table?.[c]?.[3] ?? []).slice(0, 2).join(', ');
  return pair && mean(pair[0]) ? <div class="m picked"><span lang="ja">{pair[0]}</span> is “{mean(pair[0])}”, <span lang="ja">{pair[1]}</span> is “{mean(pair[1])}”.</div> : null;
}

/** The picture above a finished round: the sun climbs as far as the round has brought today's reviews. */
function EndScene({ to, petals }: { to: number; petals: boolean }) {
  const [sun, setSun] = useState(0);
  useEffect(() => { const t = window.setTimeout(() => setSun(to), 300); return () => window.clearTimeout(t); }, [to]);
  return <Scene end done={sun} petals={petals} />;
}

/** A reminder in the learner's own words, kept as the note of the word. */
function Trick({ word }: { word: Word }) {
  const { repo, reload } = useApp();
  const [v, setV] = useState(word.note ?? '');
  const [saved, setSaved] = useState(false);
  const save = async () => { const note = v.trim() || null; if (note === (word.note ?? null)) return; await repo.updateWord(word.id, { note }); setSaved(true); await reload(); };
  return (
    <label class="field trick"><span>What could remind you of it? {saved && <b>Saved</b>}</span>
      <input class="input" value={v} maxLength={120} placeholder="A picture, a sound, a silly story" onInput={(e) => { setSaved(false); setV((e.target as HTMLInputElement).value); }} onBlur={() => void save()} />
    </label>
  );
}

function Overlay({ children }: { children: preact.ComponentChildren }) {
  return <Focus>{children}</Focus>;
}
function Top({ progress, count, onClose, label }: { progress: number; count: string; onClose: () => void; label: string }) {
  return (
    <div class="topbar">
      <button class="icon-btn" aria-label="End session" onClick={onClose}><Icon name="close" /></button>
      <div style="flex:1">
        <div class="track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><i style={`width:${progress}%`}>{progress > 0 && <span class="tip"><Blossom size={22} /></span>}</i></div>
        <div class="m step-line"><span>{label}</span><b class="step-count">{count}</b></div>
      </div>
      <span style="width:8px" />
    </div>
  );
}
export type { Skill };
