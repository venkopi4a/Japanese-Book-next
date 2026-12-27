/*
 * The offline worker. vite.config.ts fills in the BUILD list below and publishes this file as sw.js.
 *
 * Three caches, all starting with this app's own prefix (other sites share the same address and are never touched):
 * - the app itself, one cache per version: all of it or nothing, so a phone never mixes two versions;
 * - the recordings, one cache for good: an update only downloads recordings that are new or changed;
 * - clips of the voice pack (voice/…, 30 MB in all): only those of the words in the notebook, which the page asks for.
 */
const BUILD = __BUILD__; // { prefix, version, entry, shell: [file], audio: { file: hash of its contents }, voice: number of the voice pack, legacy: [prefix] }
const SHELL = BUILD.prefix + BUILD.version;
const AUDIO = BUILD.prefix + 'audio';
const VOICE = BUILD.prefix + 'voice-' + BUILD.voice; // a pack that was recorded again gets a new number
const url = (f) => new URL(f, self.registration.scope).href;
const audioKey = (f) => `${url(f)}?h=${BUILD.audio[f]}`;

/**
 * GitHub Pages lets browsers reuse a page for 10 minutes. Two releases close together could therefore put the OLD
 * index.html next to the NEW scripts, and the app opened blank. So: skip the browser's cache, and refuse an index.html
 * that does not start this version (the install fails, nothing changes, and the phone tries again later).
 */
async function installShell() {
  const c = await caches.open(SHELL);
  try {
    const page = await fetch(`${url('index.html')}?v=${BUILD.version}`, { cache: 'reload' });
    if (!page.ok || !(await page.clone().text()).includes(BUILD.entry)) throw new Error('index.html is not from this version');
    await c.addAll(BUILD.shell.map((f) => new Request(url(f), { cache: 'reload' })));
    await c.put(url('index.html'), page);
  } catch (e) {
    await caches.delete(SHELL);
    throw e;
  }
}

/** Downloads the recordings this phone does not have yet. A failed one is simply tried again next time. */
async function topUp(cache, wanted) {
  const c = await caches.open(cache);
  const have = new Set((await c.keys()).map((r) => r.url));
  const todo = wanted.filter((k) => !have.has(k));
  const work = async () => {
    for (let k = todo.shift(); k; k = todo.shift()) {
      try { const res = await fetch(k); if (res.ok) await c.put(k, res); } catch { /* offline: next time */ }
    }
  };
  await Promise.all(Array.from({ length: 6 }, work));
}

async function cleanUp() {
  const names = await caches.keys();
  await Promise.all(names.filter((n) => n !== SHELL && n !== AUDIO && n !== VOICE && (n.startsWith(BUILD.prefix) || BUILD.legacy.some((o) => n.startsWith(o)))).map((n) => caches.delete(n)));
  const c = await caches.open(AUDIO);
  const wanted = new Set(Object.keys(BUILD.audio).map(audioKey));
  await Promise.all((await c.keys()).filter((r) => !wanted.has(r.url)).map((r) => c.delete(r)));
}

/** iPhones ask for sound in pieces ("bytes=0-1" first) and may refuse to play when they get the whole file instead. */
async function piece(request, res) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (!m || (!m[1] && !m[2])) return res;
  const buf = await res.arrayBuffer(), size = buf.byteLength;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(buf.slice(start, end + 1), {
    status: 206, statusText: 'Partial Content',
    headers: { 'Content-Type': res.headers.get('Content-Type') || 'audio/mp4', 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end + 1 - start), 'Accept-Ranges': 'bytes' },
  });
}

async function recording(request, cache, key) {
  const c = await caches.open(cache);
  let res = await c.match(key);
  if (!res) {
    res = await fetch(key);
    if (!res.ok) return res;
    await c.put(key, res.clone()).catch(() => {});
  }
  return piece(request, res);
}

async function appFile(request) {
  const c = await caches.open(SHELL);
  const hit = request.mode === 'navigate' ? await c.match(url('index.html')) : await c.match(request, { ignoreSearch: true });
  return hit || fetch(request);
}

self.addEventListener('install', (e) => { e.waitUntil(installShell()); });
self.addEventListener('activate', (e) => { e.waitUntil(cleanUp().then(() => self.clients.claim())); });
self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
  if (e.data === 'TOP_UP_AUDIO') e.waitUntil(topUp(AUDIO, Object.keys(BUILD.audio).map(audioKey)));
  if (e.data?.type === 'KEEP_VOICE') e.waitUntil(topUp(VOICE, e.data.files.map(url)));
});
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  const file = r.url.slice(self.registration.scope.length).split('?')[0];
  e.respondWith(BUILD.audio[file] ? recording(r, AUDIO, audioKey(file)) : file.startsWith('voice/') ? recording(r, VOICE, url(file)) : appFile(r));
});
