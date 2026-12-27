// Reviews and small safety nets: leaving a review halfway, editing a word with two examples, one-tap backup, deleting a person.
import { BASE, SITE, click, db, launch, ok, phone, report, serve, shot, sleep, step, text } from './lib.mjs';
const srv = serve(4186, { root: SITE }); const b = await launch(); const page = await phone(b);
const open = async () => { await page.goto('http://localhost:4186' + BASE, { waitUntil: 'networkidle0' }); await page.waitForSelector('.tabbar'); await sleep(400); };
const plan = () => page.evaluate(() => document.querySelector('[data-plan=wr]')?.textContent ?? '');
const dueNow = async () => Number(/(\d+) due/.exec(await plan())?.[1] ?? 0);
await open();

/** Starts over with these words taught 3 days ago: states per word, and right answers so many days ago. */
const seed = (count, boxes, daysAgo, kanaOnly = false) => db(page, async ({ all, put, clear }, { count, boxes, daysAgo, kanaOnly }) => {
  const day = 86400000, now = Date.now(), words = (await all('words')).filter((w) => !kanaOnly || /^[ぁ-ん]+$/.test(w.text)).slice(0, count);
  await clear('skillStates'); await clear('attempts');
  await put('skillStates', words.flatMap((w) => Object.entries(boxes).map(([skill, box]) => ({ wordId: w.id, skill, box, dueAt: now - day, correct: box, lapses: 0, introducedAt: now - 3 * day, lastAt: now - day, lastCorrect: true }))));
  await put('attempts', words.flatMap((w) => daysAgo.map((d) => ({ id: `seed-${w.id}-${d}`, wordId: w.id, sessionId: 's', ts: now - d * day, exercise: 'meaning-mc', skill: 'recognition', shown: w.text, expected: w.meaning, submitted: w.meaning, correct: true, firstTry: true, boxBefore: 0, responseMs: 900, mistakes: [], options: null, appVersion: 't', deviceId: 'd' }))));
}, { count, boxes, daysAgo, kanaOnly });
const startReview = async () => { await page.evaluate(() => document.querySelector('[data-plan=wr]').click()); await sleep(500); };
const leave = async () => { await page.evaluate(() => document.querySelector('button[aria-label="End session"]').click()); await sleep(600); };
const answers = async () => (await db(page, ({ all }) => all('attempts'))).filter((a) => !a.id.startsWith('seed-'));
const answerRight = async () => {
  const n0 = (await answers()).length;
  await page.waitForSelector('.opt:not([disabled])');
  // the right answer: the option that is the meaning of the word on screen
  await page.evaluate(async () => {
    const d = await new Promise((res) => { const r = indexedDB.open('jb:/Japanese-Book-next/:local'); r.onsuccess = () => res(r.result); });
    const words = await new Promise((res) => { const q = d.transaction('words').objectStore('words').getAll(); q.onsuccess = () => res(q.result); }); d.close();
    const card = document.querySelector('.qcard').innerText;
    const opts = [...document.querySelectorAll('.opt')];
    const w = words.filter((w) => card.includes(w.text)).sort((a, b) => b.text.length - a.text.length)[0];
    (opts.find((o) => o.textContent.trim() === w?.meaning) ?? opts[0]).click();
  });
  await sleep(200);
  const wrong = await page.evaluate(() => !!document.querySelector('.opt.bad'));
  if (wrong) { await sleep(200); await click(page, 'Continue'); await sleep(200); } else await sleep(900);
  return (await answers()).length === n0 + 1;
};

await step('one question per word, in rounds, and leaving early', async () => {
  // 30 words, each with four skills that were all due under the old rule
  await seed(30, { recognition: 1, recall: 1, listening: 1, reading: 1 }, [3]); await open();
  const before = await dueNow();
  ok('30 due words are 30 questions, not 120', before === 30, await plan());
  ok('Today says how many at a time and how long', /20 at a time, about \d+ min/.test(await plan()), await plan());
  await shot(page, 'r00-today-due');
  await startReview();
  ok('a round is 20 questions', /1 of 20/.test(await text(page)));
  for (let i = 0; i < 3; i++) if (!(await answerRight())) ok(`answer ${i + 1} is saved`, false);
  await leave();
  const right = (await answers()).filter((a) => a.correct).length, wrong = 3 - right;
  ok('Today knows what was answered before leaving', right >= 1 && (await dueNow()) === before - 3, `${right} right of 3, now "${await plan()}"`);
  await shot(page, 'r01-today-after-leaving');
  // the whole next round: nothing answered today comes back, and the end offers the rest
  await startReview();
  for (let i = 0; i < 30 && !(await page.$('[name=next-round]')); i++) await answerRight();
  ok('the end of a round offers the words that are left', /Round complete/.test(await text(page)) && /Keep going \(7 left\)/.test(await text(page)));
  await shot(page, 'r04-round-complete');
  await page.click('[name=next-round]'); await sleep(500);
  ok('"Keep going" asks the last 7', /1 of 7/.test(await text(page)));
  await answerRight(); await leave();
  const first = (await answers()).filter((a) => a.firstTry), words = new Set(first.map((a) => a.wordId));
  ok('no word is asked twice on one day', first.length === 24 && words.size === 24, `${first.length} answers, ${words.size} words, ${wrong} wrong early`);
  ok('6 words are left', (await dueNow()) === 6, await plan());
});

await step('a listening question', async () => {
  await seed(1, { recognition: 2, recall: 1 }, [3, 2], true);
  await open(); await startReview(); await page.waitForSelector('.sound-btn');
  const r = await page.evaluate(() => { const b = document.querySelector('.sound-btn').getBoundingClientRect(); return [b.width, b.height, Math.round(b.left + b.width / 2)]; });
  ok('the play button is round and in the middle', Math.abs(r[0] - r[1]) < 1 && r[2] === 195, r.join(' x '));
  await shot(page, 'r03-listening'); await leave();
});

await step('a word shows its one review date', async () => {
  await click(page, 'Notebook', '.tabbar button'); await sleep(300);
  await click(page, 'Learned', '.chip'); await sleep(200);
  await page.click('.list .row.tap'); await sleep(400);
  ok('next review on the word page', /Next review\s*(due today|overdue by)/.test(await text(page)) && /Listening\s*not asked yet/.test(await text(page)), (await text(page)).slice(0, 400));
  await page.evaluate(() => document.querySelector('[data-next-review]').scrollIntoView()); await shot(page, 'r05-word-page'); await click(page, 'Back');
});

await step('editing a word keeps every example', async () => {
  await db(page, async ({ all, put }) => {
    const w = (await all('words'))[0], now = Date.now();
    await put('words', [{ ...w, id: 'own1', text: '雨傘', reading: 'あまがさ', meaning: 'umbrella', kind: 'noun', topic: null, source: 'user', libraryId: null, createdAt: now, updatedAt: now, examples: [{ ja: '傘があります。', en: 'There is an umbrella.' }, { ja: 'これは傘です。', en: 'This is an umbrella.' }] }]);
  });
  await open(); await click(page, 'Notebook', '.tabbar button'); await sleep(300);
  await page.type('input[type=search], input[placeholder^=Search]', '雨傘'); await sleep(300);
  await click(page, '雨傘', '.screen button, .screen .word-row, .screen [role=button]'); await sleep(400);
  await click(page, 'Edit'); await sleep(300);
  ok('both examples can be edited', (await page.$$('input[name^=example-]')).length === 2);
  await page.type('input[name=meaning]', ' (rain)'); await click(page, 'Save'); await sleep(500);
  const w = (await db(page, ({ all }) => all('words'))).find((x) => x.id === 'own1');
  ok('the second example survives an edit', w.examples.length === 2 && w.meaning === 'umbrella (rain)', JSON.stringify(w.examples.map((e) => e.ja)));
  await click(page, 'Back');
});

await step('one-tap backup from Today', async () => {
  await db(page, async ({ all, put }) => {
    const a = (await all('attempts'))[0], day = 86400000;
    await put('attempts', Array.from({ length: 15 }, (_, i) => ({ ...a, id: 'old' + i, ts: Date.now() - 4 * day + i })));
  });
  await page.evaluateOnNewDocument(() => { window.__saved = null; HTMLAnchorElement.prototype.click = function () { window.__saved = this.download; }; });
  await open(); await click(page, 'Today', '.tabbar button'); await page.waitForSelector('[name=backup-now]:not([disabled])', { timeout: 5000 });
  await shot(page, 'r02-backup-card');
  await page.click('[name=backup-now]'); await sleep(700);
  const saved = await page.evaluate(() => window.__saved), sheet = await page.$('.sheet');
  ok('one tap saves the file, without opening Settings', /^japanese-book-Test-.*\.json$/.test(saved ?? '') && !sheet, String(saved));
  ok('the reminder is gone afterwards', !(await page.$('[name=backup-now]')));
});

await step('a deleted person leaves nothing behind', async () => {
  await page.evaluate(() => { localStorage.setItem('noseed', '1'); localStorage.setItem('jb:/Japanese-Book-next/:grammar:local', JSON.stringify({ wa: { score: 5, total: 5 } })); });
  await page.click('button[aria-label=Settings]'); await sleep(400);
  await page.evaluate(() => { const x = [...document.querySelectorAll('.sheet .btn.danger')].find((x) => /Delete/.test(x.textContent)); setTimeout(() => x.click(), 50); });
  await sleep(2500); await page.waitForSelector('input[name=person]');
  await page.type('input[name=person]', 'Krisi'); await click(page, 'Start'); await page.waitForSelector('.tabbar'); await sleep(500);
  await click(page, 'Learn', '.tabbar button'); await sleep(200); await click(page, 'Grammar', '.seg-toggle button'); await sleep(300);
  ok('a new person starts with no grammar scores', !/Best/.test(await text(page)));
});

ok('no errors on the page', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
report(); await b.close(); srv.close();
