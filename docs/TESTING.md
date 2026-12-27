# What has been tested (version 0.4.0, warm redesign)

## Automated rules and data tests: 281 tests, all passing (`npm test`)
data 8, answer checking and romaji 21, scheduler and sessions 17, distractors and statistics 11, review rules 9,
photo import (database upgrade, duplicates, saving, drafts, recognition providers, cancellation) 12.

## Browser tests in real headless Chromium at iPhone size (390 by 844): `npm run e2e`
Four suites in `e2e/`, 92 checks, run by `e2e/run-all.mjs` after building the app:
- `e2e.mjs` (24): first run seeds 10 new words, no sideways scrolling on any tab, notebook grouped by topic, search (including romaji),
  word detail, adding a word by hand, a full practice session (new-word flashcards), attempts and skill states stored in IndexedDB,
  typed spelling that refuses romaji, a typed mistake explained, beginner romaji reading, service worker active, no console errors.
  (Its quick "offline" check uses the browser's offline switch, which does not cover service workers. The real offline proof is `offline.mjs`.)
- `e2e-photo.mjs` (56): the complete photo-import workflow including EXIF-rotated and small photos, review, corrections, duplicates, saving, drafts.
- `e2e-kana.mjs` (52): first launch and naming, the lesson path, a short lesson that is left halfway and continued where it stopped, the matching game, the end screen and Next lesson, (including the letter pad, "Skip for now" and renaming without the phone keyboard), the vocabulary gate, the kana chart, a full kana lesson (learn cards, sight and sound checks, one extra try for a miss), hiragana unlocking vocabulary, teach-first word lessons, reading help on answer options, the new Progress screen, the voice picker and its iPhone help, and two people with separate progress.
- `e2e-fail.mjs` (5): a failed recognition shows a clear error and saves nothing (uses a test-only build, `VITE_RECOGNISER=fail`).
- `offline.mjs` (7): update prompt after a new version is published, and a genuine offline start with the web server stopped.
Known gap: the earlier, wider browser checks for topic choosing and streak behaviour could not be recovered after a lost working copy;
the unit tests still cover the rules behind them. Re-adding browser checks for the topic picker is a good first job.

## NOT tested yet
- Real iPhone Safari and the installed Home Screen app (iOS 18.7.8): camera and photo picker, touch dragging of the crop frame,
  keyboard behaviour, safe areas, install.
- Animation in motion (falling petals, blossom pop) and spoken audio: screenshots cannot show them and headless Chromium has no Japanese voice.
- Real handwriting recognition: not connected. The placeholder returns fixed sample words.

## Writing help (v0.8.0)
- Unit tests (`tests/writing.test.ts`): stroke data exists for every course kana with one number per stroke, stroke counts of known kana (い 2, あ 3, し 1, が = か + 2, ぱ = は + 1), an origin for each of the 46 basic hiragana, romaji spelling.
- Browser suite `e2e/e2e-writing.mjs`: the lesson card draws あ in 3 numbered strokes and explains 安, Step and Play work, the kana sheet from the chart (い, ふ, が, a combination, katakana), romaji on all 104 Notebook rows and in the word sheet.
- Not tested: drawing with a finger (tracing practice does not exist yet), and how the animation looks in motion on a real iPhone.
- Tracing (`tests/trace.test.ts`, `tests/traceAll.test.ts`): the stroke judge accepts a shaky offset copy of every stroke of every course kana, refuses backwards or far-off strokes and shortcuts. Browser suite: real mouse drags along the strokes of あ (refused from the wrong place, backwards, as a straight shortcut; accepted with a wobble; well done; from memory; nothing written to the history).
- Not tested: tracing with a real finger on a real iPhone (touch-action, palm, scroll conflicts).

## Backup and restore (v0.10.0)
- Unit tests (`tests/backup.test.ts`): a full round trip onto a brand new phone (its own freshly seeded built-in words are matched by library id, so there are no duplicates and progress attaches to them; a deleted built-in word stays deleted; photos survive byte for byte); restoring twice changes nothing and never overwrites newer local work or touches existing attempts; two phones merge; wrong, newer, incomplete and damaged files are refused with a plain message and nothing is written.
- Browser suite `e2e/e2e-backup.mjs`: make a backup in Settings (the file name and counts are shown), delete the person's data, add them again, restore (everything is back, 104 words, no duplicates), restore again (nothing changes), a wrong file is refused.
- Not tested: the iPhone share sheet (Save to Files, AirDrop), reading a file from the Files app, and a backup with many large photos on a real phone. Without a share sheet the app downloads the file instead.

## Word lookup (v0.11.0)
- Unit tests (`tests/lookup.test.ts`): on the real dictionary, 38 everyday English words each find the right Japanese word in the top 3 (cat 猫, dog 犬, station 駅, to drink 飲む, thank you ありがとう...), the clearest eight are first; "to eat" prefers verbs; meanings are short with notes removed; nested notes and diacritics are normalised; empty, one-letter and nonsense queries are safe; Japanese queries work; lookups take well under 200 ms.
- Browser suite `e2e/e2e-lookup.mjs`: Add > Look up a word, type cat, 猫 first with reading and romaji, add it (saved with reading, meaning, kind), add a verb in the same visit, a word already in the notebook shows "In notebook" and cannot be added twice, no-match message, the by-hand fallback opens, and the dictionary works with the network off.
- Not tested: typing with the iPhone keyboard, and whether the right word is first for every English word. The ranking is a heuristic (word frequency plus how well the English matches); the person always sees several choices.
- Romaji (v0.12.0): 30 romaji spellings each find the right word in the top 3 (neko, tsukue/tukue, gakkou/gakkō, ookii/ōkii, konnichiwa/konnichiha...); the exact spelling is first for clear words; a partial word (nek) finds 猫; English still wins for cat, dog, water; spelling variants fold together; the browser suite adds a word from romaji (tsukue -> 机) and checks "In notebook" for a built-in one.

## Updates, reviews, small records (v0.27.0)
- Unit tests: `tests/worker.test.ts` runs the real offline worker against stand-ins (old page refused, missing file cancels, other apps' caches untouched, only changed recordings downloaded, Range pieces);
  `tests/person-store.test.ts` (old names moved, deleting a person clears everything); `tests/backup.test.ts` (the tried list travels; older files still restore).
- Browser suites: `offline.mjs` publishes three releases in a row with GitHub Pages' cache rule, a half-published one, then stops the server. `e2e-review.mjs`: leaving a review early, the play button, two examples survive an edit, one-tap backup, a deleted person. New suites use the helpers in `e2e/lib.mjs`.
- `npm run e2e` runs up to 3 suites side by side (`E2E_JOBS=1` for one by one) and also runs on every pull request.
- Checked once by hand: upgrading from the real v0.26 build, and a phone already stuck on the blank screen (it repairs itself after closing and opening the app).
- Not tested: whether iPhones really refused the recordings before; the share sheet from the one-tap backup.

## One schedule per word, own words first (v0.28.0)
- Unit (`tests/scheduler-session.test.ts`): gaps after right answers, misses, extra practice, late answers, several answers on one day, a clock change, answers in any order; which skill is asked next; rounds; own words first (`tests/word-path.test.ts`).
- Browser: `e2e-review.mjs` seeds 30 words with four skills each and gets 30 questions, leaves early, plays a full round of 20, continues with the last 7 and checks no word was asked twice. `e2e-lookup.mjs`: own words lead on Today, the path and the topic chips; "Learn these now" opens a lesson with exactly the added words.
- `e2e/run-all.mjs` unpacks the test browser once before the suites start. Without that, suites running side by side on a fresh machine broke each other's copy (`spawn ETXTBSY`, the red check on PR #30).

## Lookup, fair questions, typing (v0.29.0)
- Unit: `tests/lookup-everyday.test.ts` (395 everyday words in `tests/fixtures/everyday-words.json`: the right word is first for at least 97 in 100 and always in the first three; polite, past, て and "not" forms lead to the word;
  the hand-written answers agree with the dictionary), `tests/conjugate.test.ts` (every verb in the dictionary can be changed), `tests/fair.test.ts` (words with the same meaning or sound are never wrong options; typing one gets a hint;
  fill-the-gap options are the same kind of word), `tests/typing.test.ts`.
- Browser: `e2e-typing.mjs` with a simulated keyboard that covers everything below 460 px: question, field, Check and Next stay above it, the field keeps the focus from one question to the next, no field has text under 16 px (iPhones zoom in on those).
- `E2E_DARK=1 node e2e/e2e-typing.mjs` runs a suite in dark mode (suites that use `e2e/lib.mjs`).
- Not tested: a real iPhone keyboard.

## Forms, sentences, voice pack, repeating mistakes, kanji (v0.30.0)
- Unit: `tests/form-drill.test.ts`, `tests/grammar-review.test.ts`, `tests/voice-pack.test.ts` (list and files agree, names match the Python script, 橋 and 箸 have their own clips, what the learner wrote is never touched), `tests/mixups.test.ts`.
- Browser: `e2e-forms.mjs`, `e2e-sentences.mjs`, `e2e-mixups.mjs`, `e2e-voice.mjs` (only the notebook's clips are downloaded, never twice, and they play with the server stopped).
- Simulated 120 days with the finished code (5 new words a day, 90% right): 24 reviews due on day 30, 44 on day 120, 528 of 600 words typed right. Same size as v0.28 (24, 48, 531).
- Every recording was transcribed by Whisper; nobody has listened to all of them.
- Not tested: a real iPhone, and whether the new questions feel like too much.

## How the app moves (v0.31.0)
- Unit: `tests/design.test.ts` (dragging, the sun, what a round did, kana rows, brush, writing from memory, one set of timings and nothing that loops).
- Browser: `e2e-design.mjs` with a simulated finger: tabs keep their place, swipe back (short drag, long drag, flick, scrolling), pull a sheet down, + opens into typing, flower on right and split card on wrong, round end, sun, strip, folded lessons, writing from memory, reduced motion. All other suites follow the new tabs.
- Not tested: a real iPhone. A simulated finger cannot show whether a swipe fights with iOS's own gestures or whether the animations are smooth there.

### The 3-minute check on a real iPhone (from the Home Screen icon)
1. Tap +. The keyboard opens by itself. Type `tabemasu`: 食べる comes first and its Add button is not hidden by the keyboard.
2. Same screen, A list: type three words, tap Look them up, tap one of the menus on the right. The page must not zoom in.
3. Pull that sheet down by its handle: it closes, and the page behind does not scroll along.
4. Notebook > any word, then swipe right from the left half of the screen: back to the same place in the list.
5. Practise > Spelling. Answer two in a row: the keyboard stays open in between, and Check and Next stay above it.
6. Get one wrong on purpose: the right answer and Next are both visible.
7. Learn > Kana > See the chart > あ, and a word of your own: do they sound natural, not robotic?
