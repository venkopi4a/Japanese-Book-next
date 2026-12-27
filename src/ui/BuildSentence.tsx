import { Focus } from './Layer';
import { Hanamaru } from './Hanamaru';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { readingsKnown } from '../app/exercise';
import { hasKanji } from '../domain/kana';
import { useApp } from '../app/state';
import { Icon } from '../app/icons';
import { speak } from '../app/speech';
import { buildIsRight, buildQuestion, type BuildQuestion } from '../domain/grammar';
import { mulberry32, shuffle } from '../domain/distractors';
import { buildSentences } from '../domain/sentences';

/**
 * "Build it": the English sentence is shown and the Japanese is put together by tapping word tiles in order.
 * Tapping a placed tile sends it back. Check compares the spelled-out sentence, so two identical tiles (と … と)
 * may be placed in either order. Used by grammar lessons and reviews and by Words > Practise.
 * heard: the sentence is played instead of shown in English. note: a reminder shown after a wrong answer.
 */
export function BuildSentence({ q, last, heard, tag, note, onDone }: { q: BuildQuestion; last: boolean; heard?: boolean; tag?: string; note?: preact.ComponentChildren; onDone: (right: boolean) => void }) {
  const { settings, words, states } = useApp();
  const [placed, setPlaced] = useState<number[]>([]);
  const [result, setResult] = useState<null | boolean>(null);
  const say = () => speak(q.ja, settings.speechRate);
  useEffect(() => { if (heard && settings.autoPlay) say(); }, []);
  // kana under a kanji tile until the reading of that word is known, or the ear has nothing to match it with
  const kana = useMemo(() => { const known = readingsKnown(states); return new Map(words.filter((w) => !w.deletedAt && hasKanji(w.text) && !known.has(w.id)).map((w) => [w.text, w.reading])); }, [words, states]);
  const face = (t: string) => <>{t}{kana.has(t) && <small>{kana.get(t)}</small>}</>;
  const put = (i: number) => { if (result === null && !placed.includes(i)) setPlaced([...placed, i]); };
  const back = (at: number) => { if (result === null) setPlaced(placed.filter((_, k) => k !== at)); };
  const check = () => { const right = buildIsRight(q, placed.map((i) => q.tiles[i]!)); setResult(right); if (settings.autoPlay) say(); };
  return (
    <>
      <div class="q"><div class="stage">
        <div class="qcard build-card">
          {tag && <span class="tag">{tag}</span>}
          {heard ? <button class="btn sound-btn" aria-label="Play audio" onClick={say}><Icon name="speaker" size={40} /></button> : <div class="en gloss" style="font-size:22px">{q.en}</div>}
          <div class="hint">{heard ? 'Build the sentence you hear' : 'Tap the words in the right order'}</div>
          {result === true && <Hanamaru />}
        </div>
        <div class={`build-line${result === true ? ' good' : result === false ? ' bad' : ''}`} data-build-line="" aria-label="Your sentence">
          {placed.length === 0 ? <span class="m">Your sentence appears here</span> : placed.map((i, at) => (
            <button key={`${i}-${at}`} class="tile j placed" lang="ja" onClick={() => back(at)}>{face(q.tiles[i]!)}</button>
          ))}
        </div>
        <div class="tiles" data-tiles="">
          {q.tiles.map((t, i) => <button key={i} class={`tile j${placed.includes(i) ? ' used' : ''}`} lang="ja" disabled={placed.includes(i) || result !== null} onClick={() => put(i)}>{face(t)}</button>)}
        </div>
      </div></div>
      {result === null
        ? <div class="foot"><button class="btn primary" name="check-build" disabled={placed.length !== q.tiles.length} onClick={check}>Check</button></div>
        : <div class={`answer-bar show ${result ? 'good' : 'bad'}`} role="status">
          <div><b>{result ? 'Yes!' : 'Not quite.'}</b> <span class="j" lang="ja">{q.ja}</span></div>
          {heard && <div class="m" style="margin-top:4px">{q.en}</div>}
          {!result && note ? <div class="m" style="margin-top:4px">{note}</div> : !result && <div class="m why" style="margin-top:4px">Japanese puts the verb or です at the end, and each particle right after the word it marks.</div>}
          <div style="display:flex;gap:8px;margin-top:10px">
            <button class="btn" style="flex:none" aria-label="Hear the sentence" onClick={say}><Icon name="speaker" size={18} /></button>
            <button class="btn primary" style="flex:1" onClick={() => onDone(result)}>{last ? 'Finish' : 'Next'}</button>
          </div>
        </div>}
    </>
  );
}

/** Words > Practise > Build sentences: a round of 8 sentences built from tiles. Practice only, nothing is saved. */
export function BuildPractice({ onClose }: { onClose: () => void }) {
  const { words, states } = useApp();
  const [round] = useState(() => {
    const met = new Set(states.filter((s) => s.skill === 'recognition').map((s) => s.wordId));
    const rng = mulberry32(Date.now());
    return shuffle(buildSentences(words, met), rng).slice(0, 8).map((s) => buildQuestion(s, rng));
  });
  const [i, setI] = useState(0);
  const [score, setScore] = useState(0);
  const done = i >= round.length;
  return (
    <Focus class="kana-session" label="Build sentences">
      <div class="topbar">
        <button class="icon-btn" aria-label="End session" onClick={onClose}><Icon name="close" /></button>
        <div style="flex:1"><div class="m step-line"><span>Build sentences</span><b class="step-count">{done ? 'Done' : `${i + 1} of ${round.length}`}</b></div></div>
        <span style="width:8px" />
      </div>
      {round.length === 0 && <div class="q"><div class="stage" style="text-align:center"><p class="m">No sentences yet. Add example sentences to your words, or start a word lesson first.</p><button class="btn primary" onClick={onClose}>Close</button></div></div>}
      {!done && round[i] && <BuildSentence key={i} q={round[i]!} last={i + 1 >= round.length} onDone={(right) => { if (right) setScore((s) => s + 1); setI(i + 1); }} />}
      {done && round.length > 0 && <div class="q"><div class="stage" style="text-align:center">
        <div class="big" style="font-size:34px">{score} of {round.length}</div>
        <p class="m" style="margin:8px 0 18px">{score === round.length ? 'Every sentence right.' : 'Particles go right after the word they mark, and the verb or です comes last.'}</p>
        <button class="btn primary" onClick={onClose}>Done</button>
      </div></div>}
    </Focus>
  );
}
