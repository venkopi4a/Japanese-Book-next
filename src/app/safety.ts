/** Ask the browser to keep this site's data (Safari and Chrome may otherwise clear it when the phone is short on space). */
export async function requestPersistence(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch { return null; }
}

export async function isPersisted(): Promise<boolean | null> {
  try { return navigator.storage?.persisted ? await navigator.storage.persisted() : null; } catch { return null; }
}

/** True when the app was opened from the Home Screen icon, not from a Safari tab. */
export function isHomeScreen(): boolean {
  try { return window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true; } catch { return false; }
}

const snoozeKey = (profileId: string) => `jb:backup-snooze:${profileId}`;
export const getSnooze = (profileId: string): number => { try { return Number(localStorage.getItem(snoozeKey(profileId))) || 0; } catch { return 0; } };
export const setSnooze = (profileId: string, until: number) => { try { localStorage.setItem(snoozeKey(profileId), String(until)); } catch { /* private mode */ } };
