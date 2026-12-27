import { useEffect, useState } from 'preact/hooks';
import { useApp } from '../app/state';
import { prepareBackup, saveBackup, type ReadyBackup } from '../app/backupNow';
import { getSnooze, isHomeScreen, setSnooze } from '../app/safety';
import { SNOOZE_DAYS, DAY, backupNudge, type NudgeKind } from '../domain/safety';

/** A calm reminder on Today when progress has never been saved to a file, or the last file is old. One tap saves it. */
export function BackupNudge() {
  const { repo, words, attempts, states, profile, settings, toast } = useApp();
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
  // the file is made as soon as the card shows, so the tap can open the share sheet straight away
  const [ready, setReady] = useState<ReadyBackup | null>(null);
  useEffect(() => {
    if (!kind) return;
    let live = true;
    setReady(null);
    prepareBackup(repo, profile, settings).then((b) => { if (live) setReady(b); }, () => { if (live) toast('Could not make the backup. Nothing was changed.'); });
    return () => { live = false; };
  }, [kind, repo, words, attempts, states, settings]);
  if (!kind) return null;
  const save = async () => {
    const done = ready && await saveBackup(repo, ready);
    if (done) { setKind(null); toast(done); }
  };
  const days = last ? Math.round((Date.now() - last) / DAY) : 0;
  return (
    <div class="card backup-nudge" role="note">
      <b>{kind === 'never' ? 'Save your progress to a file' : `Your last backup is ${days} days old`}</b>
      <p class="m" style="margin:4px 0 10px">Your words and answers live only on this phone. {isHomeScreen() ? 'A backup file is the only way to get them back if the app is deleted.' : 'If Safari clears its data, they are gone. Adding the app to your Home Screen helps, and a backup file makes it safe.'}</p>
      <div style="display:flex;gap:8px">
        <button class="btn primary" style="flex:1" name="backup-now" disabled={!ready} onClick={save}>{ready ? 'Back up now' : 'Preparing…'}</button>
        <button class="btn" name="backup-later" onClick={() => { setSnooze(profile.id, Date.now() + SNOOZE_DAYS * DAY); setKind(null); }}>Later</button>
      </div>
    </div>
  );
}
