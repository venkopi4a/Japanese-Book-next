// Add a word: type English, pick the Japanese, add it. Checks results, duplicates, offline dictionary and the by-hand fallback.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core';
const OUT = path.resolve('e2e/out'); fs.mkdirSync(OUT, { recursive: true });
const BASE = '/Japanese-Book-next/', ROOT = path.resolve(process.env.SITE_DIR || 'dist'), PORT = 4183;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (!p.startsWith(BASE)) { r.writeHead(404); return r.end(); } p = p.slice(BASE.length) || 'index.html'; const f = path.join(ROOT, p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(PORT);
const log = []; const ok = (n, c, d = '') => log.push(`${c ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`);
const b = await puppeteer.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: 'shell' });
const page = await b.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
let promptAnswer = 'Venko';
page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? promptAnswer : undefined));
const errs = []; page.on('pageerror', (e) => errs.push('pageerror ' + e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push('console ' + m.text()); });
// remember what the app says out loud, so listening questions can be answered
await page.evaluateOnNewDocument(() => {
  window.__said = [];
  window.__played = [];
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { window.__played.push(this.src); return play.call(this); };
  if (window.speechSynthesis) { const orig = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = (u) => { window.__said.push(u.text); try { orig(u); } catch { /* headless */ } }; }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
const txt = () => page.evaluate(() => [...document.body.querySelectorAll(':scope > :not(.ghost, script)')].map((e) => e.innerText).join('\n'));
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const click = async (t, sel = 'button') => { const h = await page.evaluateHandle((t, sel) => [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().startsWith(t) && !e.disabled && !e.closest('.ghost')), t, sel); const el = h.asElement(); if (!el) return false; await el.click(); return true; };
const go = (n, sel) => page.evaluate((n, sel) => [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().endsWith(n))?.click(), n, sel);
/** Kana, Words and Grammar are views of the Learn tab; the chart is one link further. */
const tab = async (n) => { const inside = ['Kana', 'Words', 'Grammar', 'Chart'].includes(n); await go(inside ? 'Learn' : n, '.tabbar button'); await sleep(250); if (inside) { await go(n === 'Chart' ? 'Kana' : n, '.seg-toggle button'); await sleep(250); } if (n === 'Chart' && await page.$('button[name=open-chart]')) { await page.click('button[name=open-chart]'); await sleep(250); } };
const allOf = (store) => page.evaluate(async (store) => { const d = await new Promise((res) => { const r = indexedDB.open('jb:/Japanese-Book-next/:local'); r.onsuccess = () => res(r.result); }); return new Promise((res) => { const q = d.transaction(store).objectStore(store).getAll(); q.onsuccess = () => res(q.result); }); }, store);
const step = async (n, f) => { try { await f(); } catch (e) { ok(n, false, 'threw: ' + e.message); } };




await page.goto(`http://localhost:${PORT}${BASE}`, { waitUntil: 'networkidle0' }); await sleep(1500); await page.waitForSelector('input[name=person]');
await page.type('input[name=person]', 'Venko'); await click('Start'); await page.waitForSelector('.tabbar'); await sleep(500);
const results = () => page.evaluate(() => [...document.querySelectorAll('[data-result]')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
const typeQ = async (t) => { await page.focus('input[name=english]'); await page.keyboard.down('Control'); await page.keyboard.press('KeyA'); await page.keyboard.up('Control'); await page.keyboard.press('Backspace'); await page.type('input[name=english]', t); await sleep(700); };

await step('open the lookup from the Add menu', async () => {
  await tab('Notebook'); await page.click('.tab-add');
  await page.waitForSelector('input[name=english]');
  ok('+ opens straight into typing', await page.evaluate(() => document.activeElement?.name === 'english'));
  await sleep(400);
  ok('it shows a hint and the English box', /English letters/.test(await txt()));
  ok('the box has focus', await page.evaluate(() => document.activeElement?.getAttribute('name') === 'english'));
  await shot('l01-empty');
});

await step('cat', async () => {
  await typeQ('cat');
  const r = await results();
  ok('the first result is 猫 with its reading and romaji', /^猫 ねこ neko/.test(r[0] || ''), r[0]);
  ok('the meaning starts with "cat"', /neko\s+cat/.test(r[0] || ''), r[0]);
  ok('there are several results to choose from', r.length >= 3, String(r.length));
  await shot('l02-cat');
  ok('no horizontal overflow', (await overflow()) <= 0);
});

await step('add 猫', async () => {
  await page.evaluate(() => document.querySelector('[data-result] button[name=add-result]').click()); await sleep(600);
  const r = await results();
  ok('the row now says Added', /Added/.test(r[0] || ''), r[0]);
  ok('the Done button counts it', /Done \(1 added\)/.test(await txt()));
  const words = await allOf('words');
  const w = words.find((x) => x.text === '猫');
  ok('it is saved in the notebook with reading, meaning and kind', !!w && w.reading === 'ねこ' && /^cat/.test(w.meaning) && w.kind === 'noun' && w.source === 'user', JSON.stringify(w));
  await shot('l03-added');
});

await step('a verb, and a second word in the same visit', async () => {
  await typeQ('to eat');
  const r = await results();
  ok('"to eat" gives 食べる first', /^食べる たべる taberu/.test(r[0] || ''), r[0] ?? ('none: ' + (await txt()).slice(0, 300)));
  await page.evaluate(() => document.querySelector('[data-result] button[name=add-result]').click()); await sleep(600);
  ok('Done counts two', /Done \(2 added\)/.test(await txt()));
  const w = (await allOf('words')).find((x) => x.text === '食べる');
  ok('kind is verb', w?.kind === 'verb', JSON.stringify(w));
});

await step('a word already in the notebook cannot be added twice', async () => {
  await typeQ('cat');
  const r = await results();
  ok('猫 shows "Added"', /Added/.test(r[0] || ''));
  await click('Done'); await sleep(300);
  await page.click('.tab-add'); await page.waitForSelector('input[name=english]'); await sleep(300);
  await typeQ('cat');
  const r2 = await results();
  ok('reopened: 猫 shows "In notebook" and is disabled', /In notebook/.test(r2[0] || '') && await page.evaluate(() => document.querySelector('[data-result] button').disabled), r2[0]);
  ok('still only one 猫 in the notebook', (await allOf('words')).filter((x) => x.text === '猫').length === 1);
});

await step('the polite form Duolingo teaches finds the dictionary form', async () => {
  await typeQ('nomimasu');
  const r = await results();
  ok('"nomimasu" gives 飲む and says why', /^飲む のむ nomu/.test(r[0] || '') && /飲みます is the polite form/.test(r[0] || ''), r[0]);
  await shot('l07-polite');
  await typeQ('yomimasu');
  const r2 = await results();
  ok('読む says that the starter word 読みます is already there', /^読む/.test(r2[0] || '') && /読みます is the polite form\. You already have it/.test(r2[0] || ''), r2[0]);
  await typeQ('to like');
  ok('"to like" gives 好き', /^好き/.test((await results())[0] || ''), (await results())[0]);
});

await step('Japanese in English letters (romaji)', async () => {
  await typeQ('inu');
  const r = await results();
  ok('"inu" gives 犬 first, with reading and meaning', /^犬 いぬ inu\s+dog/.test(r[0] || ''), r[0]);
  await shot('l05-romaji');
  await typeQ('arigatou');
  const r2 = await results();
  ok('"arigatou" gives ありがとう', /^ありがとう/.test(r2[0] || ''), r2[0]);
  await typeQ('gakkō');
  ok('"gakkō" with a long-vowel mark gives 学校', /^学校 がっこう/.test((await results())[0] || ''));
  await typeQ('konnichiwa');
  const r3 = await results();
  ok('"konnichiwa" gives こんにちは, which is already a built-in word, so it shows "In notebook"', /^こんにちは/.test(r3[0] || '') && /In notebook/.test(r3[0] || ''), r3[0]);
  await typeQ('tsukue');
  const r4 = await results();
  ok('"tsukue" gives 机 (desk)', /^机 つくえ tsukue\s+desk/.test(r4[0] || ''), r4[0]);
  await page.evaluate(() => document.querySelector('[data-result] button[name=add-result]').click()); await sleep(600);
  const w = (await allOf('words')).find((x) => x.text === '机');
  ok('adding it from romaji saves the word with its reading and meaning', !!w && w.reading === 'つくえ' && w.meaning === 'desk' && w.source === 'user', JSON.stringify(w));
});

await step('adding a list of words at once', async () => {
  await page.click('button[name=list-mode]'); await sleep(300);
  await page.type('textarea[name=word-list]', 'rain\nyama\ntsukue\nqzxqzx');
  await page.click('button[name=look-up-list]'); await sleep(500);
  const rows = await page.$$eval('[data-list-row]', (r) => r.map((x) => x.textContent.replace(/\s+/g, ' ').trim()));
  ok('every line of the list gets its best match', rows.length === 4 && /雨/.test(rows[0]) && /山/.test(rows[1]) && /already in your notebook/.test(rows[2]) && /No match/.test(rows[3]), rows.join(' | '));
  const addLabel = await page.$eval('button[name=add-list]', (b) => b.textContent);
  ok('the word already in the notebook (机) is not ticked again', /Add 2 words/.test(addLabel), addLabel);
  await shot('l05-list');
  await page.click('button[name=add-list]'); await sleep(700);
  const ws = await allOf('words');
  ok('adding the list saves the ticked words', ws.some((x) => x.text === '雨' && x.source === 'user') && ws.some((x) => x.text === '山' && x.source === 'user'), ws.filter((x) => x.source === 'user').map((x) => x.text).join(','));
  await sleep(1500);
  const ame = (await allOf('words')).find((x) => x.text === '雨');
  ok('a word you add gets a real example sentence by itself', !!ame && ame.examples.length > 0 && ame.examples[0].ja.includes('雨') && !!ame.examples[0].en, JSON.stringify(ame?.examples));
  await page.click('.seg-toggle button:not([name=list-mode])'); await sleep(300);
});

await step('no match and the by-hand fallback', async () => {
  await typeQ('qzxqzx');
  ok('it says there is no match', /No match for/.test(await txt()));
  await shot('l04-nomatch');
  await click('Add it by hand'); await sleep(500);
  ok('"Add it by hand" opens the old form', /Add word/.test(await txt()));
});

await step('the dictionary works offline', async () => {
  await page.reload({ waitUntil: 'networkidle0' }); await sleep(2500); // let the service worker finish precaching
  await page.setOfflineMode(true);
  await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}); await page.waitForSelector('.tabbar', { timeout: 15000 }); await sleep(500);
  await tab('Notebook'); await page.click('.tab-add'); await page.waitForSelector('input[name=english]'); await sleep(400);
  await typeQ('dog');
  const r = await results();
  ok('offline: "dog" gives 犬', /^犬 いぬ inu/.test(r[0] || ''), r[0]);
  await page.setOfflineMode(false);
});

await step('own words first, and "Learn these now"', async () => {
  await click('Done'); await sleep(300); await tab('Today');
  ok('the next word lesson on Today is made of the words added, not the starter list', await page.evaluate(() => { const r = document.querySelector('[data-plan=wl]').textContent; return /My words/.test(r) && /猫/.test(r) && /食べる/.test(r); }), await page.evaluate(() => document.querySelector('[data-plan=wl]').textContent));
  await shot('l06-today-own-first');
  await tab('Words'); await sleep(200);
  ok('My words is the first unit', await page.evaluate(() => /My words/.test(document.querySelector('.wpath .unit').textContent)));
  await shot('l07-path-own-first');
  await tab('Practise'); await page.click('button[name=choose-topics]'); await sleep(400);
  ok('My words is the first topic to practise', await page.evaluate(() => /^My words\s*5$/.test(document.querySelectorAll('.sheet .chip')[1].textContent)), await page.evaluate(() => document.querySelector('.sheet .chips').textContent));
  await click('My words', '.sheet .chip'); await sleep(200); await click('Done', '.sheet button'); await sleep(400);
  ok('Practise can be limited to my own words', /My words\s+5 words/.test(await txt()));
  await tab('Notebook'); await page.click('.tab-add'); await page.waitForSelector('input[name=english]'); await sleep(300);
  ok('nothing to learn before something is added', !(await page.$('[name=learn-now]')));
  await page.click('button[name=list-mode]'); await sleep(200);
  await page.type('textarea[name=word-list]', 'dog\nmoon'); await page.click('button[name=look-up-list]'); await sleep(500); await page.click('button[name=add-list]'); await sleep(700);
  ok('after adding two words: "Learn these 2 now"', /Learn these 2 now/.test(await txt()));
  await shot('l08-learn-now');
  await page.click('[name=learn-now]'); await sleep(600);
  const t = await txt();
  ok('it opens a lesson with exactly those words', /Just added/.test(t) && /Got it/.test(t) && /犬/.test(t) && /1 of 4/.test(t), t.slice(0, 200));
  await shot('l09-new-words-lesson');
  await click('Got it'); await sleep(500);
  ok('the card is followed by a quick check', /Quick check/.test(await txt()));
  await page.evaluate(() => document.querySelector('.overlay button[aria-label="End session"]').click()); await sleep(400);
  ok('leaving goes back to the app, without the add sheet', !(await page.$('.sheet')) && !(await page.$('.overlay')));
});

ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(log.join('\n')); if (log.some((l) => l.startsWith('FAIL'))) process.exitCode = 1;
await b.close(); srv.close();
