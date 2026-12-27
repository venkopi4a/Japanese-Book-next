// Typing on a phone: the keyboard stays open between typed answers, nothing hides behind it, no field makes an iPhone zoom in,
// and an answer that is also right is not a miss. The keyboard itself is simulated: only a real iPhone has one.
import { BASE, SITE, click, db, launch, ok, phone, report, serve, shot, sleep, step, text } from './lib.mjs';
const PORT = 4188, KEYBOARD_TOP = 460; // iPhone 12 Pro with the Japanese keyboard and its row of suggestions
const srv = serve(PORT, { root: SITE }); const b = await launch(); const page = await phone(b);
await page.evaluateOnNewDocument(() => {
  const vv = Object.assign(new EventTarget(), { height: 844, offsetTop: 0, scale: 1 });
  Object.defineProperty(window, 'visualViewport', { get: () => vv });
  window.__keyboard = (height) => { vv.height = height; vv.dispatchEvent(new Event('resize')); };
});
const open = async () => { await page.goto(`http://localhost:${PORT}${BASE}`, { waitUntil: 'networkidle0' }); await page.waitForSelector('.tabbar'); await sleep(400); };
const keyboard = async (up) => { await page.evaluate((h) => window.__keyboard(h), up ? KEYBOARD_TOP : 844); await sleep(120); };
const box = (sel) => page.evaluate((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) } : null; }, sel);
const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName);
const saved = async () => (await db(page, ({ all }) => all('attempts'))).filter((a) => !a.id.startsWith('seed-'));
const small = () => page.evaluate(() => [...document.querySelectorAll('input:not([type=checkbox]):not([type=file]), select, textarea')].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.getAttribute('aria-label') ?? e.name ?? e.tagName));
await open();

// five due words: two asked by tapping, three missed in typing last time (so they are typed again now)
await db(page, async ({ all, put, clear }) => {
  const day = 86400000, now = Date.now(), proto = (await all('words'))[0];
  const own = (id, text, reading, meaning, kind) => ({ ...proto, id, text, reading, meaning, kind, topic: null, source: 'user', libraryId: null, accepted: [], examples: [], createdAt: now - 5 * day, updatedAt: now - 5 * day });
  const words = [own('ie', '家', 'いえ', 'house, home', 'noun'), own('taberu', '食べる', 'たべる', 'to eat', 'verb'), own('neko', '猫', 'ねこ', 'cat', 'noun'), own('uchi', 'うち', 'うち', 'house, home', 'noun'), own('inu', '犬', 'いぬ', 'dog', 'noun')];
  await clear('skillStates'); await clear('attempts'); await put('words', words);
  const typed = ['ie', 'taberu', 'neko'];
  await put('skillStates', words.flatMap((w) => (typed.includes(w.id) ? ['recognition', 'recall', 'spelling'] : ['recognition']).map((skill) => ({ wordId: w.id, skill, box: skill === 'recognition' && typed.includes(w.id) ? 2 : 1, dueAt: now - day, correct: 1, lapses: 0, introducedAt: now - 4 * day, lastAt: now - 2 * day, lastCorrect: skill !== 'spelling' }))));
  await put('attempts', words.map((w) => ({ id: `seed-${w.id}`, wordId: w.id, sessionId: 's', ts: now - 2 * day, exercise: 'x', skill: typed.includes(w.id) ? 'spelling' : 'recognition', shown: '', expected: w.text, submitted: '', correct: !typed.includes(w.id), firstTry: true, boxBefore: 0, responseMs: 900, mistakes: [], options: null, appVersion: 't', deviceId: 'd' })));
});
await open();

await step('typed questions come together, after the tapped ones', async () => {
  await page.evaluate(() => document.querySelector('[data-plan=wr]').click()); await sleep(500);
  const kinds = [];
  for (let i = 0; i < 2; i++) {
    kinds.push(!!(await page.$('.opt')));
    await page.evaluate(() => { const t = document.querySelector('.qcard .ja').textContent, m = { うち: 'house, home', 犬: 'dog' }[t]; [...document.querySelectorAll('.opt')].find((o) => o.textContent === m).click(); });
    await sleep(1100);
  }
  ok('the two tapped questions are first', kinds.every(Boolean) && !!(await page.$('input[aria-label="Your answer"]')));
});

const answer = 'input[aria-label="Your answer"]';
const typeIn = async (t) => { await page.type(answer, t); await sleep(80); };
const word = () => page.evaluate(() => document.querySelector('.qcard .en').textContent);
const RIGHT = { 'house, home': '家', 'to eat': '食べる', cat: '猫' };

await step('the question, the field and the button fit above the keyboard', async () => {
  await page.click(answer); await keyboard(true);
  await page.evaluate((s) => { document.querySelector(s).dataset.mark = 'first'; }, answer);
  const field = await box(answer), check = await box('.opts button[type=submit]'), card = await box('.qcard');
  ok('all three are visible', card.top >= 0 && field.bottom <= KEYBOARD_TOP && check.bottom <= KEYBOARD_TOP, JSON.stringify({ card, field, check }));
  await shot(page, 't01-typing');
});

await step('a wrong answer: keyboard stays, Next can be reached', async () => {
  await typeIn('ばなな'); await page.click('.opts button[type=submit]'); await sleep(350);
  const next = await page.evaluate(() => { const n = [...document.querySelectorAll('.foot .btn')].find((x) => x.textContent === 'Next')?.getBoundingClientRect(); return n && Math.round(n.bottom); });
  ok('Next is above the keyboard', !!next && next <= KEYBOARD_TOP, `bottom ${next}`);
  ok('the answer is in view', await page.evaluate((top) => { const f = document.querySelector('.feedback').getBoundingClientRect(), foot = document.querySelector('.foot').getBoundingClientRect(); return f.bottom <= foot.top + 1 && f.bottom <= top; }, KEYBOARD_TOP));
  ok('the field keeps the focus', (await focused()) === 'Your answer');
  await shot(page, 't02-wrong');
  await typeIn('x'); ok('typing now changes nothing', (await page.$eval(answer, (e) => e.value)) === 'ばなな');
  await click(page, 'Next', '.foot .btn'); await sleep(300);
  const st = await page.$eval(answer, (e) => [e.dataset.mark, e.value]);
  ok('the next question uses the same, empty field and still has the focus', st[0] === 'first' && st[1] === '' && (await focused()) === 'Your answer', st.join('|'));
});

await step('an answer that is also right is a hint, not a miss', async () => {
  let seen = { twin: false, polite: false };
  for (let i = 0; i < 6 && (await page.$(answer)); i++) {
    const w = await word(), before = (await saved()).length;
    const other = { 'house, home': 'うち', 'to eat': '食べます' }[w], second = /One more try/.test(await text(page));
    if (other && !seen[w === 'to eat' ? 'polite' : 'twin']) {
      await typeIn(other); await page.keyboard.press('Enter'); await sleep(250);
      const note = await page.evaluate(() => document.querySelector('.nudge')?.textContent ?? '');
      seen[w === 'to eat' ? 'polite' : 'twin'] = true;
      ok(`${other} for "${w}" gets a hint`, w === 'to eat' ? /dictionary form/.test(note) : /right too/.test(note), note);
      ok('nothing is recorded, the field is empty and ready', (await saved()).length === before && (await page.$eval(answer, (e) => e.value)) === '' && (await focused()) === 'Your answer');
      await shot(page, w === 'to eat' ? 't04-polite-hint' : 't03-twin-hint');
    }
    await typeIn(RIGHT[w]); await page.keyboard.press('Enter'); await sleep(200);
    const last = (await saved()).at(-1);
    if (other) ok(`${RIGHT[w]} is then right${second ? ' (second try)' : ''}`, (await saved()).length === before + 1 && /Lovely|Correct/.test(await text(page)));
    await page.keyboard.press('Enter'); await sleep(1000);
  }
  ok('both hints were tried', seen.twin && seen.polite, JSON.stringify(seen));
  ok('the session ends', /Session complete/.test(await text(page)));
  await keyboard(false);
  ok('the screen is full height again', !(await page.evaluate(() => document.documentElement.classList.contains('kb'))));
  await click(page, 'Done'); await sleep(400);
});

await step('looking words up with the keyboard open', async () => {
  await click(page, 'Notebook', '.tabbar button'); await sleep(200);
  ok('no small fields in the notebook', (await small()).length === 0, (await small()).join(', '));
  await click(page, 'Add'); await sleep(300);
  const first = await page.evaluate(() => document.querySelector('.sheet .btn').textContent);
  ok('looking up is the first way to add', /^Look up a word/.test(first), first);
  ok('the texts in the menu fit', await page.evaluate(() => [...document.querySelectorAll('.sheet .btn')].every((x) => x.scrollWidth <= x.clientWidth)));
  await shot(page, 't05-add-menu');
  await click(page, 'Look up a word'); await page.waitForSelector('input[name=english]'); await page.click('input[name=english]'); await keyboard(true);
  await page.type('input[name=english]', 'tabemasu'); await sleep(900);
  const sheet = await box('.sheet'), field = await box('input[name=english]');
  ok('the sheet ends where the keyboard starts', sheet.bottom <= KEYBOARD_TOP && field.top >= 0 && field.bottom < KEYBOARD_TOP, JSON.stringify({ sheet, field }));
  ok('the first match can be seen without scrolling', (await box('[data-result]')).bottom <= KEYBOARD_TOP);
  await shot(page, 't06-lookup-keyboard'); await keyboard(false);
  await page.click('[name=list-mode]'); await page.type('textarea[name=word-list]', 'water\nikimasu\nto like\nneko'); await page.click('[name=look-up-list]'); await sleep(900);
  ok('no small fields in the list', (await small()).length === 0 && (await page.$$('.list-row select')).length > 0, (await small()).join(', '));
  ok('the list does not stick out', (await page.evaluate(() => document.querySelector('.sheet').scrollWidth - document.querySelector('.sheet').clientWidth)) <= 0);
  await shot(page, 't07-list');
  await click(page, 'Done'); await sleep(200);
  await page.click('button[aria-label=Settings]').catch(async () => { await click(page, 'Today', '.tabbar button'); await sleep(200); await page.click('button[aria-label=Settings]'); }); await sleep(400);
  ok('no small fields in Settings', (await small()).length === 0, (await small()).join(', '));
});

ok('no errors on the page', page.errors.length === 0, page.errors.slice(0, 3).join(' | '));
report(); await b.close(); srv.close();
