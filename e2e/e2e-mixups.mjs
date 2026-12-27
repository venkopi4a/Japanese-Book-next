// Mistakes that repeat (side by side, lesson card again) and kanji (look-alikes in reviews, practice from own words).
import { BASE, SITE, click, db, launch, ok, phone, report, serve, shot, sleep, step, text } from './lib.mjs';
const PORT = 4192, srv = serve(PORT, { root: SITE }), b = await launch(), page = await phone(b);
const open = async () => { await page.goto(`http://localhost:${PORT}${BASE}`, { waitUntil: 'networkidle0' }); await page.waitForSelector('.tabbar'); await sleep(400); };
const sheet = () => page.$eval('.overlay', (e) => e.innerText);
await open();
// own words: 待つ and 持つ were taken for each other twice; 学校 was missed on three days; 飲む is ready for its kanji question (the gap one is done: it gets a recorded sentence)
await db(page, async ({ put, clear }) => {
  const day = 86400000, now = Date.now();
  const w = (id, text, reading, meaning, x = {}) => ({ id, kind: 'word', text, reading, meaning, topic: null, unit: null, note: null, examples: [], accepted: [], source: 'user', libraryId: null, photoId: null, favourite: false, createdAt: now - 20 * day, updatedAt: now, deletedAt: null, ...x });
  await clear('skillStates'); await clear('attempts');
  await put('words', [w('u1', '待つ', 'まつ', 'to wait'), w('u2', '持つ', 'もつ', 'to hold'), w('u3', '学校', 'がっこう', 'school', { examples: [{ ja: '学校に行きます。', en: 'I go to school.' }] }), w('u4', '飲む', 'のむ', 'to drink'), w('u5', '食べる', 'たべる', 'to eat')]);
  const st = (wordId, skill, box, lastDays) => ({ wordId, skill, box, dueAt: now, correct: 3, lapses: 0, introducedAt: now - 20 * day, lastAt: now - lastDays * day, lastCorrect: true });
  await put('skillStates', [st('u1', 'recognition', 1, 0), st('u2', 'recognition', 1, 0), st('u3', 'recognition', 0, 1), st('u5', 'recognition', 1, 0),
    ...['recognition', 'recall', 'reading', 'listening', 'spelling', 'forms', 'gap'].map((s) => st('u4', s, 2, 9))]);
  let n = 0; const a = (wordId, days, skill, correct, submitted) => ({ id: `s${++n}`, wordId, sessionId: 's', ts: now - days * day, exercise: 'x', skill, shown: '', expected: '', submitted, correct, firstTry: true, boxBefore: 0, responseMs: 900, mistakes: [], options: null, appVersion: 'x', deviceId: 'd' });
  await put('attempts', [a('u1', 5, 'recognition', false, 'to hold'), a('u2', 3, 'recall', false, '待つ'), a('u1', 0, 'recognition', true, 'to wait'), a('u2', 0, 'recognition', true, 'to hold'),
    a('u3', 6, 'recognition', false, 'x'), a('u3', 3, 'recognition', false, 'x'), a('u3', 1, 'recognition', false, 'x'), a('u4', 9, 'recognition', true, 'to drink'), a('u4', 8, 'spelling', true, '飲む'), a('u5', 0, 'recognition', true, 'to eat')]);
});
await open();

await step('reviews', async () => {
  ok('Today points at the pair first', /You mix up/.test(await text(page)) && /side by side/.test(await text(page)));
  await page.evaluate(() => document.querySelector('[data-plan=wr]').click()); await sleep(600);
  let card = false, kanji = false;
  for (let i = 0; i < 8 && !/Session complete/.test(await sheet()); i++) {
    const t = await sheet();
    if (/This one keeps slipping/.test(t)) {
      card = true; ok('the lesson card shows the word, its meaning and the sentence', /学校/.test(t) && /school/.test(t) && /学校に行きます/.test(t)); await sleep(300); await shot(page, 'x02-look-again');
      await page.type('.trick input', 'gakkou, like a cuckoo at school'); await click(page, 'Got it'); await sleep(500);
    } else if (/Which one is written right/.test(t)) {
      const first = !kanji; kanji = true;
      ok('the kanji question shows sound and meaning, not the word', /のむ/.test(t) && /to drink/.test(t) && (await page.$$('.opt')).length === 4); if (first) await shot(page, 'x03-kanji');
      const wrong = await page.evaluate((first) => { const o = [...document.querySelectorAll('.opt')].find((e) => (e.textContent === '飲む') !== first); o.click(); return o.textContent; }, first); await sleep(900);
      if (first) { ok('a wrong pick says what both kanji mean', /is “.+”, 飲 is “drink/.test(await sheet()), wrong); await shot(page, 'x04-kanji-wrong'); await click(page, 'Next'); await sleep(400); } else await sleep(600);
    } else {
      // 学校: wrong once, then right
      const wrongNow = !card;
      const picked = await page.evaluate((wrong) => { const o = [...document.querySelectorAll('.opt')].find((e) => (e.textContent.startsWith('school')) !== wrong); o.click(); return o.textContent; }, wrongNow); await sleep(600);
      if (wrongNow) { ok('a wrong pick is shown next to the right word', await page.evaluate((p) => { const v = document.querySelector('[data-versus]'); return !!v && /Asked/.test(v.innerText) && /You picked/.test(v.innerText) && v.innerText.includes(p); }, picked), picked); await shot(page, 'x01-picked'); await click(page, 'Next'); } await sleep(700);
    }
  }
  ok('both came up', card && kanji);
  await click(page, 'Done'); await sleep(600);
  const st = await db(page, async ({ all }) => ({ note: (await all('words')).find((w) => w.id === 'u3').note, kanji: (await all('attempts')).filter((a) => a.skill === 'kanji').length }));
  ok('the reminder is kept with the word', st.note === 'gakkou, like a cuckoo at school', JSON.stringify(st)); ok('kanji answers are stored', st.kanji === 2);
});

await step('side by side', async () => {
  await click(page, 'Practise', '.tabbar button'); await sleep(300);
  ok('the pair is listed', /You mix these up/.test(await text(page)) && /2 times/.test(await page.$eval('[data-mixups]', (e) => e.innerText))); await shot(page, 'x05-practise');
  await page.click('[data-mixups] .row'); await sleep(500);
  ok('both words are shown together', (await page.$$('.pair-card')).length === 2); await shot(page, 'x06-pair');
  await page.click('[name=start-pair]'); await sleep(400);
  let missed = false;
  for (let i = 0; i < 6; i++) {
    const kind = await page.evaluate(() => (document.querySelector('.qcard .sound-btn') ? 'sound' : document.querySelector('.qcard .ja') ? 'word' : 'meaning'));
    const shown = await page.evaluate(() => (document.querySelector('.qcard .ja, .qcard .en') ?? {}).textContent), right = { 待つ: 'to wait', 持つ: 'to hold', 'to wait': '待つ', 'to hold': '持つ' }[shown];
    if (kind !== 'sound' && !missed) { missed = true; await page.evaluate((r) => [...document.querySelectorAll('.opt')].find((o) => o.textContent !== r).click(), right); await sleep(400); ok('a miss shows both again', /to wait/.test(await page.$eval('.answer-bar', (e) => e.innerText)) && /to hold/.test(await page.$eval('.answer-bar', (e) => e.innerText))); await shot(page, 'x07-pair-miss'); await click(page, 'Next'); await sleep(300); continue; }
    await page.evaluate((r) => ([...document.querySelectorAll('.opt')].find((o) => o.textContent === r) ?? document.querySelector('.opt')).click(), right); await sleep(1000);
    if (await page.$('.answer-bar.bad .btn')) { await click(page, 'Next'); await sleep(300); }
  }
  ok('ends with a score', /\d of 6/.test(await sheet()) && /Once more/.test(await sheet())); await click(page, 'Done'); await sleep(300);
});

await step('kanji in your words', async () => {
  await page.click('[name=kanji-practice]'); await sleep(900); const kinds = new Set();
  for (let i = 0; i < 6; i++) {
    const hint = await page.$eval('.qcard .hint', (e) => e.textContent).catch(() => null); if (!hint) break;
    if (!kinds.has(hint)) { kinds.add(hint); await shot(page, `x08-kanji-${kinds.size}`); }
    await page.click('.opts .opt'); await sleep(200); if (i === 0) await shot(page, 'x09-kanji-answer');
    await page.evaluate(() => document.querySelector('.answer-bar .btn.primary').click()); await sleep(300);
  }
  ok('all three ways of asking, and a score at the end', kinds.size === 3 && /\d of \d/.test(await sheet()), [...kinds].join(' | '));
  await click(page, 'Done'); await sleep(200);
});
ok('no errors on the page', page.errors.filter((e) => !/play|audio/i.test(e)).length === 0, page.errors.join(' | ').slice(0, 300));
await b.close(); srv.close(); report();
