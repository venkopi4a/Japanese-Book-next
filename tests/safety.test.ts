import { describe, expect, it } from 'vitest';
import { DAY, backupNudge } from '../src/domain/safety';

const NOW = new Date(2026, 10, 30, 10).getTime();
const base = { now: NOW, lastBackupAt: null as number | null, firstActivityAt: NOW - 5 * DAY, answers: 40, snoozedUntil: 0 };

describe('backup reminder', () => {
  it('never backed up: asks once there is something to lose and it is not the first day', () => {
    expect(backupNudge(base)).toBe('never');
    expect(backupNudge({ ...base, firstActivityAt: NOW - DAY })).toBeNull();
    expect(backupNudge({ ...base, answers: 3 })).toBeNull();
    expect(backupNudge({ ...base, firstActivityAt: null })).toBeNull();
  });
  it('after a backup: quiet for 14 days, then asks again', () => {
    expect(backupNudge({ ...base, lastBackupAt: NOW - 13 * DAY })).toBeNull();
    expect(backupNudge({ ...base, lastBackupAt: NOW - 14 * DAY })).toBe('stale');
  });
  it('"Later" snoozes it', () => {
    expect(backupNudge({ ...base, snoozedUntil: NOW + DAY })).toBeNull();
    expect(backupNudge({ ...base, snoozedUntil: NOW - 1 })).toBe('never');
  });
});
