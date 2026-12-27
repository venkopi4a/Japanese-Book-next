import { useEffect, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { Icon } from '../app/icons';
import { speak, speechSupported } from '../app/speech';
import type { KanaChar } from '../domain/kanaCourse';
import { WRITE_ROUND, writeRound } from '../domain/writeKana';
import { Focus } from './Layer';
import { Hanamaru } from './Hanamaru';
import { TracePad } from './TraceKana';

/** Practise > Write from memory: hear a kana you know, write it without a guide. Practice only, nothing is graded or saved. */
export function WriteKana({ onClose }: { onClose: () => void }) {
  const { settings, kana } = useApp();
  const [round, setRound] = useState(() => writeRound(kana.levels, kana.form, Date.now()));
  const [i, setI] = useState(0);
  const [guide, setGuide] = useState(false);
  const [state, setState] = useState<'write' | 'ok' | 'helped'>('write');
  const [hard, setHard] = useState<KanaChar[]>([]);
  const [take, setTake] = useState(0);
  const k = round[i], done = !k;
  const say = () => { if (k) speak(k.char, settings.speechRate); };
  useEffect(() => { if (k && settings.autoPlay) say(); }, [i, take]);
  const finish = (helped: boolean) => { const h = helped || guide; setState(h ? 'helped' : 'ok'); if (h) setHard((x) => (x.includes(k!) ? x : [...x, k!])); };
  const go = (n: number) => { setState('write'); setGuide(false); setI(n); setTake((t) => t + 1); };
  const again = (list: KanaChar[]) => { setRound(list); setHard([]); go(0); };
  return (
    <Focus class="kana-session" label="Write from memory">
      <div class="topbar">
        <button class="icon-btn" aria-label="End session" onClick={onClose}><Icon name="close" /></button>
        <div style="flex:1"><div class="m step-line"><span>Write from memory</span><b class="step-count">{done ? 'Done' : `${i + 1} of ${round.length}`}</b></div></div>
        <span style="width:8px" />
      </div>
      {k && <>
        <div class="q"><div class="stage">
          <div class="write-ask">{speechSupported() && <button class="btn sound-btn" aria-label="Play audio" onClick={say}><Icon name="speaker" size={26} /></button>}
            <div><div class="roma-big">{k.romaji}</div><div class="m">{k.script}</div></div></div>
          <TracePad key={`${k.id}-${take}`} char={k.char} guide={guide} memory={!guide} onFinish={finish} />
          {state !== 'write' && <div style="text-align:center"><span class="j" lang="ja" style="font-size:44px;line-height:1.1">{k.char}</span><div class="m">{state === 'ok' ? 'From memory. Compare it with the printed one.' : 'With a little help. Try it once more at the end.'}</div></div>}
        </div></div>
        <div class="foot">{state === 'write'
          ? <button class="btn" style="width:100%" name="show-kana" disabled={guide} onClick={() => { setGuide(true); setTake((t) => t + 1); }}>I forgot, show me</button>
          : <button class="btn primary" name="next-kana" onClick={() => go(i + 1)}>{i + 1 < round.length ? 'Next' : 'Finish'}</button>}</div>
      </>}
      {done && <>
        <div class="q"><div class="stage" style="text-align:center">
          {round.length > 0 && !hard.length && <Hanamaru big />}
          <div class="j" style="font-size:30px;margin-top:10px">{round.length - hard.length} of {round.length} from memory</div>
          <p class="m" style="margin:8px 0 18px">{hard.length ? 'These needed help:' : 'Every one without help.'}</p>
          {hard.length > 0 && <div class="lesson-row" lang="ja">{hard.map((x) => <span key={x.id} class="j">{x.char}</span>)}</div>}
        </div></div>
        <div class="foot">
          {hard.length > 0 && <button class="btn primary" name="write-again" onClick={() => again(hard)}>Write these again</button>}
          {!hard.length && <button class="btn primary" name="write-more" onClick={() => again(writeRound(kana.levels, kana.form, Date.now()))}>Another {WRITE_ROUND}</button>}
          <button class="btn accent" style="width:100%;margin-top:6px" onClick={onClose}>Done</button>
        </div>
      </>}
    </Focus>
  );
}
