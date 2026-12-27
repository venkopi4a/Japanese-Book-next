// Whole sentences: grammar questions inside the word reviews (at most three a day, dates saved), and listening to sentences.
import { BASE, SITE, click, db, launch, ok, phone, report, serve, shot, sleep, step, text } from './lib.mjs';
const PORT = 4191, srv = serve(PORT, { root: SITE }), b = await launch(), page = await phone(b);
const open = async () => { await page.goto(`http://localhost:${PORT}${BASE}`, { waitUntil: 'networkidle0' }); await page.waitForSelector('.tabbar'); await sleep(400); };
const scores = () => page.evaluate(() => JSON.parse(localStorage.getItem('jb:/Japanese-Book-next/:grammar:local')));
const setScores = (s) => page.evaluate((s) => localStorage.setItem('jb:/Japanese-Book-next/:grammar:local', JSON.stringify(s)), s);
const DAY = 86400000, day = (n) => { const d = new Date(Date.now() + n * DAY); d.setHours(0, 0, 0, 0); return d.getTime(); };
await open();
// five due words, and grammar: one from an old version (no date), one due with a step, one not due yet
await db(page, async ({ all, put, clear }) => {
  const day = 86400000, now = Date.now(), lib = (await all('words')).slice(0, 12);
  await clear('skillStates'); await clear('attempts');
  await put('skillStates', lib.map((w) => ({ wordId: w.id, skill: 'recognition', box: 1, dueAt: now, correct: 1, lapses: 0, introducedAt: now - 2 * day, lastAt: now - 2 * day, lastCorrect: true })));
  await put('attempts', lib.map((w, i) => ({ id: `seed-${i}`, wordId: w.id, sessionId: 's', ts: now - (i < 5 ? 2 : 0) * day, exercise: 'x', skill: 'recognition', shown: '', expected: '', submitted: '', correct: true, firstTry: true, boxBefore: 0, responseMs: 900, mistakes: [], options: null, appVersion: 'x', deviceId: 'd' })));
});
await setScores({ wa: 3, masen: { score: 5, total: 5, step: 1, due: day(-1), last: day(-3) }, mashita: { score: 5, total: 5, step: 2, due: day(2), last: day(-2) } });
await open();

const answerWord = async () => { const right = await db(page, async ({ all }) => Object.fromEntries((await all('words')).map((w) => [w.text, w.meaning]))); await page.evaluate((m) => { const t = document.querySelector('.qcard .ja').firstChild.textContent; [...document.querySelectorAll('.opt')].find((o) => o.textContent === m[t])?.click(); }, right); await sleep(1100); };
const build = async (parts) => { for (const t of parts) { await page.evaluate((t) => { [...document.querySelectorAll('[data-tiles] .tile:not([disabled])')].find((e) => e.firstChild.textContent === t)?.click(); }, t); await sleep(60); } };

await step('grammar is mixed into the word reviews', async () => {
  ok('Today says so', /5 due.* \+ 2 grammar/.test(await text(page)), (await page.$eval('[data-plan=wr]', (e) => e.innerText)).replace(/\n/g, ' '));
  await shot(page, 's01-today');
  await page.evaluate(() => document.querySelector('[data-plan=wr]').click()); await sleep(500);
  const order = []; let gap = false, built = false;
  for (let i = 0; i < 9 && !/Round complete|Session complete/.test(await text(page)); i++) {
    if (await page.$('.grammar-opts')) {
      order.push('g'); await shot(page, 's02-gap');
      // the lesson from the old version (は): a wrong pick explains and shows the rule, then comes once more at the end
      const wrong = !gap; gap = true;
      await page.evaluate((wrong) => { const o = [...document.querySelectorAll('.grammar-opts .opt')]; (wrong ? o.find((e) => e.textContent !== 'は') : o.find((e) => e.textContent === 'は')).click(); }, wrong); await sleep(400);
      if (wrong) { ok('a wrong pick says why and repeats the rule', /Marks what the sentence is about/.test(await text(page))); await shot(page, 's03-gap-wrong'); }
      await click(page, 'Next', '.answer-bar .btn'); await sleep(400);
    } else if (await page.$('[data-tiles]')) {
      order.push('b'); built = true; await shot(page, 's04-build');
      const en = await page.$eval('.build-card .gloss', (e) => e.textContent);
      const S = { 'I don’t drink tea.': 'お茶|を|飲みません', 'I don’t eat meat.': '肉|を|食べません', 'I don’t watch TV.': 'テレビ|を|見ません', 'I don’t drink coffee.': 'コーヒー|を|飲みません', 'I am not going today.': '今日|は|行きません', 'I don’t read comic books.': '漫画|を|読みません' };
      await build(S[en].split('|')); await click(page, 'Check'); await sleep(300); ok('the built sentence is right', /Yes!/.test(await text(page)), en);
      await click(page, 'Next', '.answer-bar .btn'); await sleep(400);
    } else { order.push('w'); await answerWord(); }
  }
  ok('three words, grammar, words, grammar', order.join('') .startsWith('wwwgww') && built, order.join(''));
  const s = await scores();
  ok('a miss comes back tomorrow, a right answer moves on, the third is untouched', s.wa.due === day(1) && s.wa.step === 0 && s.masen.step === 2 && s.masen.due === day(2) && s.mashita.step === 2 && s.mashita.due === day(2), JSON.stringify(s));
  ok('the end screen lists the missed rule', /Grammar: Topic/.test(await text(page)));
  await shot(page, 's05-end');
  await click(page, 'Done'); await sleep(500);
  ok('nothing more today', !(await page.$('[data-plan=gr]')) && !/\+ \d grammar/.test(await text(page)));
});

await step('with no word due, grammar gets its own row', async () => {
  await setScores({ o: { score: 5, total: 5, step: 2, due: day(0), last: day(-4) } }); await open();
  await page.evaluate(() => document.querySelector('[data-plan=gr]').click()); await sleep(500);
  ok('the third step is by ear', !!(await page.$('.build-card .sound-btn')) && !(await page.$('.build-card .gloss')));
  await shot(page, 's06-by-ear');
  await page.evaluate(() => document.querySelector('[aria-label="End session"]').click()); await sleep(400);
});

await step('listening to sentences', async () => {
  await click(page, 'Words', '.tabbar button'); await sleep(300); await click(page, 'Practise'); await sleep(300);
  await page.click('[name=listen-sentences]'); await sleep(500);
  let meaning = 0, builds = 0;
  for (let i = 0; i < 8; i++) {
    if (await page.$('[data-tiles]')) {
      builds++; if (builds === 1) { ok('building: no English to lean on', !(await page.$('.build-card .gloss'))); await shot(page, 's08-hear-build'); }
      while (await page.$('[data-tiles] .tile:not([disabled])')) { await page.click('[data-tiles] .tile:not([disabled])'); await sleep(50); }
      await click(page, 'Check'); await sleep(200); if (builds === 1) { ok('then the meaning is shown', (await page.$$('.answer-bar .m')).length >= 1); await shot(page, 's09-hear-build-done'); }
    } else {
      meaning++; if (meaning === 1) await shot(page, 's07-hear');
      const n = (await page.$$('.opts .opt')).length; if (n !== 3) ok('three meanings', false, String(n));
      await page.click('.opts .opt'); await sleep(200);
    }
    await page.evaluate(() => document.querySelector('.answer-bar .btn.primary').click()); await sleep(300);
  }
  ok('eight sentences, both ways of asking', meaning >= 3 && builds >= 3 && /of 8/.test(await text(page)), `${meaning} + ${builds}`);
  await click(page, 'Another round'); await sleep(300); ok('another round starts', /1 of 8/.test(await text(page)));
});
ok('no errors on the page', page.errors.filter((e) => !/play|audio/i.test(e)).length === 0, page.errors.join(' | ').slice(0, 300));
await b.close(); srv.close(); report();
