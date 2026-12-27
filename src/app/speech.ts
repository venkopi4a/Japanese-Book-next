import recordings from '../data/audio.json';
import { audioKey } from './audioKey';
import { clipUrl, ownClip, soundClip } from './voicePack';

const RECORDINGS = recordings as Record<string, string>;
/**
 * The URL of a recording of this text, or null when there is none (then the phone voice is used).
 * written: the word as it is written, for words that sound the same but have another melody (箸 and 橋, both はし).
 */
export function recordingUrl(text: string, written = ''): string | null {
  const own = written ? ownClip(text, written) : null;
  if (own) return clipUrl(own);
  const file = RECORDINGS[audioKey(text)];
  if (file) return `${import.meta.env.BASE_URL}audio/${file}`;
  const clip = soundClip(text);
  return clip ? clipUrl(clip) : null;
}

let player: HTMLAudioElement | null = null;
const getPlayer = () => (player ??= typeof Audio !== 'undefined' ? new Audio() : null);

let mode: 'recorded' | 'device' = 'recorded';
export const setVoiceMode = (m: 'recorded' | 'device') => { mode = m; };

export const speechSupported = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';

export interface VoiceLike { name: string; lang: string; voiceURI: string; localService?: boolean }

const isJapanese = (v: VoiceLike) => v.lang.replace('_', '-').toLowerCase().startsWith('ja');

/** Higher is more natural: Premium and Enhanced voices (free downloads on iPhone) beat the compact default. */
/**
 * Apple's Eloquence screen-reader voices (Eddy, Flo, Grandma …) are offered for Japanese on iPhone too, and are the
 * most robotic of all. They rank last, so "Best available" is Kyoko rather than Eddy.
 */
const ELOQUENCE = /^(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
export const isRobotic = (v: VoiceLike) => ELOQUENCE.test(v.name) || /eloquence/i.test(v.voiceURI);

export function voiceQuality(v: VoiceLike): number {
  if (isRobotic(v)) return -1;
  const s = `${v.name} ${v.voiceURI}`.toLowerCase();
  if (s.includes('premium')) return 3;
  if (s.includes('enhanced') || s.includes('natural') || s.includes('neural')) return 2;
  if (s.includes('google')) return 2;
  if (s.includes('compact')) return 0;
  return 1;
}

/** The Japanese voices this device offers, most natural first. */
export function rankVoices<T extends VoiceLike>(all: T[]): T[] {
  return all.filter(isJapanese).sort((a, b) => voiceQuality(b) - voiceQuality(a) || a.name.localeCompare(b.name));
}

/** "O-Ren (Enhanced)" → "o-ren": the same voice in any quality. */
const baseName = (name: string) => name.toLowerCase().replace(/\s*\((enhanced|premium|compact|拡張|高品質)\)\s*/g, '').trim();

/**
 * The chosen voice, found even if iOS reports it differently after a restart:
 * by its id, else by its exact name, else the best quality of a voice with the same name.
 * Without a match: the most natural Japanese voice available.
 */
export function chooseVoice<T extends VoiceLike>(all: T[], uri: string, name = ''): T | undefined {
  const ranked = rankVoices(all);
  if (uri || name) {
    const hit = ranked.find((v) => uri && v.voiceURI === uri)
      ?? ranked.find((v) => name && v.name === name)
      ?? ranked.find((v) => name && baseName(v.name) === baseName(name));
    if (hit) return hit;
  }
  return ranked[0];
}

/** Whether the chosen voice is in this list (otherwise iOS has not handed it over yet). */
export const hasVoice = (all: VoiceLike[], uri: string, name = '') =>
  !!rankVoices(all).find((v) => (uri && v.voiceURI === uri) || (name && (v.name === name || baseName(v.name) === baseName(name))));

/**
 * Every voice seen during this visit. After a restart iPhones often return the basic voices first and the Enhanced
 * ones seconds later, and sometimes a shorter list in between; remembering what was seen keeps the choice usable.
 */
const seen = new Map<string, SpeechSynthesisVoice>();
const allVoices = (): SpeechSynthesisVoice[] => {
  if (!speechSupported()) return [];
  for (const v of speechSynthesis.getVoices()) seen.set(v.voiceURI || v.name, v);
  return [...seen.values()];
};
export const japaneseVoices = (): SpeechSynthesisVoice[] => rankVoices(allVoices());

/**
 * Keeps asking the phone for its voices for `timeoutMs` (10 s), because Enhanced voices can arrive late,
 * and reports every time the list grows. It does not stop early when the list looks stable.
 */
export function loadVoices(getAll: () => VoiceLike[] = allVoices, onUpdate?: (v: VoiceLike[]) => void, timeoutMs = 10000, everyMs = 300): Promise<VoiceLike[]> {
  return new Promise((resolve) => {
    let last = -1, waited = 0;
    const tick = () => {
      const all = rankVoices(getAll());
      if (all.length !== last) { last = all.length; onUpdate?.(all); }
      if (waited >= timeoutMs) { resolve(all); return; }
      waited += everyMs; setTimeout(tick, everyMs);
    };
    tick();
  });
}

/** Voices often load a moment after the page; this calls back when the list changes. */
export function onVoicesChanged(cb: () => void): () => void {
  if (!speechSupported()) return () => {};
  speechSynthesis.addEventListener('voiceschanged', cb);
  return () => speechSynthesis.removeEventListener('voiceschanged', cb);
}

let preferred = { uri: '', name: '' };
export const setPreferredVoice = (uri: string, name = '') => { preferred = { uri, name }; };

let unlocked = false;
/**
 * iPhones only allow sound that starts from a tap. The first tap plays a silent sound on the shared player and an
 * empty utterance, after which the app may play by itself (e.g. right after an answer).
 */
export function unlockAudio() {
  if (unlocked) return;
  unlocked = true;
  const p = getPlayer();
  if (p) {
    p.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';
    p.play().then(() => p.pause()).catch(() => { unlocked = false; });
  }
  if (speechSupported()) { try { speechSynthesis.speak(new SpeechSynthesisUtterance('')); allVoices(); } catch { /* not allowed yet */ } }
}

/** Speaks Japanese: the app's natural recording when it has one (and the setting allows), otherwise the phone voice. */
export function speak(text: string, rate = 0.9, written = '') {
  if (!text) return;
  cancelSequence();
  const { uri, name } = preferred;
  const url = mode === 'recorded' ? recordingUrl(text, written) : null;
  const p = getPlayer();
  if (url && p) {
    if (speechSupported()) speechSynthesis.cancel();
    p.pause();
    p.src = url;
    p.playbackRate = rate / 0.9; // the speed setting: 0.9 is normal
    p.play().catch(() => speakWithPhone(text, rate, uri, name)); // if the phone refuses, still say something
    return;
  }
  speakWithPhone(text, rate, uri, name);
}

/** Speaks a word: by its reading, with the melody of the written word. */
export const speakWord = (w: { text: string; reading: string }, rate = 0.9) => speak(w.reading || w.text, rate, w.text);

/** Always the phone's own voice (for words the app has no recording of, or when "Phone voice" is chosen). */
export function speakWithPhone(text: string, rate = 0.9, uri = preferred.uri, name = preferred.name) {
  if (!speechSupported() || !text) return;
  player?.pause();
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = rate;
  const v = chooseVoice(allVoices(), uri, name);
  // iOS can ignore the chosen voice unless the language matches that voice exactly (ja-JP vs ja_JP)
  u.lang = v?.lang ?? 'ja-JP';
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}

let sequenceId = 0;
const cancelSequence = () => { sequenceId++; if (player) player.onended = null; };

/**
 * Plays recordings one after the other with a short pause (e.g. a kana, then its example word).
 * Any new speak() or sequence cancels the rest. Without recordings for every part, only the first part is spoken.
 */
export function speakSequence(texts: string[], rate = 0.9, gapMs = 450) {
  const urls = mode === 'recorded' ? texts.map((t) => recordingUrl(t)) : [];
  const p = getPlayer();
  if (!p || urls.length !== texts.length || urls.some((u) => !u)) { speak(texts[0] ?? '', rate); return; }
  speak(texts[0]!, rate);
  const id = sequenceId; // speak() just cancelled older sequences; this one owns the current id
  let i = 1;
  const next = () => {
    p.onended = null;
    if (id !== sequenceId || i >= texts.length) return;
    const url = urls[i++]!;
    window.setTimeout(() => {
      if (id !== sequenceId) return;
      p.onended = i < texts.length ? next : null;
      p.src = url; p.playbackRate = rate / 0.9; p.play().catch(() => undefined);
    }, gapMs);
  };
  p.onended = next;
}
