"""Recordings for the fill-the-gap sentences (src/domain/sentences.ts) and the grammar examples (src/domain/grammar.ts): Open JTalk (Mei voice), a little slower than normal.
Run by Claude, never by the app:  /path/to/venv/bin/python scripts/make-sentence-audio.py
Adds one clip per sentence to public/audio and src/data/audio.json (key = audioKey(ja), see src/app/audioKey.ts),
and a line to scripts/audio-report.json. Whisper is not run on these (the sandbox has no model); readings are checked by
printing Open JTalk's own reading of every sentence and reading it (see docs/AUDIO.md)."""
import hashlib, json, os, re, subprocess, tempfile, unicodedata
import numpy as np, soundfile as sf, pyopenjtalk

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'public', 'audio')
MANIFEST = os.path.join(ROOT, 'src', 'data', 'audio.json')
REPORT = os.path.join(ROOT, 'scripts', 'audio-report.json')
SPEED = 0.85          # Open JTalk speaking speed (1.0 = normal)
LEAD, TAIL = 0.15, 0.25
# Open JTalk reads 日本 as ニッポン; the starter word is にほん
FIX = {'日本': 'にほん'}

def audio_key(text):
    t = unicodedata.normalize('NFKC', text)
    t = ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in t)   # katakana -> hiragana (same as wanakana toHiragana)
    return re.sub(r'[\s。、！？!?.,]+', '', t)

def clip(text):
    for a, b in FIX.items(): text = text.replace(a, b)
    x, sr = pyopenjtalk.tts(text, speed=SPEED)
    a = (x / 32768.0).astype(np.float32)
    idx = np.where(np.abs(a) > 0.02 * np.abs(a).max())[0]
    a = a[max(0, idx[0] - int(0.04 * sr)): idx[-1] + int(0.12 * sr)]
    a = a / max(1e-6, np.abs(a).max()) * 0.89
    return np.concatenate([np.zeros(int(LEAD * sr), np.float32), a, np.zeros(int(TAIL * sr), np.float32)]), sr

def encode(audio, sr, path):
    with tempfile.NamedTemporaryFile(suffix='.wav') as f:
        sf.write(f.name, audio, sr)
        subprocess.run(['ffmpeg', '-v', 'quiet', '-y', '-i', f.name, '-ac', '1', '-ar', '32000', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', path], check=True)

if __name__ == '__main__':
    sentences = []
    for f in ('sentences.ts', 'grammar.ts'):   # fill-the-gap sentences and the grammar lesson examples
        sentences += re.findall(r"ja: '([^']+)'", open(os.path.join(ROOT, 'src', 'domain', f), encoding='utf-8').read())
    manifest = json.load(open(MANIFEST, encoding='utf-8')); report = json.load(open(REPORT, encoding='utf-8'))
    for ja in sentences:
        key = audio_key(ja)
        name = hashlib.sha1(key.encode()).hexdigest()[:10] + '.m4a'
        if key in manifest and os.path.exists(os.path.join(OUT_DIR, manifest[key])): continue   # already recorded
        audio, sr = clip(ja)
        encode(audio, sr, os.path.join(OUT_DIR, name))
        manifest[key] = name
        report[key] = {'kind': 'sentence', 'reading': pyopenjtalk.g2p(ja, kana=True), 'voice': f'openjtalk mei (speed {SPEED})', 'seconds': round(len(audio) / sr, 2)}
        print(f'{len(audio)/sr:4.1f}s  {ja}')
    json.dump(dict(sorted(manifest.items())), open(MANIFEST, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    json.dump(report, open(REPORT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
