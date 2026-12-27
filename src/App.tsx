import { useState } from 'preact/hooks';
import { Icon } from './app/icons';
import { wakeKeyboard } from './app/keyboard';
import { keep } from './app/kept';
import { AddSheet } from './ui/AddSheet';
import { LookupSheet } from './ui/LookupSheet';
import { KanaSession, type KanaMode } from './ui/KanaSession';
import { Learn, type LearnView } from './ui/Learn';
import { Notebook } from './ui/Notebook';
import { PhotoFlow } from './ui/PhotoFlow';
import { Practise } from './ui/Practise';
import { WordSession } from './ui/WordSession';
import { newWordsLesson, type WordLesson } from './domain/wordPath';
import { roundOf } from './domain/session';
import type { Word } from './domain/types';
import { Progress } from './ui/Progress';
import { Session, type SessionItem } from './ui/Session';
import { SettingsSheet } from './ui/SettingsSheet';
import { Today } from './ui/Today';
import { WordSheet } from './ui/WordSheet';

type Tab = 'today' | 'learn' | 'practice' | 'notebook';
/** The + sits in the middle, under the thumb: adding a word is what this app is opened for most. */
const TABS: [Tab | 'add', string][] = [['today', 'Today'], ['learn', 'Learn'], ['add', ''], ['practice', 'Practise'], ['notebook', 'Notebook']];
const at = (t: Tab) => TABS.findIndex(([k]) => k === t);

export function App() {
  const [{ tab, dir }, setView] = useState<{ tab: Tab; dir: string }>({ tab: 'today', dir: '' });
  const [session, setSession] = useState<{ title: string; items: SessionItem[]; rest: SessionItem[]; key: number } | null>(null);
  const [word, setWord] = useState<{ id: string | null } | null>(null);
  const [settings, setSettings] = useState(false);
  const [progress, setProgress] = useState(false);
  const start = (title: string, all: SessionItem[]) => { const [items, rest] = roundOf(all); if (items.length) setSession({ title, items, rest, key: Date.now() }); };
  const [wordLesson, setWordLesson] = useState<{ lesson: WordLesson; key: number } | null>(null);
  const startLesson = (lesson: WordLesson) => setWordLesson({ lesson, key: Date.now() });
  const learnNow = (added: Word[]) => { setLookup(false); if (added.length) startLesson(newWordsLesson(added)); };
  const [kana, setKana] = useState<{ mode: KanaMode; key: number } | null>(null);
  const startKana = (mode: KanaMode) => { if (mode.kind === 'lesson' || mode.items.length) setKana({ mode, key: Date.now() }); };
  const [photo, setPhoto] = useState(false);
  const [lookup, setLookup] = useState(false);
  const [flow, setFlow] = useState<{ files: File[]; resume: boolean; key: number } | null>(null);
  const importPhotos = (files: File[], resume: boolean) => { setPhoto(false); setLookup(false); setFlow({ files, resume, key: Date.now() }); };
  const add = () => { wakeKeyboard(); setLookup(true); };
  const go = (to: Tab) => {
    if (to === tab) document.querySelector('.tabs > .screen')?.scrollTo({ top: 0, behavior: 'smooth' });
    else setView({ tab: to, dir: at(to) > at(tab) ? 'right' : 'left' });
  };
  const learn = (view: LearnView, chart = false) => { keep('learn.view', view); if (view === 'kana') keep('kana.view', chart ? 'chart' : 'path'); go('learn'); };
  const openSettings = () => setSettings(true);
  const covered = !!(session || wordLesson || kana || word || progress || flow || lookup || photo || settings);
  return (
    <div class="shell">
      <div class={`tabs${word?.id || progress ? ' under' : ''}`} data-dir={dir}>
        {tab === 'today' && <Today covered={covered} onStart={start} onLesson={startLesson} onKana={startKana} onLearn={learn} onPractise={() => go('practice')} onProgress={() => setProgress(true)} onSettings={openSettings} />}
        {tab === 'learn' && <Learn onLesson={startLesson} onKana={startKana} onSettings={openSettings} />}
        {tab === 'practice' && <Practise onStart={start} onKana={startKana} onSettings={openSettings} />}
        {tab === 'notebook' && <Notebook onOpen={(id) => setWord({ id })} onAdd={add} onSettings={openSettings} />}
      </div>
      <nav class="tabbar" aria-label="Main">
        <span class="ind" aria-hidden="true" style={`transform:translateX(${at(tab) * 100}%)`} />
        {TABS.map(([k, label]) => k === 'add'
          ? <button key={k} class="tab-add" aria-label="Add a word" onClick={add}><span><Icon name="plus" size={26} /></span></button>
          : <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}><Icon name={k} />{label}</button>)}
      </nav>
      {progress && <Progress onStart={start} onBack={() => setProgress(false)} onOpen={(id) => setWord({ id })} />}
      {session && <Session key={session.key} title={session.title} items={session.items} left={session.rest.length} onMore={() => start(session.title, session.rest)} onClose={() => setSession(null)} onAgain={(items) => setSession({ ...session, title: 'Missed words', items, key: Date.now() })} />}
      {wordLesson && <WordSession key={wordLesson.key} lesson={wordLesson.lesson} onStart={startLesson} onClose={() => setWordLesson(null)} />}
      {kana && <KanaSession key={kana.key} mode={kana.mode} onStart={startKana} onClose={() => setKana(null)} />}
      {word && <WordSheet key={word.id ?? 'new'} wordId={word.id} onClose={() => setWord(null)} />}
      {lookup && <LookupSheet onClose={() => setLookup(false)} onManual={() => { setLookup(false); setWord({ id: null }); }} onPhoto={() => { setLookup(false); setPhoto(true); }} onResume={() => importPhotos([], true)} onLearn={learnNow} />}
      {photo && <AddSheet onClose={() => setPhoto(false)} onPick={(files) => importPhotos(files, false)} onResume={() => importPhotos([], true)} />}
      {flow && <PhotoFlow key={flow.key} files={flow.files} resume={flow.resume} onClose={() => setFlow(null)} onLearn={learnNow} />}
      {settings && <SettingsSheet onClose={() => setSettings(false)} />}
    </div>
  );
}
