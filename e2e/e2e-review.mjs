// Reviews and small safety nets: leaving a review halfway, editing a word with two examples, one-tap backup, deleting a person.
import { BASE, SITE, click, db, launch, ok, phone, report, serve, shot, sleep, step, text } from './lib.mjs';
const srv = serve(4186, { root: SITE }); const b = await launch(); const page = await phone(b);
const open = async () => { await page.goto('http://localhost:4186' + BASE, { waitUntil: 'networkidle0' }); await page.waitForSelector('.tabbar'); await sleep(400); };
const plan = () => page.evaluate(() => document.querySelector('[data-plan=wr]')?.textContent ?? '');
const dueNow = async () => Number(/(\d+) due/.exec(await plan())?.[1] ?? 0);
await open();

await step('leaving a review early', async () => {
  // 12 words learned a few days ago, their first question due today
  await db(page, async ({ all, put }) => {
    const day = 86400000, now = Date.now(), words = (await all('words')).slice(0, 12);
    // the other skills are started but not due, so a right answer unlocks nothing new and the count is easy to follow
    const st = (w, skill, box, dueAt) => ({ wordId: w.id, skill, box, dueAt, correct: 1, lapses: 0, introducedAt: now - 3 * day, lastAt: now - day, lastCorrect: true });
    await put('skillStates', words.flatMap((w) => [st(w, 'recognition', 1, now - 1000), ...['recall', 'listening', 'reading'].map((k) => st(w, k, 1, now + 5 * day))]));
  });
  await open();
  const before = await dueNow();
  ok('due reviews show on Today', before === 12, String(before));
  await page.evaluate(() => document.querySelector('[data-plan=wr]').click()); await sleep(500);
  const answerRight = async () => {
    const n0 = (await db(page, ({ all }) => all('attempts'))).length;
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
    await sleep(1300);
    const all = await db(page, ({ all }) => all('attempts'));
    return all.length === n0 + 1;
  };
  for (let i = 0; i < 3; i++) if (!(await answerRight())) ok(`answer ${i + 1} is saved`, false);
  await page.evaluate(() => document.querySelector('button[aria-label="End session"]').click()); await sleep(600);
  const attempts = await db(page, ({ all }) => all('attempts'));
  const right = attempts.filter((a) => a.correct).length;
  ok('Today knows what was answered before leaving', right >= 1 && (await dueNow()) === before - right, `${right} right of ${attempts.length}, now "${await plan()}"`);
  await shot(page, 'r01-today-after-leaving');
  // open it again: a word already right today must not come back, and must not move up twice
  await page.evaluate(() => document.querySelector('[data-plan=wr]').click()); await sleep(500);
  for (let i = 0; i < 3; i++) await answerRight();
  await page.evaluate(() => document.querySelector('button[aria-label="End session"]').click()); await sleep(500);
  const after = await db(page, ({ all }) => all('attempts')), states = await db(page, ({ all }) => all('skillStates'));
  const twice = Object.entries(Object.groupBy(after.filter((a) => a.correct), (a) => a.wordId + a.skill)).filter(([, l]) => l.length > 1).length;
  ok('no word is asked and moved up twice on one day', twice === 0 && states.every((s) => s.box <= 2) && after.length === 6, `${twice} twice, boxes ${states.map((s) => s.box).join('')}`);
});

await step('a listening question', async () => {
  await db(page, async ({ all, put }) => {
    const s = await all('skillStates'), later = Date.now() + 9 * 86400000;
    await put('skillStates', s.map((x, i) => ({ ...x, dueAt: x === s.find((y) => y.skill === 'listening') ? Date.now() - 1000 : later })));
  });
  await open(); await page.evaluate(() => document.querySelector('[data-plan=wr]').click()); await page.waitForSelector('.sound-btn');
  const r = await page.evaluate(() => { const b = document.querySelector('.sound-btn').getBoundingClientRect(); return [b.width, b.height, Math.round(b.left + b.width / 2)]; });
  ok('the play button is round and in the middle', Math.abs(r[0] - r[1]) < 1 && r[2] === 195, r.join(' x '));
  await shot(page, 'r03-listening'); await page.evaluate(() => document.querySelector('button[aria-label="End session"]').click()); await sleep(400);
});

await step('editing a word keeps every example', async () => {
  await db(page, async ({ all, put }) => {
    const w = (await all('words'))[0], now = Date.now();
    await put('words', [{ ...w, id: 'own1', text: '傘', reading: 'かさ', meaning: 'umbrella', kind: 'noun', topic: null, source: 'user', libraryId: null, createdAt: now, updatedAt: now, examples: [{ ja: '傘があります。', en: 'There is an umbrella.' }, { ja: 'これは傘です。', en: 'This is an umbrella.' }] }]);
  });
  await open(); await click(page, 'Notebook', '.tabbar button'); await sleep(300);
  await page.type('input[type=search], input[placeholder^=Search]', '傘'); await sleep(300);
  await click(page, '傘', '.screen button, .screen .word-row, .screen [role=button]'); await sleep(400);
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
  await click(page, 'Words', '.tabbar button'); await sleep(200); await click(page, 'Grammar', '.seg-toggle button'); await sleep(300);
  ok('a new person starts with no grammar scores', !/Best/.test(await text(page)));
});

ok('no errors on the page', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
report(); await b.close(); srv.close();
