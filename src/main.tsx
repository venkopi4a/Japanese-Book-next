import { render } from 'preact';
import { useCallback, useState } from 'preact/hooks';
import './styles.css';
import { App } from './App';
import { autoProfile, loadProfiles, rememberProfile, type Profile } from './app/profiles';
import { AppProvider } from './app/state';
import { unlockAudio } from './app/speech';
import { watchKeyboard } from './app/keyboard';
import { startUpdates } from './app/updates';
import { ProfilePicker } from './ui/ProfilePicker';

function Root() {
  const [profile, setProfile] = useState<Profile | null>(() => autoProfile(loadProfiles()));
  const pick = (p: Profile) => { rememberProfile(p.id); setProfile(p); };
  const switchProfile = useCallback(() => setProfile(null), []);
  if (!profile) return <ProfilePicker onPick={pick} />;
  return <AppProvider key={profile.id} profile={profile} onSwitch={switchProfile}><App /></AppProvider>;
}

render(<Root />, document.getElementById('app')!);

// iPhones only allow sound that starts from a tap: the first tap unlocks it for the rest of the visit
for (const ev of ['touchend', 'click'] as const) document.addEventListener(ev, unlockAudio, { capture: true, passive: true });

watchKeyboard();
startUpdates();
