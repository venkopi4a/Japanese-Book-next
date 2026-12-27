import { useKept, useKeptScroll } from '../app/kept';
import { Icon } from '../app/icons';
import { GrammarList } from './Grammar';
import { KanaView, type StartKana } from './Kana';
import { Seg } from './Seg';
import { WordLessonCard, WordPath, useWordPath, type StartWordLesson } from './WordPath';

export type LearnView = 'words' | 'kana' | 'grammar';

/** Everything that teaches something new. Practising what was learned lives in the Practise tab. */
export function Learn({ onLesson, onKana, onSettings }: { onLesson: StartWordLesson; onKana: StartKana; onSettings: () => void }) {
  const [view, setView] = useKept<LearnView>('learn.view', 'words');
  const scroll = useKeptScroll(`learn.${view}`);
  const path = useWordPath();
  return (
    <div class="screen" ref={scroll}>
      <div class="head"><h1>Learn</h1><button class="icon-btn ring" aria-label="Settings" onClick={onSettings}><Icon name="gear" size={20} /></button></div>
      <Seg label="What to learn" value={view} onChange={setView} style="margin:0 0 14px" options={[['words', 'Words'], ['kana', 'Kana'], ['grammar', 'Grammar']]} />
      {view === 'words' ? <>
        <WordLessonCard next={path.next} onStart={onLesson} />
        <div class="section" style="margin-top:18px"><h2>Your units</h2><WordPath onStart={onLesson} /></div>
      </> : view === 'kana' ? <KanaView onStart={onKana} /> : <GrammarList />}
    </div>
  );
}
