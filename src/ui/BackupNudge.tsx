import { useEffect, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { getSnooze, isHomeScreen, setSnooze } from '../app/safety';
import { SNOOZE_DAYS, DAY, backupNudge, type NudgeKind } from '../domain/safety';

/** A calm reminder on Today when progress has never been saved to a file, or the last file is old. */
export function BackupNudge({ onSettings }: { onSettings: () => void }) {
  const { repo, attempts, states, profile } = useApp();
  const [kind, setKind] = useState<NudgeKind | null>(null);
  const [last, setLast] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void repo.lastBackupAt().then((lastBackupAt) => {
      if (!live) return;
      setLast(lastBackupAt);
      const first = Math.min(...attempts.map((a) => a.ts), ...states.map((s) => s.introducedAt).filter((t) => t > 0));
      setKind(backupNudge({ now: Date.now(), lastBackupAt, firstActivityAt: Number.isFinite(first) ? first : null, answers: attempts.length, snoozedUntil: getSnooze(profile.id) }));
    });
    return () => { live = false; };
  }, [repo, attempts.length, profile.id]);
  if (!kind) return null;
  const days = last ? Math.round((Date.now() - last) / DAY) : 0;
  return (
    <div class="card backup-nudge" role="note">
      <b>{kind === 'never' ? 'Save your progress to a file' : `Your last backup is ${days} days old`}</b>
      <p class="m" style="margin:4px 0 10px">Your words and answers live only on this phone. {isHomeScreen() ? 'A backup file is the only way to get them back if the app is deleted.' : 'If Safari clears its data, they are gone. Adding the app to your Home Screen helps, and a backup file makes it safe.'}</p>
      <div style="display:flex;gap:8px">
        <button class="btn primary" style="flex:1" name="backup-now" onClick={onSettings}>Back up now</button>
        <button class="btn" name="backup-later" onClick={() => { setSnooze(profile.id, Date.now() + SNOOZE_DAYS * DAY); setKind(null); }}>Later</button>
      </div>
    </div>
  );
}
