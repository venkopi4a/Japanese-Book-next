/** When to remind someone to save a backup file. Pure, so it can be tested. */
export const DAY = 86_400_000;
export const STALE_DAYS = 14;
export const SNOOZE_DAYS = 3;
/** Fewer answers than this and there is little to lose. */
export const WORTH_SAVING = 10;

export type NudgeKind = 'never' | 'stale';

export function backupNudge(o: { now: number; lastBackupAt: number | null; firstActivityAt: number | null; answers: number; snoozedUntil: number }): NudgeKind | null {
  if (o.answers < WORTH_SAVING || o.firstActivityAt === null) return null;
  if (o.now < o.snoozedUntil) return null;
  if (o.lastBackupAt === null) return o.now - o.firstActivityAt >= 2 * DAY ? 'never' : null;
  return o.now - o.lastBackupAt >= STALE_DAYS * DAY ? 'stale' : null;
}
