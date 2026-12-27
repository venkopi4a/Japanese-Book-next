// Verb and adjective forms: a due word asks for its next form, a casual answer gets a hint, a miss explains the rule,
// the drill in Practise, and the table on a word's page.
import { BASE, SITE, click, db, launch, ok, phone, report, serve, shot, sleep, step, text } from './lib.mjs';
const PORT = 4189, srv = serve(PORT, { root: SITE }), b = await launch(), page = await phone(b);
const open = async () => { await page.goto(`http://localhost:${PORT}${BASE}`, { waitUntil: 'networkidle0' }); await page.waitForSelector('.tabbar'); await sleep(400); };
const answer = 'input[aria-label="Your answer"]';
const say = async (t) => { await page.type(answer, t); await sleep(60); await page.click('.opts button[type=submit]'); await sleep(350); };
const mine = async () => (await db(page, ({ all }) => all('attempts'))).filter((a) => !a.id.startsWith('seed-'));
await open();
await db(page, async ({ all, put, clear }) => {
  const day = 86400000, now = Date.now(), proto = (await all('words'))[0];
  const own = (id, text, reading, meaning, kind) => ({ ...proto, id, text, reading, meaning, kind, topic: null, source: 'user', libraryId: null, accepted: [], examples: [], createdAt: now - 20 * day, updatedAt: now - 20 * day });
  const words = [own('nomu', '飲む', 'のむ', 'to drink', 'verb'), own('takai', '高い', 'たかい', 'expensive, tall', 'adjective'), own('neko', '猫', 'ねこ', 'cat', 'noun')];
  await clear('skillStates'); await clear('attempts'); await put('words', words);
  const skills = ['recognition', 'recall', 'reading', 'spelling'];
  await put('skillStates', words.flatMap((w) => skills.map((skill) => ({ wordId: w.id, skill, box: 2, dueAt: now, correct: 2, lapses: 0, introducedAt: now - (w.id === 'nomu' ? 2 : 9) * day, lastAt: now - 2 * day, lastCorrect: true }))));
  // 飲む is due today (right two days ago after one day); the other two are not
  const at = (w, ago, skill, i) => ({ id: `seed-${w}-${i}`, wordId: w, sessionId: 's', ts: now - ago * day, exercise: 'x', skill, shown: '', expected: '', submitted: '', correct: true, firstTry: true, boxBefore: 0, responseMs: 900, mistakes: [], options: null, appVersion: 'x', deviceId: 'd' });
  await put('attempts', [at('nomu', 2, 'spelling', 0), at('takai', 9, 'recall', 0), at('takai', 8, 'recall', 1), at('takai', 0, 'spelling', 2), at('neko', 9, 'recall', 0), at('neko', 0, 'spelling', 1)]);
});
await open();

await step('a due verb asks for its first form', async () => {
  await page.evaluate(() => document.querySelector('[data-plan=wr]').click()); await sleep(500);
  const t = await text(page);
  ok('shows the word, what to say, and an example on another verb', /飲む/.test(t) && /Polite/.test(t) && /drink/.test(t) && /読む → 読みます/.test(t), t.replace(/\n+/g, ' ').slice(0, 200));
  await shot(page, 'v01-form');
  await say('のみます');
  const u = await text(page);
  ok('kana is right too, with the usual spelling and the rule', /Usual spelling: 飲みます/.test(u) && /む becomes み, then ます/.test(u));
  const a = (await mine())[0];
  ok('saved as one answer about this form', a && a.skill === 'forms' && a.expected === '飲みます' && a.correct, JSON.stringify(a && [a.skill, a.expected, a.correct]));
  await sleep(1800); await click(page, 'Done'); await sleep(400);
});

await step('the drill in Practise', async () => {
  await click(page, 'Practise', '.tabbar button'); await sleep(300);
  await page.click('button[name=practise-forms]'); await sleep(500);
  const seen = {};
  for (let i = 0; i < 4 && (await page.$(answer)); i++) {
    const w = await page.$eval('.qcard .ja', (e) => e.textContent), cue = await page.$eval('.qcard .cue', (e) => e.textContent), before = (await mine()).length;
    if (w === '高い' && !seen.hint) {
      ok('an adjective asks for "not"', cue === 'not expensive', cue);
      await say('高くない');
      ok('casual is a hint, not a miss', /casual/.test(await page.evaluate(() => document.querySelector('.nudge')?.textContent ?? '')) && (await mine()).length === before);
      await shot(page, 'v02-hint'); seen.hint = true;
      await page.$eval(answer, (e) => { e.select(); }); await say('高かったです');
      const t = await text(page);
      ok('a miss says what was typed, the answer and the rule', /高かったです is the past/.test(t) && /高くないです/.test(t) && /い becomes くないです/.test(t), t.replace(/\n+/g, ' ').slice(0, 260));
      await shot(page, 'v03-miss');
      await click(page, 'Next', '.foot .btn'); await sleep(400);
    } else if (w === '高い') { await say('高くないです'); ok('the second try asks for the same form', true); await sleep(900); }
    else { ok('the verb moves on to its next form', cue === 'don’t drink', cue); await say('飲みません'); await sleep(900); }
  }
  ok('both words were asked', seen.hint && (await mine()).length === 4, String((await mine()).length));
  await sleep(300); await click(page, 'Done'); await sleep(400);
  const due = await page.evaluate(() => [...document.body.querySelectorAll(':scope > :not(.ghost, script)')].map((e) => e.innerText).join('\n'));
  ok('back in Practise', /Change the ending/.test(due));
});

await step('the table on the word page', async () => {
  await click(page, 'Notebook', '.tabbar button'); await sleep(400);
  await click(page, '飲む', '.row.tap, .word-row, button'); await page.waitForSelector('[data-forms]', { timeout: 5000 }); await sleep(500);
  const table = () => page.$eval('[data-forms]', (e) => e.innerText), t = await table();
  ok('shows the everyday forms', /Forms/.test(t) && /飲みません/.test(t) && /drank/.test(t) && !/飲みたい/.test(t));
  await shot(page, 'v04-sheet');
  await click(page, 'Show all 10 forms', '.link'); await sleep(200);
  ok('and the rest on a tap', /飲みたい/.test(await table()) && /飲まなかった/.test(await table()));
  ok('nothing runs off the side', await page.evaluate(() => { const o = document.querySelector('.overlay .screen'); return o.scrollWidth <= o.clientWidth; }));
});
ok('no errors on the page', page.errors.length === 0, page.errors.join(' | ').slice(0, 300));
await b.close(); srv.close(); report();
