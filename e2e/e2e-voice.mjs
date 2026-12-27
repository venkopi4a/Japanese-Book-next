// The voice pack: only the clips of the words in the notebook are fetched, in the background, and they play without internet.
import { BASE, SITE, click, db, launch, ok, phone, report, serve, shot, sleep, step, text } from './lib.mjs';
const PORT = 4193, state = { root: SITE, log: [] }, srv = serve(PORT, state), b = await launch(), page = await phone(b);
await page.evaluateOnNewDocument(() => { window.played = []; const p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.played.push(this.src); return p.call(this).catch(() => {}); }; });
const url = `http://localhost:${PORT}${BASE}`, open = async () => { await page.goto(url, { waitUntil: 'load' }); await page.waitForSelector('.tabbar'); await sleep(600); };
const clips = () => page.evaluate(async () => { const k = (await caches.keys()).find((n) => n.includes('voice')); return k ? (await (await caches.open(k)).keys()).map((r) => r.url.split('/').pop()) : []; });
const waitFor = async (f, ms = 20000) => { for (let t = 0; t < ms; t += 300) { if (await f()) return true; await sleep(300); } return false; };
await open();
const before = (await clips()).length;
await db(page, async ({ put }) => {
  const now = Date.now(), w = (id, text, reading, meaning, kind = 'noun') => ({ id, kind, text, reading, meaning, topic: null, unit: null, note: null, examples: [], accepted: [], source: 'user', libraryId: null, photoId: null, favourite: false, createdAt: now, updatedAt: now, deletedAt: null });
  await put('words', [w('v1', '橋', 'はし', 'bridge'), w('v2', '箸', 'はし', 'chopsticks'), w('v3', '飲む', 'のむ', 'to drink', 'verb')]);
});
state.log = []; await open();
let offline = [];
await step('download', async () => {
  let last = -1; ok('clips arrive in the background', await waitFor(async () => { const n = (await clips()).length, still = n === last && n > before; last = n; await sleep(700); return still; }));
  offline = await clips();
  const asked = state.log.filter((f) => f.startsWith('voice/')).length;
  ok('only those of the words in this notebook', offline.length > before + 4 && offline.length < before + 40, `${before} → ${offline.length}, asked for ${asked}`);
  const own = await db(page, async ({ all }) => Object.fromEntries((await all('words')).filter((w) => w.id.startsWith('v')).map((w) => [w.id, w.examples])));
  ok('own words got a sentence', own.v1.length > 0 && own.v1[0].ja.includes('橋') && own.v3.length > 0, JSON.stringify(own).slice(0, 200));
  state.log = []; await open(); await sleep(2500);
  ok('nothing is fetched twice', !state.log.some((f) => f.startsWith('voice/')), state.log.filter((f) => f.startsWith('voice/')).join());
});
await step('without internet', async () => {
  srv.close(); srv.closeAllConnections?.(); await open();
  await click(page, 'Notebook', '.tabbar button'); await sleep(400);
  const sounds = [];
  for (const t of ['橋', '箸']) {
    await page.evaluate((t) => [...document.querySelectorAll('.row')].find((r) => r.textContent.includes(t)).click(), t); await sleep(500);
    await page.evaluate(() => { window.played = []; document.querySelector('.overlay [aria-label="Play audio"], .sheet [aria-label="Play audio"]').click(); }); await sleep(300);
    sounds.push((await page.evaluate(() => window.played)).at(-1)?.split('/').slice(-2).join('/')); await page.evaluate(() => document.querySelector('[aria-label="Close"], [aria-label="Back"]').click()); await sleep(300);
  }
  ok('bridge and chopsticks each play their own clip', sounds.every((s) => s?.startsWith('voice/')) && sounds[0] !== sounds[1], sounds.join(' '));
  const part = await page.evaluate(async (B, f) => { const r = await fetch(`${B}${f}`, { headers: { Range: 'bytes=0-1' } }); return { status: r.status, bytes: (await r.arrayBuffer()).byteLength, type: r.headers.get('content-type') }; }, BASE, sounds[0]);
  ok('from this phone, in pieces like an iPhone asks for them', part.status === 206 && part.bytes === 2, JSON.stringify(part));
});
await b.close(); report();
