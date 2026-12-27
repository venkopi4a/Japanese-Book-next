import { useEffect, useState } from 'preact/hooks';
import type { KanjiTable } from '../domain/kanji';

/** The kanji table is a separate file (about 100 KB compressed), loaded the first time it is needed and then kept for offline use. */
let cached: Promise<KanjiTable> | null = null;
export const loadKanji = () => (cached ??= import('../data/kanji.json').then((m) => m.default as unknown as KanjiTable, (e) => { cached = null; throw e; }));

export function useKanjiTable(wanted: boolean): { table: KanjiTable | null; failed: boolean } {
  const [table, setTable] = useState<KanjiTable | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (wanted) loadKanji().then(setTable, () => setFailed(true)); }, [wanted]);
  return { table, failed };
}
