import type { Word } from '../domain/types';
import { inflect } from '../domain/formDrill';
import { audioKey } from './audioKey';

/**
 * The voice pack: recordings of about 3,000 common words, their everyday forms and one checked sentence each
 * (public/voice, made by scripts/make-voice.py). Too big to hand to every phone, so the app knows only the list of names
 * (src/data/voice.json) and the offline worker fetches the clips of the words in this notebook.
 *
 * A clip is named after what it says: the sound, or "text|sound" for a word that sounds the same but has another melody
 * (箸 and 橋 are both はし).
 */
const NAME = 10; // characters of a name
let names: Set<string> | null = null;
let loading: Promise<void> | null = null;

/** 40 bits from two FNV-1a hashes, the same as name_of in scripts/make-voice.py. */
export function clipName(key: string): string {
  let a = 2166136261, b = 3141592653;
  for (const c of new TextEncoder().encode(key)) { a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b ^ c, 16777619) >>> 0; }
  return a.toString(16).padStart(8, '0') + (b & 255).toString(16).padStart(2, '0');
}

export function loadVoicePack(): Promise<void> {
  return (loading ??= import('../data/voice.json').then((m) => { const all = (m.default as { names: string }).names; names = new Set(Array.from({ length: all.length / NAME }, (_, i) => all.slice(i * NAME, (i + 1) * NAME))); })
    .catch(() => { loading = null; }));
}

const has = (key: string) => { const n = clipName(key); return names?.has(n) ? n : null; };
/** The clip made for exactly this written word, when it has a melody of its own. */
export const ownClip = (reading: string, written: string) => has(`${written.normalize('NFKC')}|${audioKey(reading)}`);
export const soundClip = (text: string) => has(audioKey(text));
export const clipUrl = (name: string) => `${import.meta.env.BASE_URL}voice/${name}.m4a`;

/** The clips the words of a notebook need: each word, its forms and its example sentences. */
export function clipsFor(words: Word[]): string[] {
  const out = new Set<string>();
  const add = (reading: string, written: string) => { const n = ownClip(reading, written) ?? soundClip(reading); if (n) out.add(n); };
  const live = words.filter((w) => !w.deletedAt);
  // the words themselves first: they are needed most
  for (const w of live) add(w.reading || w.text, w.text);
  for (const w of live) for (const e of w.examples ?? []) add(e.ja, e.ja);
  for (const w of live) for (const f of Object.values(inflect(w)?.forms ?? {})) add(f.reading, f.text);
  return [...out];
}

let sent = '';
/** Asks the offline worker to fetch the clips this notebook needs, so they also play without internet. */
export async function keepClips(words: Word[]): Promise<void> {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  await loadVoicePack();
  const files = clipsFor(words), key = files.join();
  if (!files.length || key === sent) return;
  sent = key;
  const reg = await navigator.serviceWorker.ready;
  reg.active?.postMessage({ type: 'KEEP_VOICE', files: files.map((n) => `voice/${n}.m4a`) });
}
