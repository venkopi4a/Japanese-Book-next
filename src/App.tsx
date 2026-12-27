import { useState } from 'preact/hooks';
import { Icon } from './app/icons';
import { AddSheet } from './ui/AddSheet';
import { LookupSheet } from './ui/LookupSheet';
import { Kana } from './ui/Kana';
import { KanaSession, type KanaMode } from './ui/KanaSession';
import { Notebook } from './ui/Notebook';
import { PhotoFlow } from './ui/PhotoFlow';
import { Practice } from './ui/Practice';
import { WordSession } from './ui/WordSession';
import { newWordsLesson, type WordLesson } from './domain/wordPath';
import { roundOf } from './domain/session';
import type { Word } from './domain/types';
import { Progress } from './ui/Progress';
import { Session, type SessionItem } from './ui/Session';
import { SettingsSheet } from './ui/SettingsSheet';
import { Today } from './ui/Today';
import { WordSheet } from './ui/WordSheet';

type Tab = 'today' | 'kana' | 'notebook' | 'practice' | 'progress';
const TABS: [Tab, string][] = [['today', 'Today'], ['kana', 'Kana'], ['notebook', 'Notebook'], ['practice', 'Words'], ['progress', 'Progress']];

export function App() {
  const [tab, setTab] = useState<Tab>('today');
  const [session, setSession] = useState<{ title: string; items: SessionItem[]; rest: SessionItem[]; key: number } | null>(null);
  const [word, setWord] = useState<{ id: string | null } | null>(null);
  const [settings, setSettings] = useState(false);
  const [pTopics, setPTopics] = useState<{ topics: string[]; key: number }>({ topics: [], key: 0 });
  const start = (title: string, all: SessionItem[]) => { const [items, rest] = roundOf(all); if (items.length) setSession({ title, items, rest, key: Date.now() }); };
  const [wordLesson, setWordLesson] = useState<{ lesson: WordLesson; key: number } | null>(null);
  const startLesson = (lesson: WordLesson) => setWordLesson({ lesson, key: Date.now() });
  const learnNow = (added: Word[]) => { setLookup(false); if (added.length) startLesson(newWordsLesson(added)); };
  const [kana, setKana] = useState<{ mode: KanaMode; key: number } | null>(null);
  const startKana = (mode: KanaMode) => { if (mode.kind === 'lesson' || mode.items.length) setKana({ mode, key: Date.now() }); };
  const [addOpen, setAddOpen] = useState(false);
  const [lookup, setLookup] = useState(false);
  const [flow, setFlow] = useState<{ files: File[]; resume: boolean; key: number } | null>(null);
  const add = () => setAddOpen(true);
  return (
    <div class="shell">
      {tab === 'today' && <Today onStart={start} onLesson={startLesson} onKana={startKana} onKanaTab={() => setTab('kana')} onWordsTab={() => setTab('practice')} onAdd={add} onSettings={() => setSettings(true)} onTopic={(t) => { setPTopics({ topics: [t], key: Date.now() }); setTab('practice'); }} />}
      {tab === 'kana' && <Kana onStart={startKana} onSettings={() => setSettings(true)} />}
      {tab === 'notebook' && <Notebook onOpen={(id) => setWord({ id })} onAdd={add} onSettings={() => setSettings(true)} />}
      {tab === 'practice' && <Practice key={pTopics.key} initialTopics={pTopics.topics} onStart={start} onLesson={startLesson} onAdd={add} onSettings={() => setSettings(true)} />}
      {tab === 'progress' && <Progress onStart={start} onAdd={add} onSettings={() => setSettings(true)} onOpen={(id) => setWord({ id })} />}
      <nav class="tabbar" aria-label="Main">
        {TABS.map(([k, label]) => <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => setTab(k)}><Icon name={k} />{label}</button>)}
      </nav>
      {session && <Session key={session.key} title={session.title} items={session.items} left={session.rest.length} onMore={() => start(session.title, session.rest)} onClose={() => setSession(null)} onAgain={(items) => setSession({ ...session, title: 'Missed words', items, key: Date.now() })} />}
      {wordLesson && <WordSession key={wordLesson.key} lesson={wordLesson.lesson} onStart={startLesson} onClose={() => setWordLesson(null)} />}
      {kana && <KanaSession key={kana.key} mode={kana.mode} onStart={startKana} onClose={() => setKana(null)} />}
      {word && <WordSheet key={word.id ?? 'new'} wordId={word.id} onClose={() => setWord(null)} />}
      {addOpen && <AddSheet onClose={() => setAddOpen(false)} onType={() => { setAddOpen(false); setLookup(true); }}
        onPick={(files) => { setAddOpen(false); setFlow({ files, resume: false, key: Date.now() }); }}
        onResume={() => { setAddOpen(false); setFlow({ files: [], resume: true, key: Date.now() }); }} />}
      {lookup && <LookupSheet onClose={() => setLookup(false)} onManual={() => { setLookup(false); setWord({ id: null }); }} onLearn={learnNow} />}
      {flow && <PhotoFlow key={flow.key} files={flow.files} resume={flow.resume} onClose={() => setFlow(null)} onLearn={learnNow} />}
      {settings && <SettingsSheet onClose={() => setSettings(false)} />}
    </div>
  );
}
