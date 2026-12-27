// The offline worker: updates (also two releases within GitHub Pages' 10-minute cache), recordings, and starting with the server stopped.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { BASE, SITE, db, launch, ok, phone, report, serve, sleep, step, click } from './lib.mjs';
const PORT = 4176, TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jb-offline-'));
/** The same app published again: a new script name (old files gone, like the force-pushed gh-pages branch) and, for v3, one new recording. */
const release = (name, script, change = () => {}) => {
  const dir = `${TMP}/${name}`; fs.cpSync(SITE, dir, { recursive: true });
  const old = fs.readdirSync(dir).find((f) => /^index-.*\.js$/.test(f));
  fs.renameSync(`${dir}/${old}`, `${dir}/${script}`);
  const sw = fs.readFileSync(`${dir}/sw.js`, 'utf8'); const build = JSON.parse(/const BUILD = (\{.*?\});/.exec(sw)[1]);
  const next = { ...structuredClone(build), version: name, entry: script, shell: build.shell.map((f) => (f === old ? script : f)) }; change(next, dir);
  fs.writeFileSync(`${dir}/sw.js`, sw.replace(JSON.stringify(build), () => JSON.stringify(next)));
  fs.writeFileSync(`${dir}/index.html`, fs.readFileSync(`${dir}/index.html`, 'utf8').replaceAll(old, script));
  return dir;
};
const v2 = release('v2', 'index-SECOND.js');
const v3 = release('v3', 'index-THIRD.js', (b) => { const f = Object.keys(b.audio)[0]; b.audio[f] = 'rerecorded'; });

const site = { root: SITE, cc: 'max-age=600', log: [] };
const srv = serve(PORT, site); const b = await launch(); const page = await phone(b);
const url = 'http://localhost:' + PORT + BASE;
const caches_ = () => page.evaluate(async () => { const o = {}; for (const k of await caches.keys()) o[k] = (await (await caches.open(k)).keys()).map((r) => r.url); return o; });
const waitFor = async (f, ms = 30000) => { for (let t = 0; t < ms; t += 300) { if (await f()) return true; await sleep(300); } return false; };
const running = () => page.evaluate(() => ({ app: !!document.querySelector('.tabbar'), script: document.querySelector('script[src]')?.getAttribute('src').split('/').pop() }));
const update = async () => {
  site.log = []; await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  const prompted = await waitFor(() => page.evaluate(() => /update is ready/i.test(document.querySelector('.toast.update')?.textContent ?? '')), 15000);
  const files = site.log.length;
  await page.evaluate(() => document.querySelector('.toast.update button')?.click());
  await sleep(2500); await page.waitForSelector('.tabbar', { timeout: 8000 }).catch(() => {});
  return { prompted, files };
};

await page.goto(url, { waitUntil: 'networkidle0' }); await page.waitForSelector('.tabbar');
await step('first start', async () => {
  const recordings = fs.readdirSync(SITE + '/audio').length;
  const all = await waitFor(async () => Object.entries(await caches_()).find(([k]) => k.endsWith('audio'))?.[1].length === recordings);
  const c = await caches_();
  ok('the app and every recording are stored for offline use', all && Object.values(c).flat().some((u) => u.endsWith('index.html')), Object.entries(c).map(([k, v]) => `${k}: ${v.length}`).join(', '));
  const part = await page.evaluate(async (B) => { const list = await (await caches.open((await caches.keys()).find((k) => k.endsWith('audio')))).keys(); const r = await fetch(list[0].url.split('?')[0], { headers: { Range: 'bytes=0-1' } }); return { status: r.status, range: r.headers.get('content-range'), bytes: (await r.arrayBuffer()).byteLength, controlled: !!navigator.serviceWorker.controller, B }; }, BASE);
  ok('recordings are handed over in pieces, the way iPhones ask for them', part.controlled && part.status === 206 && part.bytes === 2 && /^bytes 0-1\/\d+$/.test(part.range ?? ''), JSON.stringify(part));
});
await step('two releases minutes apart', async () => {
  site.root = v2; const first = await update();
  ok('an update prompt appears when a new version is published', first.prompted);
  ok('Reload really opens the new version, not a page the browser still had', (await running()).script === 'index-SECOND.js', JSON.stringify(await running()));
  ok('an update does not download the recordings again', first.files < 30 && !site.log.some((f) => f.startsWith('audio/')), `${first.files} files`);
  site.root = v3; await update();
  const now = await running();
  ok('a second release a moment later works too', now.app && now.script === 'index-THIRD.js', JSON.stringify(now));
  await waitFor(async () => site.log.some((f) => f.startsWith('audio/')), 5000);
  ok('only the recording that changed is downloaded', site.log.filter((f) => f.startsWith('audio/')).length === 1, String(site.log.filter((f) => f.startsWith('audio/'))));
  const names = Object.keys(await caches_());
  ok('old versions are cleaned up', names.filter((n) => !/audio$|voice-\d+$/.test(n)).length === 1 && names.some((n) => n.endsWith('v3')), names.join(', '));
});
await step('ten minutes later', async () => {
  const c = await page.createCDPSession(); await c.send('Network.enable'); await c.send('Network.clearBrowserCache');
  await page.reload({ waitUntil: 'load' }); await sleep(1200);
  ok('the app still opens once the browser has forgotten the old page (it used to be blank)', (await running()).app, JSON.stringify(await running()));
});
await step('a half-published release', async () => {
  // the server hands out the new worker but still the old page: nothing may change
  const v4 = release('v4', 'index-FOURTH.js'); fs.copyFileSync(`${v3}/index.html`, `${v4}/index.html`); fs.copyFileSync(`${v3}/index-THIRD.js`, `${v4}/index-THIRD.js`);
  site.root = v4; await page.evaluate(async () => { try { await (await navigator.serviceWorker.getRegistration()).update(); } catch { /* refused */ } }); await sleep(2500);
  const names = Object.keys(await caches_());
  ok('is refused, and the running version keeps working', names.some((n) => n.endsWith('v3')) && !names.some((n) => n.endsWith('v4')) && !(await page.$('.toast.update')), names.join(', '));
  site.root = v3;
});

// ---- GENUINE OFFLINE: stop the server completely ----
srv.closeAllConnections(); await new Promise((r) => srv.close(r));
for (const u of [BASE, BASE + 'index.html', BASE + '?from=homescreen']) {
  const p2 = await phone(b);
  await p2.goto('http://localhost:' + PORT + u, { waitUntil: 'load' }).catch(() => {}); await sleep(600);
  ok(`opens with the server stopped: ${u}`, await p2.evaluate(() => !!document.querySelector('.tabbar')).catch(() => false));
  if (u === BASE) await step('study offline', async () => {
    await click(p2, '', '.plan-row.lead'); await sleep(300); await click(p2, 'Got it'); await sleep(1100);
    ok('study works offline: a lesson is saved', (await db(p2, ({ all }) => all('skillStates'))).length >= 1);
    ok('recordings play offline', await p2.evaluate(async () => { const list = await (await caches.open((await caches.keys()).find((k) => k.endsWith('audio')))).keys(); const r = await fetch(list.at(-1).url.split('?')[0]); return r.ok && (await r.arrayBuffer()).byteLength > 1000; }));
  });
  await p2.close();
}
report(); await b.close(); fs.rmSync(TMP, { recursive: true, force: true });
