// How the app moves: tabs keep their place, pages are swiped back, sheets are pulled down, the + button, the sun, the flower,
// what a round did, a wrong pick next to the right word, the kana strip, folded lessons, writing from memory, reduced motion.
import fs from 'node:fs';
import { BASE, SITE, click, db, launch, ok, phone, report, serve, shot, sleep, step, text } from './lib.mjs';
const PORT = 4197, srv = serve(PORT, { root: SITE }); const b = await launch(); const page = await phone(b);
const open = async () => { await page.goto(`http://localhost:${PORT}${BASE}`, { waitUntil: 'networkidle0' }); await page.waitForSelector('.tabbar'); await sleep(400); };
const tab = async (n) => { await click(page, n, '.tabbar button'); await sleep(350); };
const has = (sel) => page.evaluate((s) => !!document.querySelector(s), sel);
const top = () => page.evaluate(() => Math.round(document.querySelector('.tabs .screen').scrollTop));
const cdp = await page.createCDPSession();
/** A finger that goes down, moves in steps and lets go. ms: how long it takes. */
const finger = async (from, to, { ms = 240, n = 8, hold } = {}) => {
  const at = (p) => [{ x: p[0], y: p[1] }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from) });
  for (let i = 1; i <= n; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at([from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n]) }); await sleep(ms / n); }
  if (hold) await hold();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
await open();

/** Words taught 20 days ago and answered right, so they are due; and 60 kana learned, two of them red. */
const seed = (count) => db(page, async ({ all, put, clear }, count) => {
  const day = 86400000, now = Date.now(), words = (await all('words')).filter((w) => !/^To |^\(/.test(w.meaning)).slice(0, count);
  await clear('skillStates'); await clear('attempts');
  const st = (wordId, skill, box, ago) => ({ wordId, skill, box, dueAt: now + 20 * day, correct: box, lapses: 0, introducedAt: now - ago * day, lastAt: now - day, lastCorrect: true });
  const at = (wordId, ago, i, correct = true) => ({ id: `seed-${wordId}-${ago}-${i}`, wordId, sessionId: 's', ts: now - ago * day + i, exercise: 'meaning-mc', skill: 'recognition', shown: '', expected: '', submitted: '', correct, firstTry: true, boxBefore: 0, responseMs: 900, mistakes: [] });
  await put('skillStates', words.map((w) => st(w.id, 'recognition', 1, 20)));
  await put('attempts', words.flatMap((w) => [at(w.id, 19, 0), at(w.id, 17, 0)]));
}, count);

await step('tabs keep their place', async () => {
  await tab('Practise');
  ok('every closed drill says what opens it', await page.evaluate(() => { const l = [...document.querySelectorAll('.drill:disabled small')].map((x) => x.textContent); return l.length > 5 && l.every((x) => /^(Opens|Nothing|Done|Add a verb)/.test(x)); }), await page.evaluate(() => [...document.querySelectorAll('.drill:disabled small')].map((x) => x.textContent).join(' / ')));
  ok('four tabs and a + in the middle', (await page.$$eval('.tabbar button', (l) => l.map((x) => x.textContent.trim() || x.getAttribute('aria-label')))).join() === 'Today,Learn,Add a word,Practise,Notebook');
  await tab('Notebook');
  await page.evaluate(() => { document.querySelector('.tabs .screen').scrollTop = 900; }); await sleep(100);
  await tab('Learn');
  const under = await page.evaluate(() => { const i = document.querySelector('.tabbar .ind').getBoundingClientRect(), t = document.querySelector('.tabbar [aria-current=page]').getBoundingClientRect(); return Math.abs(i.left + i.width / 2 - t.left - t.width / 2); });
  ok('the marker sits on the open tab', under < 2, `${under}px off`);
  await click(page, 'Grammar', '.seg-toggle button'); await sleep(200);
  await tab('Notebook'); ok('the Notebook opens where it was left', Math.abs((await top()) - 900) < 3, String(await top()));
  await tab('Learn'); ok('Learn opens on the view that was chosen', await has('[data-grammar=particle]'));
  await tab('Notebook'); await tab('Notebook'); await sleep(500); ok('tapping the open tab goes to the top', (await top()) === 0, String(await top()));
});

await step('the kana strip and the filters', async () => {
  const strip = await page.$eval('.kana-strip', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, top: r.top, h: r.height, w: r.width, right: r.right, rows: [...e.children].map((c) => c.textContent) }; });
  ok('the particle は is written the way it is said', await page.evaluate(() => [...document.querySelectorAll('.word-row')].filter((r) => /topic particle/.test(r.textContent)).every((r) => r.querySelector('.roma').textContent === 'wa') && /topic particle/.test(document.body.textContent)));
  ok('the strip lists the rows that have words', strip.rows[0] === 'あ' && strip.rows.includes('は') && strip.right <= 390, strip.rows.join(''));
  const y = (r) => strip.top + (strip.h * (strip.rows.indexOf(r) + 0.5)) / strip.rows.length;
  await finger([strip.x, y('さ')], [strip.x, y('は')], { hold: async () => { await shot(page, 'z01-strip'); ok('a bubble shows the row under the finger', (await page.$eval('.kana-bubble', (e) => e.textContent)) === 'は'); } });
  await sleep(150);
  const head = await page.evaluate(() => { const s = document.querySelector('.tabs .screen').getBoundingClientRect(); return Math.round(document.querySelector('[data-row="は"]').getBoundingClientRect().top - s.top); });
  ok('the list jumps to that row', Math.abs(head) < 4 && !(await has('.kana-bubble')), `${head}px from the top`);
  await page.select('select[aria-label=Sort]', 'newest'); await sleep(200);
  ok('sorted by newest there is no strip', !(await has('.kana-strip')));
  await open(); await tab('Notebook');
  ok('the order is remembered after a restart', (await page.$eval('select[aria-label=Sort]', (e) => e.value)) === 'newest');
  await page.select('select[aria-label=Sort]', 'reading'); await sleep(200);
  await click(page, 'Favourites', '.chip'); await sleep(150); await tab('Today'); await tab('Notebook');
  const chip = await page.evaluate(() => { const c = document.querySelector('.chip[aria-pressed=true]').getBoundingClientRect(); return [c.left, c.right]; });
  ok('a filter that is still on can be seen, with a way out', /0 of 104 words/.test(await text(page)) && chip[0] >= 0 && chip[1] <= 390, chip.join(' to '));
  await page.click('button[name=show-all]'); await sleep(150); ok('"Show all" brings every word back', (await page.$$('.word-row')).length === 104);
});

await step('swipe a page back', async () => {
  await page.evaluate(() => { document.querySelector('.tabs .screen').scrollTop = 400; }); await sleep(100);
  const openWord = async () => { await page.evaluate(() => [...document.querySelectorAll('.word-row')].find((r) => r.getBoundingClientRect().top > 250).click()); await page.waitForSelector('.overlay.page'); await sleep(450); };
  await openWord();
  await finger([30, 400], [120, 405], { ms: 500 }); await sleep(350);
  ok('a short drag lets the page fall back', (await has('.overlay.page:not(.ghost)')) && (await page.$eval('.overlay.page', (e) => Math.round(e.getBoundingClientRect().left))) === 0);
  await finger([200, 600], [205, 300]); await sleep(300);
  ok('scrolling the page does not move it aside', (await has('.overlay.page:not(.ghost)')) && (await page.$eval('.overlay.page', (e) => Math.round(e.getBoundingClientRect().left))) === 0);
  await finger([30, 400], [290, 410], { hold: async () => { const left = await page.$eval('.overlay.page', (e) => Math.round(e.getBoundingClientRect().left)); await shot(page, 'z02-swipe'); ok('the page follows the finger', left > 230 && left < 270, `${left}px`); } });
  await sleep(500);
  ok('letting go far enough goes back, to the same place in the list', !(await has('.overlay')) && Math.abs((await top()) - 400) < 3, String(await top()));
  await openWord(); await finger([60, 400], [180, 402], { ms: 90, n: 4 }); await sleep(500);
  ok('a quick flick goes back too', !(await has('.overlay')));
  await openWord(); await click(page, 'Back'); await sleep(30);
  ok('the page slides away over a list that already works', (await has('.ghost')) && (await page.$eval('.ghost', (e) => e.hasAttribute('inert'))));
  await sleep(450); ok('and is gone', !(await has('.ghost')) && !(await has('.overlay')));
});

await step('the + button and sheets', async () => {
  await page.click('.tab-add'); await sleep(450);
  ok('+ opens straight into typing', await page.evaluate(() => document.activeElement?.name === 'english'));
  await sleep(500); ok('nothing is left of the helper field that opens the keyboard', (await page.$$('body > input')).length === 0);
  const y = await page.$eval('.sheet .grab', (e) => e.getBoundingClientRect().top + 4);
  await finger([195, y], [195, y + 50], { ms: 500 }); await sleep(350); ok('a small pull lets the sheet spring back', await has('.sheet-bg:not(.ghost)'));
  await finger([195, y], [195, y + 260]); await sleep(500); ok('pulling it down closes it', !(await has('.sheet-bg')));
  await page.click('.tab-add'); await sleep(450); await page.mouse.click(195, 30); await sleep(500); ok('so does a tap outside', !(await has('.sheet-bg')));
});

await step('the sun, the flower, the split card and what a round did', async () => {
  await seed(6); await open(); await tab('Today');
  const sun = () => page.$eval('.tabs .scene', (e) => Number(e.dataset.sun)), before = await sun();
  ok('the sun is down before the reviews', before < 60, String(before));
  await page.evaluate(() => document.querySelector('[data-plan=wr]').click()); await sleep(500);
  const words = await db(page, ({ all }) => all('words')); let missed = false, flower = false, versus = false, asked = 0;
  for (let i = 0; i < 40 && !/Round complete|Session complete/.test(await text(page)); i++) {
    const q = await page.evaluate(() => ({ ja: document.querySelector('.qcard .ja')?.textContent, en: document.querySelector('.qcard .en')?.textContent, opts: [...document.querySelectorAll('.opts .opt:not([disabled])')].map((o) => o.firstChild.textContent) }));
    if (!q.opts.length) { if (!(await click(page, 'Next'))) await sleep(250); else await sleep(300); continue; }
    asked++;
    const w = words.find((x) => (x.text === q.ja && q.opts.includes(x.meaning)) || (x.meaning === q.en && q.opts.includes(x.text)));
    const right = w ? (q.opts.includes(w.meaning) && w.text === q.ja ? w.meaning : w.text) : q.opts[0], pick = !missed && w && asked === 2 ? q.opts.find((o) => o !== right) : right;
    await page.evaluate((p) => [...document.querySelectorAll('.opts .opt')].find((o) => o.firstChild.textContent === p).click(), pick); await sleep(450);
    if (pick !== right) { missed = true; versus = await page.evaluate((p) => { const v = document.querySelector('[data-versus]'); return !!v && /Asked/.test(v.innerText) && /You picked/.test(v.innerText); }); ok('a wrong pick gets no flower', !(await has('.hanamaru'))); await shot(page, 'z03-split'); await click(page, 'Next'); }
    else if (!flower && (await has('.hanamaru'))) { flower = true; await shot(page, 'z04-hanamaru'); }
    await sleep(500);
  }
  ok('a right answer gets the flower', flower); ok('a wrong pick is shown next to the word that was asked', missed && versus);
  await sleep(700); const t = await text(page);
  ok('the end says how much longer the words can wait', /5 words can wait longer/.test(t) && /\d+ days?\s*→?\s*\d+ days/.test(t.replace(/\n/g, ' ')) && (await has('[data-moves]')), t.match(/[^\n]*can wait longer/)?.[0]);
  await shot(page, 'z05-round-end');
  await click(page, 'Done'); await sleep(1700);
  ok('the sun has come up a bit on Today', (await sun()) > before, `${before} to ${await sun()}`);
  ok('the finished row stays on the plan with a tick', /Words reviewed/.test(await text(page)));
  await shot(page, 'z06-sun');
});

await step('finished lessons fold away', async () => {
  await db(page, async ({ all, put, clear }) => { await clear('skillStates'); await clear('attempts'); const now = Date.now(), day = 86400000, words = (await all('words')).filter((w) => w.text !== 'またあした'); await put('skillStates', words.map((w) => ({ wordId: w.id, skill: 'recognition', box: 2, dueAt: now + day, correct: 2, lapses: 0, introducedAt: now - 9 * day, lastAt: now - day, lastCorrect: true }))); await put('attempts', words.slice(0, 98).map((w, i) => ({ id: `f-${i}`, wordId: w.id, sessionId: 's', ts: now - 8 * day + i, exercise: 'meaning-mc', skill: 'recognition', shown: '', expected: '', submitted: '', correct: true, firstTry: true, boxBefore: 0, responseMs: 900, mistakes: [] }))); });
  await open(); await tab('Learn'); await sleep(300);
  const seen = async () => page.evaluate(() => { const n = [...document.querySelectorAll('.wpath .stop')].find((x) => x.classList.contains('current')); const r = n?.getBoundingClientRect(); return r ? r.top : null; });
  const y = await seen(); ok('the path opens at the lesson that is next', y !== null && y > 60 && y < 760, String(y));
  await shot(page, 'z07-path');
  ok('finished lessons are one line', await has('[name=fold-finished]'));
  { const n = (await page.$$('.wpath .stop')).length; await page.click('[name=fold-finished]'); await sleep(250); ok('a tap shows the finished lessons', (await page.$$('.wpath .stop')).length > n); }
});

await step('write from memory', async () => {
  await db(page, async ({ put }) => { const now = Date.now(), day = 86400000, k = ['い', 'こ', 'り']; await put('skillStates', k.map((c) => ({ wordId: `kana:h:${c}`, skill: 'recognition', box: 2, dueAt: now + day, correct: 2, lapses: 0, introducedAt: now - 9 * day, lastAt: now - day, lastCorrect: true }))); await put('attempts', k.map((c) => ({ id: `k-${c}`, wordId: `kana:h:${c}`, sessionId: 's', ts: now - 8 * day, exercise: 'kana-sound-mc', skill: 'recognition', shown: c, expected: c, submitted: c, correct: true, firstTry: true, boxBefore: 0, responseMs: 900, mistakes: [] }))); });
  await open(); const n0 = (await db(page, ({ all }) => all('attempts'))).length;
  await tab('Practise'); await page.click('button[name=write-kana]'); await page.waitForSelector('.trace-box'); await sleep(600);
  const strokes = JSON.parse(fs.readFileSync('src/data/strokes.json', 'utf8')), byRoma = { i: 'い', ko: 'こ', ri: 'り' };
  ok('it asks by sound, without a guide or the kana itself', !(await has('.trace-box .tr-guide')) && /1 of 3/.test(await text(page)));
  for (let i = 0; i < 3; i++) {
    const kana = byRoma[await page.$eval('.write-ask .roma-big', (e) => e.textContent.trim())], paths = strokes[kana].p ?? strokes[kana];
    if (i === 1) { await page.click('button[name=show-kana]'); await sleep(250); ok('"I forgot" brings the guide', await has('.trace-box .tr-guide')); await page.waitForSelector('.trace-box'); }
    for (const d of paths) {
      const pts = await page.evaluate((d) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); const len = p.getTotalLength(), r = document.querySelector('.trace-box').getBoundingClientRect(); return Array.from({ length: 14 }, (_, i) => { const q = p.getPointAtLength((len * i) / 13); return [r.left + (q.x / 109) * r.width + 3, r.top + (q.y / 109) * r.height + 2]; }); }, d);
      await page.mouse.move(...pts[0]); await page.mouse.down(); for (const p of pts.slice(1)) { await page.mouse.move(...p); await sleep(12); } await page.mouse.up(); await sleep(150);
    }
    ok(`${kana} is written ${i === 1 ? 'with help' : 'from memory'}`, await has('button[name=next-kana]'));
    if (i === 0) await shot(page, 'z08-write');
    await page.click('button[name=next-kana]').catch(() => {}); await sleep(350);
  }
  ok('the end says what needed help and offers it again', /2 of 3 from memory/.test(await text(page)) && (await has('button[name=write-again]')));
  await shot(page, 'z09-write-end'); await click(page, 'Done'); await sleep(500);
  ok('nothing is graded or saved', (await db(page, ({ all }) => all('attempts'))).length === n0);
});

await step('reduce motion', async () => {
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await tab('Notebook'); await page.evaluate(() => document.querySelector('.word-row').click()); await sleep(60);
  ok('a page is there at once', (await page.$eval('.overlay.page', (e) => Math.round(e.getBoundingClientRect().left))) === 0);
  await click(page, 'Back'); await sleep(40); ok('and gone at once', !(await has('.ghost')) && !(await has('.overlay')));
  await page.emulateMediaFeatures([]);
});

ok('nothing sticks out sideways', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
ok('no errors on the page', page.errors.length === 0, page.errors.join(' | ').slice(0, 300));
await b.close(); srv.close(); report();
