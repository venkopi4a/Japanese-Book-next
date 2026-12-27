# Roadmap: the 15 improvements Venko picked (2026-12-27)

From the full review of v0.26.0 (tests, real-browser probes, a simulated 120 days of use). Venko picked **all 15**.
Everything is free: no server, no paid service. Milestones 1-3 were one pull request each. On 2026-12-27 Venko asked to skip milestone 4 and to build 5-8 one after the other in a single pull request (v0.30.0). The same day he picked all twelve ideas of a design review; they went into the same pull request as v0.31.0.

| Milestone | Version | Items | State |
|---|---|---|---|
| 1 Stop the damage | 0.27 | 3, 4, 13 | done |
| 2 A schedule you can keep up with | 0.28 | 1, 2 | done |
| 3 Fair and fast input | 0.29 | 5, 8, 12 | done |
| 4 Clean example sentences | - | 6 | skipped by Venko ("not very important right now") |
| 5 Verb and adjective forms | 0.30 | 7 | done |
| 6 Sentence listening, grammar on a schedule | 0.30 | 9, 10 | done |
| 7 Natural voice for own words | 0.30 | 11 | done |
| 8 Repeating mistakes, kanji practice | 0.30 | 14, 15 | done |
| Design: how the app looks, moves and is found | 0.31 | the 12 ideas of the design review | done |

## The items, with the evidence
1. **One review schedule per word instead of eight.** *Done in 0.28* (final rule on the real code: 24 due on day 30, 48 on day 120, 531 of 600 words typed right; 66 due and 534 typed at 80% right). Eight skills, each with its own boxes, cost about 34 questions per word. Simulated at 5 new words a day and
   90% right: 303 reviews due on day 30, 1,390 on day 120, and only 147 of 600 words ever typed right (hard skills starve). One schedule per word, asking its weakest
   unlocked skill: 26 due on day 30, 53 on day 120 (~10 min), 387 words typed right; still better at 80% right (450). Also: shuffle, chunks of 20, honest due count
   (Today showed "100 due, 116 overdue"), stop writing the outbox nothing reads. Venko approved changing hard rule 4 for this.
2. **Own words first.** *Done in 0.28.* "My words" ranks after all 17 starter units (`wordPath.ts`): the first own word was taught on day 29. Add "Learn these now" after adding, and a "My words" filter in Practise.
3. **Updates and recordings.** *Done in 0.27.* Two releases within GitHub Pages' 10-minute cache left a blank app; recordings answered iPhone Range requests with the whole file.
4. **Closing a review early** asked the same words again the same evening and moved them up twice. *Done in 0.27.*
5. **Lookup that understands ます forms.** *Done in 0.29* (395 everyday English words: right word first 73% → 97%, always in the first three; 98% of common verbs found from their polite form). tabemasu, ikimasu, 食べます find nothing; apple → アップル before りんご; "to speak" → 話せる before 話す; "to like" has no 好き.
   JMdict does tell godan from ichidan (1,952 verbs: 1,256 godan, 628 ichidan, 44 する, 1 くる, 23 unclear); `scripts/make-dictionary.py` flattens it to "verb".
6. **Wrong and adult example sentences.** *Skipped by Venko.* New words get a checked, recorded sentence first since 0.30 (item 11), so this is now about words without one and about sentences saved earlier. Kana-only words match inside other words: 239 of 1,031 checked were wrong (すし → 殺すしかない). The pack has sexual and violent sentences.
   Only replace saved examples that match the pack exactly, never the learner's own.
7. **Verb and adjective forms drill** *Done in 0.30.* For own words (needs 5): polite forms first, then て. Skip unclear verbs. Ready to use: `src/domain/conjugate.ts` (all forms, tested) and
   `classOf` in `lookup.ts` (the class, from the dictionary's marks; words saved earlier can be looked up by text and reading, so nothing new has to be stored).
8. **Fair questions.** *Done in 0.29.* 家 and うち both mean "house, home" but one is marked wrong (88 identical pairs in 1,500 common words); `slotOf` treats all own words as nouns, so fill-the-gap gives itself away.
9. **Sentence listening** *Done in 0.30.* With the ~100 sentence recordings already in the app: hear it, choose the meaning or build it.
10. **Grammar on a schedule** *Done in 0.30* (at most 3 a day): 2-3 grammar questions mixed into daily reviews (one optional date per score; old backups keep working).
11. **Natural voice for own words** *Done in 0.30*: only 74 of the 1,200 most common words have a recording. Pre-record ~3,000 words (~12 MB) and one checked sentence each (~20 MB), downloaded on demand, not precached.
12. **Typing on the iPhone.** *Done in 0.29* (the phone checklist is in `docs/TESTING.md`; still to be confirmed on a real iPhone). The answer box is disabled after each answer, so the keyboard closes; the list-add menu's 14px text makes iOS zoom. Give Venko a 2-minute phone checklist.
13. **Small data losses.** *Done in 0.27.* Second example lost on edit; a deleted person's scores stayed; the "example already tried" list was not in the backup; "Back up now" only opened Settings.
14. **Mistakes that keep repeating** *Done in 0.30*: use the stored wrong picks to find mixed-up word pairs, drill them side by side; stubborn words go back to the lesson card.
15. **Kanji practice** *Done in 0.30.* From words already known ("which of your words uses 食?"). Adds load, so only after 1.

## Small fixes to take along
Done in 0.29: all but the last line.
- Starter words: 私も is "me too", not "I am"; カナダ人 is "Canadian"; きれい is "pretty, clean"; は needs a better gloss than "this (topic particle)".
- `sentences.ts`: ベトナム人の友達です, イギリス人の友達です, 明るい友達です are translated as a different sentence.
- Kana pictures with the wrong vowel sound: さ sail, わ whale, ナ nail, ル run, ウ owl.
- Add menu: "Look up a word" belongs first; photo import still returns sample words.
- Three copies of the session logic (Session, WordSession, KanaSession).
