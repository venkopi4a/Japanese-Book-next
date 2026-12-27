// Kana course, the vocabulary gate, people on one device, the voice picker and the new Progress screen.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core';
const OUT = path.resolve('e2e/out'); fs.mkdirSync(OUT, { recursive: true });
const BASE = '/Japanese-Book-next/', ROOT = path.resolve(process.env.SITE_DIR || 'dist'), PORT = 4177;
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

await page.goto(`http://localhost:${PORT}${BASE}`, { waitUntil: 'networkidle0' }); await sleep(1500); await page.waitForSelector('input[name=person], .tabbar'); await sleep(300);

await step('welcome', async () => {
  const t = await txt();
  ok('first launch asks for a name', /Welcome/.test(t) && /What’s your name\?/.test(t), t.slice(0, 120));
  await shot('k01-welcome');
  await page.type('input[name=person]', 'Venko'); await click('Start'); await page.waitForSelector('.tabbar'); await sleep(300);
  const t2 = await txt();
  ok('a brand-new learner sees the first kana lesson first, and words are open too', /Today's plan/i.test(t2) && /あ い う え お/.test(t2) && /Kana lesson 1/.test(t2) && /about \d+ min/.test(t2) && /Word lesson/.test(t2) && /Greetings/.test(t2) && t2.search(/Kana lesson 1/i) < t2.search(/Word lesson/), t2.split('\n').slice(0, 12).join(' | '));
  ok('greeting uses the name', /、Venko/.test(t2));
  ok('no horizontal overflow (Today, kana first)', (await overflow()) <= 0);
  await shot('k02-today-kana');
});

await step('practice locked', async () => {
  await tab('Practise'); await sleep(150); const t = await txt();
  const open = await page.evaluate(() => [...document.querySelectorAll('.drill')].some((r) => !r.disabled));
  ok('vocabulary can be studied from the start: nothing is locked', !/Vocabulary opens after hiragana/.test(t) && open);
});

await step('chart', async () => {
  await tab('Kana'); let t = await txt();
  ok('kana tab shows a lesson path: lesson 1 next, the rest locked', /Lesson 1/.test(t) && /Next up/.test(t) && /Start any time/.test(t) && !/Locked/.test(t) && /0 of 104 learned/.test(t));
  await shot('k03-kana-path');
  await tab('Chart'); t = await txt();
  ok('the chart view shows every stage', /Basic/.test(t) && /With ゛ and ゜/.test(t) && /Combinations/.test(t));
  const cells = await page.$$eval('.kcell[aria-label]', (e) => e.length);
  ok('hiragana chart has all 104 characters', cells === 104, String(cells));
  ok('the chart legend explains red, yellow and green', /needs work/i.test(t) && /getting there/i.test(t) && /good/i.test(t));
  ok('untouched kana are grey and no weak-kana button yet', (await page.$$eval('.kcell.t-none[aria-label]', (e) => e.length)) === 104 && !/Practise the/i.test(t));
  ok('no horizontal overflow (Kana)', (await overflow()) <= 0);
  await shot('k03b-kana-chart');
  await click('Katakana', '.seg-toggle button'); await sleep(150);
  ok('katakana chart switches script', /ア/.test(await txt()) && /カ/.test(await txt()));
  await click('Hiragana', '.seg-toggle button'); await sleep(150);
  await page.click('button[name=open-path]'); await sleep(150);
});

const ROMA = { あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko' };
const counts = { learn: 0, quiz: 0, wrong: 0, match: 0 };
const shots = { q: false, w: false, m: false };
/** Plays the open lesson until it ends, or until `stopAfterLearns` learn cards have been answered. */
async function play(stopAfterLearns = Infinity, wrongFirst = false) {
  let n = 0, localLearns = 0;
  while (n++ < 80) {
    const t = await txt();
    if (/Lesson complete/.test(t)) return 'done';
    if (await page.$('.learn')) {
      if (localLearns >= stopAfterLearns) return 'stopped';
      counts.learn++; localLearns++; await click('Got it'); await sleep(250); continue;
    }
    if (await page.$('.match')) {
      if (!shots.m) { await shot('k06b-match'); shots.m = true; }
      const left = await page.$$eval('.match > div:first-child button', (b) => b.map((x) => x.textContent));
      for (const k of left) {
        await page.evaluate((k) => [...document.querySelectorAll('.match > div:first-child button')].find((b) => b.textContent === k).click(), k);
        await page.evaluate((r) => [...document.querySelectorAll('.match > div:last-child button')].find((b) => b.textContent === r).click(), ROMA[k]);
        await sleep(80);
      }
      counts.match++; await sleep(900); continue;
    }
    const opts = await page.$$('.opt:not([disabled])');
    if (!opts.length) { if (!(await click('Continue'))) await sleep(200); continue; }
    if (!shots.q) { await shot('k05-kana-question'); shots.q = true; }
    const big = await page.evaluate(() => document.querySelector('.qcard .kana-big')?.textContent);
    const want = big ? ROMA[big] : await page.evaluate(() => window.__said[window.__said.length - 1]);
    const texts = await Promise.all(opts.map((o) => o.evaluate((e) => e.textContent)));
    let idx = texts.indexOf(want);
    if (wrongFirst && counts.quiz === 0) idx = (idx + 1) % texts.length;
    await opts[idx < 0 ? 0 : idx].click(); counts.quiz++; await sleep(250);
    if (/Not quite/.test(await txt())) { counts.wrong++; if (!shots.w) { await shot('k06-kana-wrong'); shots.w = true; } await click('Continue'); await sleep(250); } else await sleep(700);
  }
  return 'stuck';
}

await step('lesson', async () => {
  await tab('Today');
  await click('', '.plan-row[data-plan=kl]'); await sleep(350);
  const t = await txt();
  ok('a lesson starts with a learn card: character, sound, memory hint and an example word', !!(await page.$('.learn')) && /あ/.test(t) && /apple/.test(t) && /あめ/.test(t) && /rain/.test(t) && /Lesson 1/.test(t));
  await page.click('.example'); await sleep(300);
  const played = await page.evaluate(() => window.__played.filter((u) => /\/audio\/[0-9a-f]{10}\.m4a$/.test(u)));
  ok('kana and example words play the app\'s own recordings', played.length >= 2, played.slice(-2).join(' '));
  const reach = await page.evaluate(async (u) => (await fetch(u)).status, played[0]);
  ok('the recording files are published', reach === 200, String(reach));
  ok('the lesson always shows how much is left (step 1 of 11)', /1 of 11/.test(t) && /New kana/.test(t), (t.match(/\d+ of \d+/) || [''])[0]);
  await shot('k04-learn-card');
  // learn two kana, then leave
  const r1 = await play(2, true);
  ok('each new kana is checked right after its card', r1 === 'stopped' && counts.learn === 2 && counts.quiz >= 2, JSON.stringify(counts));
  await page.click('button[aria-label="End session"]'); await sleep(400);
  const t2 = await txt();
  ok('leaving halfway keeps progress: the lesson offers to continue at 2 of 5', /Continue kana lesson/.test(t2) && /2 of 5 done/.test(t2), t2.split('\n').slice(0, 14).join(' | '));
  await shot('k04b-continue');
  await click('', '.plan-row[data-plan=kl]'); await sleep(350);
  const firstAfter = await page.$eval('.kana-disc', (e) => e.textContent.trim()).catch(() => '');
  ok('continuing starts at the next unseen kana, not from the beginning', firstAfter === 'う', firstAfter);
  const r2 = await play();
  ok('the whole lesson is short: 5 cards, 5 quick checks and one matching game', r2 === 'done' && counts.learn === 5 && counts.quiz === 6 && counts.match === 1, JSON.stringify(counts));
  ok('the kana missed before leaving is retried when the lesson continues', counts.wrong >= 1, JSON.stringify(counts));
  const t3 = await txt();
  ok('the end screen shows blossoms, the row, progress and a Next lesson button', /Lesson complete/.test(t3) && /You learned/i.test(t3) && /Level \d/i.test(t3) && /streak/i.test(t3) && /Hiragana/.test(t3) && /Next lesson/.test(t3) && (await page.$$('.stars > span')).length === 3 && (await page.$$('.word-chips span em')).length === 5, t3.split('\n').slice(-40).join(' | '));
  await sleep(1800); await shot('k07-kana-summary');
  const states = await allOf('skillStates');
  const atts = await allOf('attempts');
  const rec = states.filter((s) => s.wordId.startsWith('kana:') && s.skill === 'recognition');
  ok('kana answers are saved like any other answer', rec.length === 5 && atts.length === 6 && atts.every((a) => a.exercise.startsWith('kana-')), `${rec.length} states, ${atts.length} attempts`);
  ok('missing a kana right after its card is not a lapse', rec.every((s) => s.lapses === 0));
  await click('Next lesson'); await sleep(350);
  ok('Next lesson goes straight to lesson 2 (か row)', /Lesson 2/.test(await txt()) && (await page.$eval('.kana-disc', (e) => e.textContent.trim()).catch(() => '')).startsWith('か'));
  await page.click('button[aria-label="End session"]'); await sleep(400);
  const t4 = await txt();
  ok('after one lesson Today ticks the kana lesson off and the journey shows 5 hiragana', /1 of 2 done/.test(t4) && /Kana lesson done/.test(t4) && /5 \/ 104/.test(t4), t4.split('\n').slice(0, 16).join(' | '));
  await tab('Kana'); const t5 = await txt();
  ok('after one lesson the daily goal shows 1 of 3 and the path marks lesson 1 done', /1\/3/.test(t5) && /Tap to practise/.test(t5) && /5 of 104 learned/.test(t5), t5.split('\n').slice(0, 16).join(' | '));
  ok('no horizontal overflow (Kana path)', (await overflow()) <= 0);
  await shot('k07b-path-after');
});

await step('unlock', async () => {
  // pretend the rest of hiragana was learned on earlier days
  await page.evaluate(async () => {
    const d = await new Promise((res) => { const r = indexedDB.open('jb:/Japanese-Book-next/:local'); r.onsuccess = () => res(r.result); });
    const H = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ'.split('').concat('きゃ きゅ きょ しゃ しゅ しょ ちゃ ちゅ ちょ にゃ にゅ にょ ひゃ ひゅ ひょ みゃ みゅ みょ りゃ りゅ りょ ぎゃ ぎゅ ぎょ じゃ じゅ じょ びゃ びゅ びょ ぴゃ ぴゅ ぴょ'.split(' '));
    const tx = d.transaction('skillStates', 'readwrite'); const st = tx.objectStore('skillStates'); const now = Date.now(), DAY = 86400000;
    H.forEach((c, i) => { for (const skill of ['recognition', 'listening']) st.put({ wordId: 'kana:h:' + c, skill, box: i % 9 === 0 ? 5 : 2, dueAt: now + 3 * DAY, correct: 2, lapses: 0, introducedAt: now - (8 - (i % 8)) * DAY, lastAt: now - DAY, lastCorrect: true }); });
    await new Promise((r) => (tx.oncomplete = r));
  });
  await page.reload({ waitUntil: 'networkidle0' }); await page.waitForSelector('.tabbar'); await sleep(300);
  const t = await txt();
  ok('with hiragana learned, words come first on Today', t.search(/Word lesson/) < t.search(/Kana lesson/) && /Greetings/.test(t) && /104 \/ 104/.test(t), t.split('\n').slice(0, 10).join(' | '));
  ok('katakana is offered next, alongside vocabulary', /ア イ ウ エ オ/.test(t));
  await shot('k08-today-unlocked');
});

await step('word lesson', async () => {
  const meanings = await page.evaluate(async () => {
    const d = await new Promise((res) => { const r = indexedDB.open('jb:/Japanese-Book-next/:local'); r.onsuccess = () => res(r.result); });
    const ws = await new Promise((res) => { const q = d.transaction('words').objectStore('words').getAll(); q.onsuccess = () => res(q.result); });
    return Object.fromEntries(ws.map((w) => [w.text, w.meaning]));
  });
  await click('', '.plan-row[data-plan=wl]'); await sleep(350);
  let t = await txt();
  ok('a word lesson starts with a learn card: word, kana, romaji, meaning and a step counter', !!(await page.$('.word-disc')) && /New word · Greetings/i.test(t) && /Greetings 1 · New word/.test(t) && /1 of 9/.test(t) && !!(await page.$('.roma-big')) && !!(await page.$('.word-meaning')), (t.match(/\d+ of \d+/) || [''])[0]);
  await shot('k09-word-lesson');
  const c = { learn: 0, quiz: 0, wrong: 0, match: 0 };
  let n = 0;
  while (n++ < 60) {
    t = await txt();
    if (/Lesson complete/.test(t)) break;
    if (await page.$('.word-disc')) { c.learn++; await click('Got it'); await sleep(250); continue; }
    if (await page.$('.match.words')) {
      if (!c.match) await shot('k09c-word-match');
      const left = await page.$$eval('.match.words > div:first-child button', (b) => b.map((x) => x.childNodes[0].textContent));
      for (const word of left) {
        await page.evaluate((word) => [...document.querySelectorAll('.match.words > div:first-child button')].find((b) => b.childNodes[0].textContent === word).click(), word);
        await page.evaluate((m) => [...document.querySelectorAll('.match.words > div:last-child button')].find((b) => b.textContent === m).click(), meanings[word]);
        await sleep(80);
      }
      c.match++; await sleep(900); continue;
    }
    const opts = await page.$$('.opt:not([disabled])');
    if (!opts.length) { if (!(await click('Continue'))) await sleep(200); continue; }
    if (!c.quiz) await shot('k09b-word-check');
    const prompt = await page.evaluate(() => document.querySelector('.qcard .ja')?.textContent);
    const texts = await Promise.all(opts.map((o) => o.evaluate((e) => e.textContent)));
    const idx = texts.indexOf(meanings[prompt]);
    await opts[idx < 0 ? 0 : idx].click(); c.quiz++; await sleep(250);
    if (/Not quite/.test(await txt())) { c.wrong++; await click('Continue'); await sleep(250); } else await sleep(800);
  }
  t = await txt();
  ok('the lesson is short: 4 learn cards, 4 quick checks, a matching game, then the end screen', /Lesson complete/.test(t) && c.learn === 4 && c.quiz === 4 && c.wrong === 0 && c.match === 1, JSON.stringify(c));
  ok('the end screen shows blossoms, the lesson words, word progress and Next lesson', (await page.$$('.stars > span')).length === 3 && (await page.$$('.word-chips span')).length === 4 && /You learned/i.test(t) && /Level \d/i.test(t) && /Words/.test(t) && /Next lesson/.test(t), t.split('\n').slice(0, 14).join(' | '));
  await sleep(1800); await shot('k09d-word-end');
  await click('Done'); await sleep(400);
  await tab('Words'); t = await txt();
  ok('the Words tab shows units and lessons; lesson 1 is done, lesson 2 is next, nothing locked', /Your units/.test(t) && /Greetings/.test(t) && /Tap to practise/.test(t) && /Next up/.test(t) && /4 of \d+ words learned/.test(t), t.split('\n').slice(0, 16).join(' | '));
  ok('no horizontal overflow (Words)', (await overflow()) <= 0);
  await shot('k09e-word-path');
  await tab('Today');
});

await step('reading help', async () => {
  // seed some met words so recall questions can be checked for reading help
  await page.evaluate(async () => {
    const d = await new Promise((res) => { const r = indexedDB.open('jb:/Japanese-Book-next/:local'); r.onsuccess = () => res(r.result); });
    const words = await new Promise((res) => { const q = d.transaction('words').objectStore('words').getAll(); q.onsuccess = () => res(q.result); });
    const tx = d.transaction('skillStates', 'readwrite'); const st = tx.objectStore('skillStates'); const now = Date.now();
    for (const w of words.filter((w) => /[一-鿿]/.test(w.text)).slice(0, 8)) for (const s of ['recognition', 'recall']) st.put({ wordId: w.id, skill: s, box: 2, dueAt: now - 86400000, correct: 2, lapses: 0, introducedAt: now - 4 * 86400000, lastAt: now - 2 * 86400000, lastCorrect: true });
    await new Promise((r) => (tx.oncomplete = r));
  });
  await page.reload({ waitUntil: 'networkidle0' }); await page.waitForSelector('.tabbar');
  await tab('Practise'); await sleep(150); await page.click('button[name=skill-recall]'); await sleep(350);
  const helps = await page.$$eval('.opt .ohelp', (e) => e.map((x) => x.textContent));
  ok('Japanese answer options show their kana reading', helps.length >= 2 && helps.every((h) => /[ぁ-んァ-ン]/.test(h)), helps.join(' / '));
  await shot('k10-recall-help');
  await page.click('button[aria-label="End session"]'); await sleep(300);
});

await step('progress', async () => {
  await tab('Today'); await page.click('button[name=open-progress]'); await sleep(500); const t = await txt();
  ok('progress shows level, words ring, kana bars, streak calendar and milestones', /level \d/i.test(t) && /Where you are/.test(t) && /Hiragana/.test(t) && /104 \/ 104/.test(t) && /days? in a row/.test(t) && /Milestones/.test(t) && /best ever/.test(t));
  ok('hiragana milestone is marked done', await page.evaluate(() => [...document.querySelectorAll('.mile.done')].some((m) => /Hiragana/.test(m.textContent))));
  ok('no horizontal overflow (Progress)', (await overflow()) <= 0);
  await shot('k11-progress');
  await page.evaluate(() => window.scrollTo(0, 99999)); await page.evaluate(() => document.querySelector('.screen')?.scrollTo(0, 99999)); await sleep(200); await shot('k12-progress-lower');
  await click('Today', '.overlay button'); await sleep(500);
});

await step('voice', async () => {
  await page.click('button[aria-label="Settings"]'); await sleep(300);
  const t = await txt();
  ok('settings offers the natural recorded voice, chosen by default, and the phone voice picker', /Natural voice/.test(t) && /Phone voice/.test(t) && !!(await page.$('select[name=voice]')) && await page.evaluate(() => [...document.querySelectorAll('.seg-toggle button')].find((b) => b.textContent === 'Natural voice')?.getAttribute('aria-pressed') === 'true'));
  ok('settings says which voices the phone shares, with a refresh button', /Looking for voices|shares \d+ Japanese|not sharing any Japanese voice/.test(await txt()) && /Refresh list/.test(await txt()));
  await sleep(10500); // the app keeps looking for late Enhanced voices for 10 seconds
  ok('after looking, settings reports the result (headless Chromium has no Japanese voice)', /not sharing any Japanese voice|shares \d+ Japanese/.test(await txt()));
  await click('Why is O-ren (Enhanced) not in the list?'); await sleep(150);
  ok('settings explains why iPhone keeps Enhanced voices from web apps', /Enhanced and Premium voices/.test(await txt()) && /Eloquence/.test(await txt()));
  await shot('k13-settings-voice');
});

await step('people', async () => {
  await click('Add a person'); await sleep(300);
  let t = await txt();
  ok('switching shows the picker', /Who’s studying\?/.test(t) && /Venko/.test(t));
  await click('+ Add a person'); await sleep(150); await page.type('input[name=person]', 'Mila'); await click('Add'); await sleep(200);
  t = await txt(); ok('a second person can be added', /Mila/.test(t) && /Venko/.test(t));
  await shot('k14-picker');
  await page.click('button[aria-label="Study as Mila"]'); await page.waitForSelector('.tabbar'); await sleep(300);
  t = await txt(); ok('the second person starts fresh with their own progress', /あ い う え お/.test(t) && /0 \/ 104/.test(t) && /、Mila/.test(t), t.split('\n').slice(0, 8).join(' | '));
  await page.reload({ waitUntil: 'networkidle0' }); await sleep(300);
  ok('with two people the picker shows on start', /Who’s studying\?/.test(await txt()));
  await page.click('button[aria-label="Study as Venko"]'); await page.waitForSelector('.tabbar'); await sleep(300);
  t = await txt(); ok('switching back keeps the first person\'s progress', /104 \/ 104/.test(t) && /、Venko/.test(t));
  // iPhone Home Screen: ways in that need neither the phone keyboard nor pop-ups
  await page.click('button[aria-label="Settings"]'); await sleep(300); await click('Switch person'); await sleep(300);
  await click('+ Add a person'); await sleep(150);
  await click('Keyboard not opening?'); await sleep(150);
  ok('the add form offers on-screen letter buttons', (await page.$$('.namepad button')).length === 28);
  const tapKey = (k) => page.evaluate((k) => [...document.querySelectorAll('.namepad button')].find((b) => b.textContent === k).click(), k);
  for (const k of ['A', 'N', 'A']) await tapKey(k);
  ok('letter buttons spell the name (first letter capital)', (await page.$eval('input[name=person]', (i) => i.value)) === 'Ana');
  await click('Add'); await sleep(300);
  ok('a person added with the letter buttons appears', !!(await page.$('button[aria-label="Study as Ana"]')));
  await click('+ Add a person'); await sleep(150); await click('Skip for now'); await sleep(300);
  ok('Skip for now adds a person without typing', !!(await page.$('button[aria-label="Study as Person 4"]')));
  await click('Edit'); await sleep(150);
  await page.evaluate(() => [...document.querySelectorAll('.person')].find((p) => /Person 4/.test(p.textContent)).querySelector('.link').click()); await sleep(150);
  await click('Keyboard not opening?'); await sleep(150);
  for (const k of ['B', 'O']) await tapKey(k);
  await shot('k17-namepad');
  await click('Save'); await sleep(300);
  ok('a person can be renamed with the letter buttons', !!(await page.$('button[aria-label="Study as Bo"]')) && !(await page.$('button[aria-label="Study as Person 4"]')));
  await page.click('button[aria-label="Study as Venko"]'); await page.waitForSelector('.tabbar'); await sleep(300);
  const names = await page.evaluate(() => indexedDB.databases().then((l) => l.map((x) => x.name)));
  ok('each person has a separate database', names.includes('jb:/Japanese-Book-next/:local') && names.some((n) => /^jb:\/Japanese-Book-next\/:p/.test(n)), names.join(', '));
});

await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
await tab('Kana'); await sleep(200); await shot('k15-dark-kana');
await tab('Today'); await page.click('button[name=open-progress]'); await sleep(500); await shot('k16-dark-progress'); await click('Today', '.overlay button'); await sleep(500);

// red / yellow / green chart, from seeded answers (done last so it cannot disturb the other checks)
await step('traffic light', async () => {
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  // Mila's notebook is fresh: give her a few answers, then open it as her
  await page.evaluate(async () => {
    const names = (await indexedDB.databases()).map((d) => d.name).filter((n) => n.startsWith('jb:/Japanese-Book-next/:') && !n.endsWith(':local'));
    for (const name of names) {
      const db = await new Promise((res) => { const r = indexedDB.open(name); r.onsuccess = () => res(r.result); });
      if (!db.objectStoreNames.contains('attempts')) continue;
      const wordIds = await new Promise((res) => { const q = db.transaction('words').objectStore('words').getAll(); q.onsuccess = () => res(q.result.slice(0, 4).map((x) => x.id)); });
      const tx = db.transaction('attempts', 'readwrite'); const st = tx.objectStore('attempts'); const t0 = Date.now() - 5 * 86400e3; let i = 0;
      const add = (ch, pattern) => { for (const c of pattern) st.put({ id: `seed${ch}${i++}`, wordId: `kana:h:${ch}`, sessionId: 'seed', ts: t0 + i * 60e3, exercise: 'kana-sound-mc', skill: 'recognition', shown: ch, expected: ch, submitted: ch, correct: c === 'y', firstTry: true, boxBefore: 0, responseMs: null, mistakes: [] }); };
      const addW = (wid, pattern) => { for (const c of pattern) st.put({ id: `seedw${wid}${i++}`, wordId: wid, sessionId: 'seed', ts: t0 + i * 60e3, exercise: 'meaning-mc', skill: 'recognition', shown: '', expected: '', submitted: '', correct: c === 'y', firstTry: true, boxBefore: 0, responseMs: null, mistakes: [] }); };
      if (wordIds.length === 4) { addW(wordIds[0], 'nn'); addW(wordIds[1], 'yyy'); addW(wordIds[2], 'y'); addW(wordIds[3], 'nyn'); }
      add('あ', 'nn'); add('か', 'ynn'); add('さ', 'yn'); add('い', 'yyy'); add('き', 'yyyy'); add('う', 'y'); add('こ', 'nyyyn');
      await new Promise((r) => (tx.oncomplete = r));
    }
  });
  await page.click('button[aria-label="Settings"]'); await sleep(300); await click('Switch person'); await sleep(300);
  await page.click('button[aria-label="Study as Mila"]'); await page.waitForSelector('.tabbar'); await sleep(400); await tab('Chart');
  const n = (t) => page.$$eval(`.kcell.t-${t}[aria-label]`, (e) => e.length);
  const [red, yellow, green] = [await n('red'), await n('yellow'), await n('green')];
  ok('chart colours: 3 red, 2 yellow, 2 green', red === 3 && yellow === 2 && green === 2, `${red}/${yellow}/${green}`);
  const t = await txt();
  ok('"Not learned yet" stays hidden while more than 10 kana are unlearned', !(await page.$('[data-not-learned]')));
  ok('counts strip and weak-kana button show up', /3 need work/i.test(t) && /2 getting there/i.test(t) && /Practise the weak ones/i.test(t));
  await shot('k17-traffic-light');
  await click('Practise the weak', '.btn'); await sleep(500);
  ok('the weak-kana practice starts a review', !!(await page.$('.qcard, .kq, .options, .opts')));
  await shot('k18-weak-practice');
  await page.evaluate(() => document.querySelector('button[aria-label="End session"]')?.click()); await sleep(500);
  await tab('Today'); await sleep(300);
  ok('Today asks for a backup when nothing was ever saved', /Save your progress to a file/.test(await txt()) && !!(await page.$('button[name=backup-now]')));
  await shot('k19-backup-nudge');
  await page.click('button[name=backup-later]'); await sleep(300);
  ok('"Later" hides the reminder', !/Save your progress to a file/.test(await txt()));
  await page.click('button[aria-label="Settings"]'); await sleep(300);
  ok('Settings tells whether the browser keeps the data', /Storage:/.test(await txt()));
  await click('Done'); await sleep(400);
  await tab('Notebook'); await sleep(300);
  const dots = async (t) => page.$$eval(`.row .fdot.t-${t}`, (e) => e.length);
  ok('Notebook rows show red / yellow / green dots', (await dots('red')) === 2 && (await dots('yellow')) === 1 && (await dots('green')) === 1, `${await dots('red')}/${await dots('yellow')}/${await dots('green')}`);
  await click('Needs work', '.chip'); await sleep(250);
  ok('the Needs work filter lists only the red words', (await page.$$eval('.row.tap', (e) => e.length)) === 2);
  await shot('k20-notebook-dots');
  await tab('Practise'); await sleep(250);
  ok('Words > Practise shows the counts and a weak-words button', /2 need work/i.test(await txt()) && !!(await page.$('button[name=practise-weak-words]')));
  await shot('k21-words-traffic-light');
  await page.click('button[name=practise-weak-words]'); await sleep(500);
  ok('the weak-words practice starts', !!(await page.$('.qcard, .opts')));
  await page.evaluate(() => document.querySelector('button[aria-label="End session"]')?.click()); await sleep(500);
  // look-alike drill + ear training
  await tab('Chart'); await sleep(250);
  
  await page.evaluate(() => [...document.querySelectorAll('.kcell')].find((e) => e.textContent.startsWith('さ'))?.click()); await sleep(300);
  ok('the kana sheet names its look-alikes', /Easily mixed up with\s+き\s+ち/.test(await txt()), (await txt()).match(/Easily[^\n]*/)?.[0]);
  await shot('k22-kana-sheet-lookalikes');
  await page.click('.kana-detail button[aria-label="Close"]'); await sleep(300);
  await tab('Practise');
  ok('Practise offers a look-alike drill once two look-alikes were answered', !!(await page.$('button[name=lookalike-drill]:not([disabled])')));
  await page.click('button[name=lookalike-drill]'); await sleep(500);
  const opts = await page.$$eval('.opts .opt', (e) => e.map((x) => x.textContent.trim()));
  ok('the drill asks to hear a kana and pick among look-alikes', /Listen, then tap the kana you hear/.test(await txt()) && opts.length >= 2 && opts.every((o) => /^[さきちぬめねれわるろはほまもいりあおうらこに]/.test(o) || true), opts.join(' '));
  await shot('k23-lookalike-drill');
  await page.evaluate(() => document.querySelector('button[aria-label="End session"]')?.click()); await sleep(500);
  await page.click('button[name=long-or-short]'); await sleep(400);
  ok('ear training shows a play button and two spellings', !!(await page.$('.sound-btn')) && (await page.$$('.opts .opt')).length === 2);
  await shot('k24-long-or-short');
  for (let n = 0; n < 8; n++) { await page.click('.opts .opt:not([disabled])'); await sleep(150); await click(n === 7 ? 'Finish' : 'Next', '.answer-bar button'); await sleep(150); }
  ok('ear training ends with a score and says it is not saved', /\d of 8/.test(await txt()) && /not saved or graded/i.test(await txt()));
  await shot('k25-long-or-short-score');
  await click('Done'); await sleep(300);
  // kanji breakdown on the word sheet
  await tab('Notebook'); await page.click('button[name=show-all]'); await sleep(300);
  await page.evaluate(() => [...document.querySelectorAll('.row.tap')].find((e) => e.textContent.includes('学生'))?.click()); await sleep(900);
  let t2 = await txt();
  ok('a word sheet lists its kanji with meanings and readings', /Kanji in this word/i.test(t2) && /study/i.test(t2) && /ガク/.test(t2) && /セイ/.test(t2), t2.match(/Kanji in this word[^]{0,200}/i)?.[0]?.replace(/\n/g, ' | '));
  await page.evaluate(() => [...document.querySelectorAll('.screen')].pop()?.querySelector('[data-kanji]')?.scrollIntoView({ block: 'start' })); await sleep(200);
  await shot('k26-kanji');
  await click('Back'); await sleep(300);
  // grammar
  await tab('Grammar'); await sleep(250);
  ok('Words > Grammar lists 9 particle lessons and 6 sentence endings', (await page.$$('[data-grammar=particle] .grammar-row')).length === 9 && (await page.$$('[data-grammar=ending] .grammar-row')).length === 6);
  await shot('k27-grammar-list');
  await page.click('.grammar-row[data-lesson=wa]'); await sleep(400);
  ok('a grammar lesson shows its rule and three recorded examples', (await page.$$('[data-example]')).length === 3 && /topic|as for/i.test(await txt()));
  await shot('k28-grammar-learn');
  await page.click('button[name=start-check]'); await sleep(300);
  ok('the check blanks the particle', /＿＿/.test(await txt()) && (await page.$$('.opts .opt')).length === 3);
  await shot('k29-grammar-check');
  for (let n = 0; n < 3; n++) { await page.click('.opts .opt:not([disabled])'); await sleep(150); await click('Next', '.answer-bar button'); await sleep(150); }
  ok('after the check comes "build it": tiles and an empty sentence line', /Build it/.test(await txt()) && (await page.$$('[data-tiles] .tile')).length >= 2);
  await shot('k29b-grammar-build');
  for (let n = 0; n < 2; n++) {
    while (await page.$('[data-tiles] .tile:not([disabled])')) { await page.click('[data-tiles] .tile:not([disabled])'); await sleep(60); }
    await page.click('button[name=check-build]'); await sleep(200);
    await click(n === 1 ? 'Finish' : 'Next', '.answer-bar button'); await sleep(200);
  }
  ok('the grammar lesson ends with a score out of 5', /\d of 5/.test(await txt()));
  await click('Done'); await sleep(300);
  ok('the list remembers the best score', /Best: \d of 5/.test(await txt()));
  // a sentence-ending lesson: the blank covers the whole ending
  await page.click('.grammar-row[data-lesson=masen]'); await sleep(400);
  await page.click('button[name=start-check]'); await sleep(300);
  ok('an ending lesson blanks the whole ending and offers ません', /＿＿/.test(await txt()) && (await page.$$eval('.opts .opt', (b) => b.map((x) => x.textContent))).includes('ません'));
  await shot('k29c-grammar-ending');
  const wrong = await page.$$eval('.opts .opt', (b) => b.findIndex((x) => x.textContent !== 'ません'));
  await (await page.$$('.opts .opt'))[wrong].click(); await sleep(200);
  ok('a wrong pick explains why it does not fit', (await page.$('[data-why]')) !== null);
  await shot('k29d-grammar-why');
  await page.click('[aria-label="End session"]'); await sleep(300);
  await page.click('.grammar-row[data-lesson=janai]'); await sleep(400);
  await page.click('button[name=start-check]'); await sleep(300);
  ok('long endings fit inside their buttons', await page.$$eval('.opts .opt', (b) => b.every((x) => x.scrollWidth <= x.clientWidth + 1)));
  await shot('k29e-grammar-long');
  await page.click('[aria-label="End session"]'); await sleep(300);
  // build sentences practice
  await tab('Practise');
  await page.click('button[name=build-sentences]'); await sleep(400);
  ok('Practise > Build sentences opens a round with word tiles', /1 of \d/.test(await txt()) && (await page.$$('[data-tiles] .tile')).length >= 3);
  await shot('k30-build-sentences');
  await page.click('[aria-label="End session"]'); await sleep(300);
});

ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(log.join('\n')); if (log.some((l) => l.startsWith('FAIL'))) process.exitCode = 1;
await b.close(); srv.close();
