/**
 * Small per-person records that live in localStorage rather than in the person's database. One place for all of them,
 * so deleting a person really removes everything, and names carry the app's address like every other key (CLAUDE.md rule 9).
 */
const NAMES = ['grammar', 'examples-tried', 'backup-snooze', 'notebook-sort'] as const;
export type PersonRecord = (typeof NAMES)[number];

export const personKey = (name: PersonRecord, id: string) => `jb:${import.meta.env.BASE_URL}:${name}:${id}`;
/** Up to v0.26 the names had no address in them. */
const oldKey = (name: PersonRecord, id: string) => `jb:${name}:${id}`;

/** The saved text, or null. A record under its old name is moved to the new one the first time it is read. */
export function readPerson(name: PersonRecord, id: string): string | null {
  try {
    const now = localStorage.getItem(personKey(name, id));
    if (now !== null) return now;
    const old = localStorage.getItem(oldKey(name, id));
    if (old !== null) { localStorage.setItem(personKey(name, id), old); localStorage.removeItem(oldKey(name, id)); }
    return old;
  } catch { return null; }
}

export function writePerson(name: PersonRecord, id: string, value: string): void {
  try { localStorage.setItem(personKey(name, id), value); } catch { /* private mode: lasts for this visit only */ }
}

export function clearPerson(id: string): void {
  try { for (const n of NAMES) { localStorage.removeItem(personKey(n, id)); localStorage.removeItem(oldKey(n, id)); } } catch { /* nothing stored */ }
}
