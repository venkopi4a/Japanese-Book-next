# Architecture

## Skills (tracked separately per word)
- recognition: see the Japanese, choose the meaning
- recall: see the meaning, choose the Japanese
- reading: see the kanji, give the kana reading (only for words containing kanji)
- listening: hear it, choose the meaning
- spelling: produce the correct Japanese spelling by typing (romaji is never accepted)

Recognition comes first. The other skills unlock when recognition reaches box 2 (right on two visits). Spelling and fill-the-gap unlock once recall was right, sound once listening was right, dictation once sound was right.

## Scheduling
Words (since v0.28): one schedule per word, `src/domain/wordSchedule.ts`. It is worked out from the saved answers each time the app loads, so it is stored nowhere, old backups work and two merged phones get one merged schedule.
Gaps are 1, 2, 4, 8, 16, 32 days. Right on a due day: one step up. Right on another day: no change. A miss: tomorrow, at half the step. Each due word gets one question (`nextSkill` in `session.ts`).
A skill still has a box (0 to 6: up one when right on a due day, back to 0 when missed). For words the box only decides which skills are open and which is weakest; its `dueAt` is ignored.
Kana keep the older rule: every kana skill has its own box and date, intervals 0, 1, 2, 4, 8, 16, 32 days.
Only first-try right answers count as "correct". Each plan item carries a plain-language reason.
Daily plan: every due word once, longest overdue first, in mixed rounds of 20; then new words up to the daily limit (default 10), the learner's own first.

## Attempts
Every answer is saved as an append-only attempt: word, skill, exercise, what was shown, expected and submitted answers,
correct, first try, box before, response time, mistake details (per character), device and app version.
Attempts are never edited or deleted. Statistics are computed from them.

## Local storage and accounts
One IndexedDB database per base path and per account (`jb:<base>:<user>`). The `outbox` store is a leftover from a sync that was dropped; it stays empty.
Signing out wipes that account's local data. Two accounts never share a local database.

## Added in v0.5
- Profiles: a "Who's studying?" picker. Each person has their own database (`jb:<base>:<profileId>`) and settings key. The first person gets the id `local`, so data from before profiles is kept. One person on a device opens straight in; two or more see the picker on start.
- Kana course (`src/domain/kanaCourse.ts`, `kanaPlan.ts`): hiragana then katakana, each 46 basic + 25 voiced + 33 combinations, taught in whole rows (default 15 kana a day). A lesson shows learn cards, then checks each kana by sight (pick the sound) and by sound (pick the kana); a miss gets one extra try at the end. No new rows while 5 or more kana are back at box 0.
- Vocabulary waits until all hiragana is at recognition box 1 or higher, unless the person ticks "I already read hiragana".
- Teach first: a new word is shown on a lesson card with reading, romaji, meaning and audio. `repo.introduce` starts it at box 0, due tomorrow. No attempt is written, because a lesson is not an answer.
- Questions draw wrong options from words already met when at least three exist. Kanji show their kana until the reading was right the last time it was asked; katakana shows romaji until katakana is learned.
- Voice picker: Japanese voices ranked Premium > Enhanced > default, with a remembered choice and a fallback when the voice disappears.
- Progress: level (everything learned), words (levels from `wordSummary`), kana bars, streak with best ever and a 4-week calendar, milestones. Lesson days count for the streak.

## Added in v0.6: bite-sized kana lessons
- A lesson is one row of the chart (at most 5 kana, 11 steps, about 2 minutes, with "step N of M" always shown): learn card then an immediate check for each kana, and a matching game at the end (the game is not recorded). A kana's listening skill starts in the next day's review, once its sight question has been answered.
- Learn cards are saved as they happen (`repo.introduce`). Leaving halfway keeps everything; the lesson continues at the next kana not yet answered and retries the ones missed before leaving.
- Kana only seen on a card are never reviews and never count as struggling. A wrong first answer right after a card is not a lapse.
- The Kana tab shows the course as a path (done with 1-3 blossoms of strength, current, locked), with the chart one tap away. Finished lessons can be practised; practice only moves the schedule for kana that are due.
- The daily goal is kanaLimit / 5 lessons. It is shown as blossoms and never locks the next lesson. Reviews run 10 at a time.

## v0.7: voice
The app's own recordings are played first (see `docs/AUDIO.md`). They were removed once and brought back after Venko's iPhone showed that iOS offers web apps only Kyoko and the robotic Eloquence voices, never Enhanced ones. For words without a recording the phone voice is used: the choice is saved by id and name and matched by name after a restart, Eloquence voices (Eddy, Flo, Grandma …) rank last so "Best available" is Kyoko, the voice list is polled for 10 seconds, voices seen once in a visit are remembered, and the first tap unlocks speech on iPhone.

## v0.10: backup
Settings > Backup writes one JSON file (`japanese-book-<name>-<date>.json`): words, skill states, attempts, sessions, kept photos (base64) and settings. It goes to the phone's share sheet (Save to Files, AirDrop, Mail), or downloads. Restore merges into the current person and never deletes: attempts, sessions and photos are added when their id is missing; a word or skill is replaced only by a more recent copy; built-in words are matched by library id (every device seeds its own copies with random ids) and their answers are attached to this device's copy. It is one transaction. Files from a newer app version, or damaged files, are refused before anything is written.
Accounts and sync (Stage 3) were considered and dropped on 2026-11-16: two people, one phone each, nothing to sync.

## v0.11: word lookup
Add > Look up a word searches `src/data/dictionary.json` (31,000 everyday words from JMdict, a 2021 snapshot via the `jamdict-data` PyPI package, ranked by the wordfreq list; regenerate with `scripts/make-dictionary.py`). It is a lazy-loaded chunk (about 1 MB compressed) and is precached for offline use. `src/domain/lookup.ts` builds an index of English glosses and scores matches: log of commonness, plus penalties for partial matches, later glosses and minor senses, suffixes/prefixes/counters, and non-verbs when the query starts with "to". The same letters are also tried as romaji: each entry's reading is turned into Hepburn romaji once (warmed up when the sheet opens, about 150 ms) and compared exactly, then with spelling variants folded (ou/oo/ō, shi/si, tsu/tu, fu/hu, ji/zi...), then as a prefix; a final は/へ also matches "wa"/"e". English matches win ties. JMdict's own priority marks choose the main written form (a rare alternative form can borrow a common word's rank: 机 'desk' also writes 案) and add common words the frequency list misses; words whose main sense is "usually written in kana" are shown in kana. A saved word gets the matched sense's short meaning, its kind from the part of speech, and source `user`.

## v0.29: lookup, fair questions, typing
- `src/domain/conjugate.ts` makes every form of a verb or い-adjective from its dictionary form and class. The class comes from the marks in `dictionary.json` (sixth field: g/i/s/k, plus c for JMdict's basic words). `lookup.ts` indexes all forms, so 食べました, "tabemasu" and "takakunai" find their word.
- `src/domain/everyday.ts`: about 90 hand-written first answers for everyday English words JMdict describes oddly (好き = "liked", 百 = "100"). Add one only when the ranking cannot find it.
- `src/domain/fair.ts`: which other words would also be right (never offered as wrong options), and the hint for a typed answer that is right but not the word asked. Such an answer is not recorded.
- `src/app/keyboard.ts` puts the visible height into CSS while the keyboard is open; `.kb` rules at the end of `styles.css` fit overlays and sheets into it. The answer field in `Session.tsx` must never be disabled or remounted between typed questions: that closes the iPhone keyboard.

## v0.30: forms, grammar reviews, voice pack, repeating mistakes, kanji
- **Forms** (`src/domain/formDrill.ts`): works out the word's class from the dictionary, `src/data/verb-classes.json` or the ending; when the class is not certain the word gets no forms question. Which form is asked rotates; polite forms first, then て.
- **Pattern skills** (`forms`, `kanji`): they test a rule, not the word. A miss on a due day brings the word back tomorrow but keeps its step, and they never count for colours or levels.
- **Grammar reviews** (`src/domain/grammarReview.ts`): a finished lesson comes back after 1, 2, 4 … days. Its saved score carries optional `step`, `due` and `last`; a score without them (old phones, old backups) starts its reviews the next day.
  Question kinds rotate: fill in, build, listen. At most 3 a day, placed after the 3rd, 9th and 15th word question.
- **Voice pack** (`src/app/voicePack.ts`, `public/voice`): the page works out which clips the notebook needs (`clipsFor`) and sends the list to the worker (`KEEP_VOICE`), which fetches the missing ones into its own cache (`<prefix>voice-<number>`). A file name is a hash of the sound's key, so no list of 6,400 names with their text is needed.
- **Examples**: `src/data/word-sentences.json` says which sentence of `tatoeba.json` was checked and recorded for a word. `fillExamples` puts it first; words saved earlier get it once, and only while their examples are still the ones the app gave them.
- **Mix-ups** (`src/domain/mixups.ts`): read from the stored wrong picks, nothing new is saved. **Look-alike kanji** (`src/domain/kanjiLook.ts`): `scripts/make-lookalikes.py` compares parts (KRADFILE) and drawn shapes; pairs that are two spellings of one word are left out.

## v0.31: how the app moves
- **Layers** (`src/ui/Layer.tsx`): `Page`, `Focus`, `Sheet`. Closing is just not rendering it any more: a copy of what was on the screen (`.ghost`, inert, no ids or names) slides away for 0.2 s while the app underneath already works. When one layer replaces another of its kind in the same moment, nothing slides.
  Dragging: `src/domain/drag.ts` decides (pure, tested). Pages have `touch-action: pan-y`, so sideways is ours and up/down stays with the list. A sheet is only pulled when its list is at the top. Fields, drawing areas and rows that scroll sideways keep their touches.
- **The + button** focuses a temporary field inside the tap (`wakeKeyboard`), because iPhones open the keyboard only during a tap; the real field takes over when the sheet is there. That sheet rises only a little (`soft`): an iPhone jumps when a field far off the screen gets the focus.
- **Kept state** (`src/app/kept.ts`): scroll, view and filters of each tab, in memory only, cleared when another person starts.
- **The sun** (`src/ui/Scene.tsx`): 0 to 1 from `planProgress`; every row of today's plan weighs the same, half done counts half. "Reviewed today" counts words that were due this morning (`wordsReviewedToday`), so extra practice does not move it. It moves after whatever covered Today has closed.
- **What a round did** (`src/domain/moves.ts`): the schedule before the round next to the schedule after it. Nothing new is stored.
- **Data format**: unchanged. One new small record per person, the order of the Notebook (`notebook-sort`, not in the backup).

## Planned for later stages
Interface and design system (Stage 2), Supabase accounts, Row Level Security and sync (Stage 3),
photo import through a secure server-side function (Stage 4), progress screens (Stage 5).

## Added in Stage 2A
- Beginner romaji mode (Settings, Reading practice): reading questions accept romaji, converted to kana and compared as kana.
  Spelling practice never accepts romaji. In romaji mode, kana-only words also get a reading skill.
- Extra practice by skill records every answer but does not move a word forward on the schedule unless it was due. A wrong answer still counts.
- A typed answer is only diagnosed character by character when it is a near miss, so wild guesses never feed the confusion statistics.
- The offline worker is `src/worker/offline.js`; `vite.config.ts` fills in the file list and publishes it as `sw.js`. Updates show a Reload prompt (`src/app/updates.ts`). See v0.27 below.

## v0.13: honest kana counts, nothing locked
- Kana levels are derived from answers (`kanaSummary` in `kanaPlan.ts`): learned = right at least once (a later miss does not undo it; before, one missed review dropped a kana back to "not learned" and re-locked vocabulary, so a finished hiragana course showed 98 of 104); mastered = last 3 first-try answers right on at least 2 days.
- The vocabulary lock and the "I already read hiragana" setting are gone: words and kana are always open.
- Today shows one plan checklist (kana lesson, word lesson, due reviews; kana first until hiragana is learned, urgent reviews first) and the shared Journey card (`src/ui/Stages.tsx`).

## v0.14: word lessons
- The Words tab (was Practice) has Lessons and Practise. Lessons: units by topic in a beginner order (Greetings, People … Grammar; new topics follow alphabetically), each split evenly into lessons of 3-5 words. A lesson is learn card → quick check per word, then a matching game; it is saved as it goes and resumes without repeating. Nothing is locked; the first unfinished lesson is suggested.
- Word levels use the kana rule (learned: right once; mastered: last 3 first-try answers right on 2+ days) for unit rings, lesson blossoms and counts.
- Today: the plan checklist (rows are `data-plan` kl / wl / kr / wr), the Journey card, this week and topics.
- Romaji follows pronunciation (particle は = wa, を = o). The starter word お名前は was misspelled おはまえは; fixed, and repaired on phones where it was never edited.

## v0.27: updates, recordings, small records
- **App cache**: one per version, all or nothing. The version is a hash of the *contents*. `index.html` is fetched past the browser's cache and refused unless it starts
  this version's script: GitHub Pages lets browsers keep a page for 10 minutes, so two releases close together used to store the old page next to the new scripts (blank app).
- **Recordings cache**: one for good (`<prefix>audio`), entries keyed by content hash, filled in the background after each start (`TOP_UP_AUDIO`), so an update downloads only new or changed recordings.
  Range requests get a real 206 piece, because iPhones ask for sound that way.
- **Small per-person records** (grammar scores, tried examples, backup snooze) go through `src/app/personStore.ts`: names carry the base path, old names are moved on first read, deleting a person clears them all.
  A new per-person localStorage record belongs in its `NAMES` list, and in the backup file if losing it would matter.
- **Backup file** gained the optional `examplesTried` list (format version still 1; older files restore as before). `src/app/backupNow.ts` prepares the file before the tap, because iPhones only open the share sheet straight from a tap.
- Leaving any session reloads the data (`close` in Session, WordSession, KanaSession), and the app reloads when it comes back to the screen on a new day.
