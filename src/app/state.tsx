import { requestPersistence } from './safety';
import { createContext } from 'preact';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fillExamples } from './examples';
import { forgetKept } from './kept';
import { keepClips, loadVoicePack } from './voicePack';
import type { ComponentChildren } from 'preact';
import { dbName, openUserDb } from '../data/db';
import { LIBRARY } from '../data/library';
import { Repo } from '../data/repo';
import { startOfDay } from '../domain/scheduler';
import { kanaSummary, type KanaSummary } from '../domain/kanaPlan';
import type { Attempt, SkillState, Word } from '../domain/types';
import { wordSchedules, type WordDue } from '../domain/wordSchedule';
import type { Profile } from './profiles';
import { DEFAULTS, applyTheme, loadSettings, saveSettings, type Settings } from './settings';
import { loadVoices, setPreferredVoice, setVoiceMode } from './speech';

interface ToastMsg { text: string; action?: { label: string; run: () => void } }
interface Ctx {
  repo: Repo; words: Word[]; states: SkillState[]; attempts: Attempt[];
  settings: Settings; setSettings: (p: Partial<Settings>) => void;
  reload: () => Promise<void>; toast: (text: string, action?: ToastMsg['action']) => void;
  profile: Profile; switchProfile: () => void;
  /** When each word is due and how long it has been remembered, worked out from the answers. */
  schedule: Map<string, WordDue>;
  /** How well each kana is known (new / learning / learned / mastered) and the counts per script. */
  kana: KanaSummary;
  /** Every hiragana learned (answered right at least once). Nothing is locked by it: words and kana are always open. */
  hiraganaDone: boolean;
  /** Until katakana is learned, katakana words show romaji help. */
  katakanaDone: boolean;
}
const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => useContext(AppCtx)!;

export function AppProvider({ profile, onSwitch, children }: { profile: Profile; onSwitch: () => void; children: ComponentChildren }) {
  const [ctx, setCtx] = useState<Pick<Ctx, 'repo' | 'words' | 'states' | 'attempts' | 'reload'> | null>(null);
  const [settings, setS] = useState<Settings>(DEFAULTS);
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const timer = useRef<number>(0);

  useEffect(() => {
    forgetKept();
    const s = loadSettings(profile.id);
    setS(s); applyTheme(s.theme); setPreferredVoice(s.voiceURI, s.voiceName); setVoiceMode(s.voiceMode);
    void loadVoicePack(); // which common words have a recording
    void loadVoices(); // warm up the voice list so the first word already uses the chosen voice
    (async () => {
      const repo = new Repo(await openUserDb(dbName(import.meta.env.BASE_URL, profile.id)));
      await repo.seedLibrary(LIBRARY);
      void repo.clearOutbox();
      void requestPersistence(); // ask the browser not to clear this data when space runs low
      const reload = async () => {
        const [words, states, attempts] = await Promise.all([repo.listWords(), repo.getStates(), repo.attemptsSince(0)]);
        setCtx({ repo, words, states, attempts, reload });
        // the learner's own words get example sentences in the background (once each); refresh when any did
        void fillExamples(repo, words, profile.id).then((n) => { if (n) void reload(); }, () => {});
      };
      await reload();
    })();
  }, [profile.id]);

  // a Home Screen app is resumed, not restarted: the next morning it must show the new day, not last night's "all done"
  useEffect(() => {
    if (!ctx) return;
    const day = startOfDay(Date.now());
    const back = () => { if (document.visibilityState === 'visible' && startOfDay(Date.now()) !== day) void ctx.reload(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [ctx]);

  // fetch the recordings of this notebook's words in the background, so they play at once and offline
  useEffect(() => { if (ctx && settings.voiceMode === 'recorded') void keepClips(ctx.words).catch(() => {}); }, [ctx?.words, settings.voiceMode]);

  const setSettings = useCallback((p: Partial<Settings>) => {
    setS((cur) => {
      const next = { ...cur, ...p };
      saveSettings(next, profile.id);
      if (p.theme) applyTheme(next.theme);
      if (p.voiceURI !== undefined || p.voiceName !== undefined) setPreferredVoice(next.voiceURI, next.voiceName);
      if (p.voiceMode !== undefined) setVoiceMode(next.voiceMode);
      return next;
    });
  }, [profile.id]);
  const toast = useCallback((text: string, action?: ToastMsg['action']) => {
    setMsg({ text, action });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), action ? 6000 : 2600);
  }, []);

  const value = useMemo(() => {
    if (!ctx) return null;
    const kana = kanaSummary(ctx.states, ctx.attempts);
    const done = (sc: 'hiragana' | 'katakana') => kana.learned[sc] === kana.total[sc];
    return { ...ctx, settings, setSettings, toast, profile, switchProfile: onSwitch, schedule: wordSchedules(ctx.states, ctx.attempts), kana, hiraganaDone: done('hiragana'), katakanaDone: done('katakana') };
  }, [ctx, settings, setSettings, toast, profile, onSwitch]);
  if (!value) return <div class="shell"><div class="empty"><span class="j">単語帳</span>Opening {profile.name}'s notebook</div></div>;
  return (
    <AppCtx.Provider value={value}>
      {children}
      {msg && <div class="toast" role="status">{msg.text}{msg.action && <button onClick={() => { msg.action!.run(); setMsg(null); }}>{msg.action.label}</button>}</div>}
    </AppCtx.Provider>
  );
}
