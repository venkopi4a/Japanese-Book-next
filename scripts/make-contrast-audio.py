"""Recordings for the long-or-short ear drill (src/domain/contrasts.ts): Open JTalk Mei, speed 0.65, both words of a pair in the same voice.
Run by Claude:  /path/to/venv/bin/python scripts/make-contrast-audio.py
Prints each pair's lengths: the long side must be clearly longer than the short side (the script stops if it is not)."""
import hashlib, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib.util
spec = importlib.util.spec_from_file_location('sent', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make-sentence-audio.py'))
sent = importlib.util.module_from_spec(spec); spec.loader.exec_module(sent)
sent.SPEED = 0.65
import pyopenjtalk

if __name__ == '__main__':
    src = open(os.path.join(sent.ROOT, 'src', 'domain', 'contrasts.ts'), encoding='utf-8').read()
    pairs = re.findall(r"short: \{ text: '([^']+)'.*?long: \{ text: '([^']+)'", src)
    manifest = json.load(open(sent.MANIFEST, encoding='utf-8')); report = json.load(open(sent.REPORT, encoding='utf-8'))
    for s, l in pairs:
        secs = {}
        for text in (s, l):
            key = sent.audio_key(text)
            assert key not in manifest or report.get(key, {}).get('kind') == 'contrast', f'{text} already has another recording; its voice would differ from its partner'
            name = hashlib.sha1(key.encode()).hexdigest()[:10] + '.m4a'
            audio, sr = sent.clip(text)
            sent.encode(audio, sr, os.path.join(sent.OUT_DIR, name))
            manifest[key] = name; secs[text] = len(audio) / sr
            report[key] = {'kind': 'contrast', 'reading': pyopenjtalk.g2p(text, kana=True), 'voice': 'openjtalk mei (speed 0.65)', 'seconds': round(secs[text], 2)}
        print(f'{s} {secs[s]:.2f}s   {l} {secs[l]:.2f}s   diff {secs[l]-secs[s]:+.2f}')
        assert secs[l] - secs[s] > 0.08, 'the long word is not clearly longer'
    json.dump(dict(sorted(manifest.items())), open(sent.MANIFEST, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    json.dump(report, open(sent.REPORT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
