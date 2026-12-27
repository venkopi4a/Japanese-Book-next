# The app's own voice

iPhones decide which voices a web app may use, and many iOS versions only share the basic, robotic ones.
So the app carries its own recordings: every kana sound, every kana example word and every starter word.
They live in `public/audio/*.m4a` (AAC, mono, about 1.5 MB in total), are listed in `src/data/audio.json`
(key: the spoken text in hiragana, see `src/app/audioKey.ts`) and are precached by the offline worker.

`speak()` (`src/app/speech.ts`) plays the recording when there is one and otherwise uses the phone's voice
(the voice picker in Settings). Settings → Voice: "Natural voice" (default) or "Phone voice".
iPhones only allow sound that starts from a tap, so the first tap anywhere unlocks one shared audio player.

## Two sets
- **On every phone** (`public/audio`, `src/data/audio.json`): kana, kana example words, starter words, the ear drill and every built-in sentence. Precached.
- **The voice pack** (`public/voice`, `src/data/voice.json`, since v0.30): about 3,000 common words, 1,200 of their everyday forms and one or two checked sentences for most of them, 52 MB (a notebook of 250 words needs about 2 MB). Never precached: the page asks the
  offline worker for the clips of the words in the notebook only (a few per word), and those stay on the phone. A clip's file name is a hash of its key (`clipName` = `name_of` in the script), so the app needs only the list of names.
  A word whose melody differs from another word with the same reading (橋, 箸) has its own clip under `written|reading`; `speakWord` asks for that one first.

## Voices
- Voice pack and all built-in sentences: **Lux** by Lami (CC BY 4.0, credited in Settings), a Style-Bert-VITS2 JP-Extra model. It takes its readings and pitch accent from Open JTalk, so nothing is misread that Open JTalk reads right.
  Words whose reading Open JTalk does not confirm are left out, and a sentence is only used when two independent readers (Open JTalk and UniDic) agree on every reading.
- Words: **Kokoro-82M** Japanese voices (Apache-2.0), run with kokoro-onnx and misaki[ja].
- Single kana: **Open JTalk** with the **Mei** voice (`mei_normal.htsvoice`, © Nagoya Institute of Technology, CC BY 3.0).
  Neural voices add stray sounds to a lone syllable (tested: あ came out as "wa", か as "ga", し as "ushi"),
  so single kana use Open JTalk, which always says the exact sound.
  A lone Open JTalk syllable is only 0.15-0.3 s long, too fast to hear (and phones clip the first milliseconds), so `scripts/kana_voice.py` renders it slower
  (speed 0.55, then tempo 0.8), peak-normalises it, and adds 0.18 s of silence before and 0.25 s after: about 0.9 s per kana. `python scripts/kana_voice.py` redoes every kana clip.
  In the app, tapping a basic hiragana plays the kana and then its example word (`speakKana`).

- Fill-the-gap sentences, until v0.29 (54): **Open JTalk** Mei too (kept only where the Lux take failed the listening check), speed 0.85, `scripts/make-sentence-audio.py` (key = the sentence without punctuation, so `speak(sentence)` finds it).
  Kokoro was not available when these were made, so they sound like the kana voice, not like the word voice.
  Not Whisper-checked (no model in the sandbox): the reading Open JTalk uses for every sentence was printed and read by hand (only 日本 needed a fix: にほん, not ニッポン).
  Sentences a learner writes themselves have no recording and use the phone voice.

- Long-or-short ear drill (9 pairs, 18 words, `src/domain/contrasts.ts`): **Open JTalk** Mei, speed 0.65, `scripts/make-contrast-audio.py`. Both sides of a pair use the same voice and none is a starter word (those are Kokoro), so the voice never gives the answer away.
  The script stops if the long word is not at least 0.08 s longer than the short one (measured 0.09-0.16 s). The difference is real but modest; it is a drill for training the ear, not a perfect recording of a native speaker.

- Grammar examples (27 sentences, `src/domain/grammar.ts`): same voice and script as the fill-the-gap sentences (`make-sentence-audio.py` reads both files and skips clips that already exist).

## Checked by a listener
Every word take is transcribed by Whisper (faster-whisper, medium) and must be heard as exactly that word;
otherwise it is redone with another Kokoro voice, or from the kanji spelling. The result of every clip is in
`scripts/audio-report.json` (`whisper_heard`). Single kana are calibrated, not judged: Whisper is unreliable on one
syllable even for a perfect clip.

The voice pack: `make-voice.py check` listens to every clip (Whisper small, then medium when in doubt) and `fix` records again what was not heard right, up to three times.
Lux slurs the first sound of some words, the same way every time (へた as "peta", 円 as "den", 薬 as "susuri"); a pause in front does not help. So "almost right" is not good enough:
a word or a form is used only when it is heard exactly, otherwise Kokoro says it (`spare`), and if that is not heard exactly either, it is left out and the phone voice is used.
A sentence may be written down differently (1時半 for 一時半), but has to begin right. The judge was tested on 24 known-good recordings: it hears 22 of them right, so a few good clips are thrown away too.
About 20 everyday words get a clip of their own because they would borrow the melody of a sound-alike (`EXTRA`: 紙 from 神, 箸 from 橋).
Result of the v0.30 pack: 6,908 clips recorded, 6,540 used (3,021 words, 1,233 forms, 2,172 sentences and 114 of the app's own sentences). 201 of the 280 unclear ones that Kokoro tried are Kokoro's; about 180 more were not tried again and are left out, together with 113 sentences that begin wrong. Nobody has listened to them yet: when Venko says a word sounds wrong, redo it or take it out.

## Making the voice pack (Claude, not Venko)
1. `npx rolldown scripts/voice-list.ts --file /tmp/voice-list.mjs --platform node && node /tmp/voice-list.mjs > items.json`
2. Python 3.12 with style-bert-vits2, pyopenjtalk, fugashi + unidic-lite, faster-whisper; the Lux model and the BERT model it needs from Hugging Face.
3. `make-voice.py pick`, `say`, `check`, `fix`, `extra`, `spare`, `pack` (see the head of the script; look at the first results of a step before leaving it alone). Recording takes about 75 minutes on 4 cores; every step can be stopped and continued.
4. When clips that phones already have were recorded again, raise the pack's number (`pack <work> 2`), otherwise phones keep the old take.

## Adding recordings to the first set (Claude, not Venko)
1. `npx rolldown scripts/audio-list.ts --format esm --platform node --file /tmp/audio-list.mjs && node /tmp/audio-list.mjs > items.json`
2. Python 3.12 venv: `pip install kokoro-onnx "misaki[ja]" unidic-lite soundfile faster-whisper pykakasi`
3. Kokoro files from Hugging Face `onnx-community/Kokoro-82M-v1.0-ONNX` (`onnx/model.onnx` and `voices/jf_*.bin`, packed into `voices.npz`).
4. `python scripts/make-audio.py items.json <kokoro dir>`: only missing clips are made; `--only key1,key2` redoes some.
New starter words need step 4; words outside both sets simply use the phone voice; `tests/audio.test.ts` fails if a built-in word has no recording.
