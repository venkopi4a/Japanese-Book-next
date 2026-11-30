/** Best score (0-3) per grammar lesson, kept on this device for each person. Light by design: it is not part of the backup file. */
const key = (profileId: string) => `jb:grammar:${profileId}`;
export function loadGrammar(profileId: string): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(key(profileId)) ?? '{}') as Record<string, number>; } catch { return {}; }
}
export function saveGrammar(profileId: string, id: string, score: number): Record<string, number> {
  const all = loadGrammar(profileId);
  all[id] = Math.max(all[id] ?? 0, score);
  try { localStorage.setItem(key(profileId), JSON.stringify(all)); } catch { /* private mode */ }
  return all;
}
