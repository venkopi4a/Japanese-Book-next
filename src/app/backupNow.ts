import { buildBackup, saveBackupFile, type BackupFile, type BackupSummary } from '../data/backup';
import type { Repo } from '../data/repo';
import { loadTried, mergeTried } from './examples';
import { loadGrammar, mergeGrammar } from './grammarProgress';
import type { Settings } from './settings';

export interface ReadyBackup { text: string; name: string; summary: BackupSummary }

/**
 * Everything one person has, as a file ready to save. It is made before the tap that saves it: iPhones only open the
 * share sheet straight from a tap, not after a wait.
 */
export const prepareBackup = (repo: Repo, profile: { id: string; name: string }, settings: Settings): Promise<ReadyBackup> =>
  buildBackup(repo, profile, { ...settings }, Date.now(), { ...loadGrammar(profile.id) }, [...loadTried(profile.id)]);

/** Hands the file over and remembers when. Returns the message to show, or null when the person cancelled. */
export async function saveBackup(repo: Repo, b: ReadyBackup): Promise<string | null> {
  const how = await saveBackupFile(b.text, b.name);
  if (how === 'cancelled') return null;
  await repo.markBackedUp();
  return `Backup ${how === 'shared' ? 'saved' : 'downloaded'}. Keep the file somewhere safe (iCloud Drive, email).`;
}

/** The parts of a backup that do not live in the person's database. */
export function restoreSmallRecords(profileId: string, file: BackupFile): void {
  mergeGrammar(profileId, file.grammar);
  mergeTried(profileId, file.examplesTried);
}
