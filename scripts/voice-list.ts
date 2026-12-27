/**
 * What the voice pack (public/voice) should contain, as JSON for scripts/make-voice.py: the most common dictionary words, and
 * the everyday forms of the common verbs and い-adjectives. Run by Claude, not part of the app build:
 *   npx rolldown scripts/voice-list.ts --file /tmp/voice-list.mjs --platform node && node /tmp/voice-list.mjs > items.json
 */
import dictionary from '../src/data/dictionary.json';
import { EVERYDAY } from '../src/domain/everyday';
import { classOf, type DictEntry } from '../src/domain/lookup';
import { adjectiveForms, verbForms } from '../src/domain/conjugate';
import { SLOT_FILLERS } from '../src/domain/sentences';

const TOP = 6000, FORMS_TOP = 9000;
const SKIP = new Set(['suffix', 'prefix', 'counter', 'particle']);
const out: { kind: 'word' | 'form'; text: string; reading: string; rank: number; pos: string }[] = [];
const seen = new Set<string>();
const add = (kind: 'word' | 'form', text: string, reading: string, rank: number, pos: string) => {
  const k = `${text}|${reading}`;
  if (!seen.has(k)) { seen.add(k); out.push({ kind, text, reading, rank, pos }); }
};
for (const list of Object.values(EVERYDAY)) for (const [t, r, , pos] of list) add('word', t, r, 1, pos);
for (const list of Object.values(SLOT_FILLERS)) for (const [t, r] of list!) add('word', t, r, 1, '');
const entries = [...(dictionary as unknown as DictEntry[])].filter((e) => e[5]?.includes('c')).sort((a, b) => a[3] - b[3]);
for (const e of entries) if (e[3] < TOP && !SKIP.has(e[2])) add('word', e[0], e[1], e[3], e[2]);
let verbs = 0;
for (const e of entries) {
  if (e[3] >= FORMS_TOP) continue;
  const cls = classOf(e);
  if (cls === 'i-adjective') {
    const t = adjectiveForms(e[0]), r = adjectiveForms(e[1]);
    if (t && r) for (const f of ['nai', 'ta', 'nakatta'] as const) add('form', `${t[f]}です`, `${r[f]}です`, e[3], e[2]);
  } else if (cls) {
    const t = verbForms(e[0], cls), r = verbForms(e[1], cls);
    if (!t || !r) continue;
    add('word', e[0], e[1], e[3], e[2]);
    for (const f of verbs++ < 220 ? (['masu', 'masen', 'mashita', 'masendeshita', 'te'] as const) : (['masu'] as const)) add('form', t[f], r[f], e[3], e[2]);
  }
}
console.log(JSON.stringify(out));
