"""Single-kana recordings: Open JTalk (Mei voice), slowed down, with a lead-in so phones do not clip the start.
A lone syllable from Open JTalk is only 0.15-0.3 s long, which is too quick to hear; this makes it about 0.7 s.
Used by make-audio.py (kana items) and runnable alone: python scripts/kana_voice.py   (redoes every kana clip)."""
import json, os, subprocess, sys, tempfile, hashlib
import numpy as np, soundfile as sf, pyopenjtalk

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'public', 'audio')
REPORT = os.path.join(ROOT, 'scripts', 'audio-report.json')
SPEED = 0.55      # Open JTalk speaking speed (lower = slower, longer vowels)
TEMPO = 0.8       # extra pitch-preserving slow-down
LEAD, TAIL = 0.18, 0.25   # seconds of silence before and after

def kana_clip(reading):
    x, sr = pyopenjtalk.tts(reading, speed=SPEED)
    a = (x / 32768.0).astype(np.float32)
    idx = np.where(np.abs(a) > 0.02 * np.abs(a).max())[0]
    a = a[max(0, idx[0] - int(0.03 * sr)): idx[-1] + int(0.08 * sr)]
    with tempfile.NamedTemporaryFile(suffix='.wav') as f, tempfile.NamedTemporaryFile(suffix='.wav') as g:
        sf.write(f.name, a, sr)
        subprocess.run(['ffmpeg', '-v', 'quiet', '-y', '-i', f.name, '-af', f'atempo={TEMPO}', g.name], check=True)
        a, sr = sf.read(g.name, dtype='float32')
    a = a / max(1e-6, np.abs(a).max()) * 0.89          # peak at -1 dB: every kana equally loud
    return np.concatenate([np.zeros(int(LEAD * sr), np.float32), a, np.zeros(int(TAIL * sr), np.float32)]), sr

def encode(audio, sr, path):
    with tempfile.NamedTemporaryFile(suffix='.wav') as f:
        sf.write(f.name, audio, sr)
        subprocess.run(['ffmpeg', '-v', 'quiet', '-y', '-i', f.name, '-ac', '1', '-ar', '32000', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', path], check=True)

if __name__ == '__main__':
    report = json.load(open(REPORT))
    for key, v in report.items():
        if v['kind'] != 'kana': continue
        audio, sr = kana_clip(v['reading'])
        encode(audio, sr, os.path.join(OUT_DIR, hashlib.sha1(key.encode()).hexdigest()[:10] + '.m4a'))
        v['voice'] = 'openjtalk mei (slow, padded)'
        print(key, round(len(audio) / sr, 2))
    json.dump(report, open(REPORT, 'w'), ensure_ascii=False, indent=1)
