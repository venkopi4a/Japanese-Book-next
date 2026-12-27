import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';

/** Runs src/worker/offline.js against small stand-ins for the browser's cache and network. */
const SCOPE = 'https://x.test/Japanese-Book-next/';
type Handler = (e: any) => void;
let stores: Map<string, Map<string, Response>>, net: Map<string, () => Response>, asked: { url: string; cache?: string }[], on: Record<string, Handler>, fetchImpl: (u: string) => Promise<Response>;

const build = (over: object = {}) => ({ prefix: 'jb--Japanese-Book-next-', version: 'v2', entry: 'index-NEW.js', shell: ['index-NEW.js'], audio: { 'audio/a.m4a': 'h1', 'audio/b.m4a': 'h2' }, legacy: [], ...over });
const keyOf = (r: any) => (typeof r === 'string' ? r : r.url);

function load(b = build()) {
  on = {};
  const cache = (name: string) => {
    const m = stores.get(name) ?? stores.set(name, new Map()).get(name)!;
    return {
      put: async (k: any, v: Response) => void m.set(keyOf(k), v),
      match: async (k: any, o?: { ignoreSearch?: boolean }) => { const u = keyOf(k); const hit = m.get(u) ?? (o?.ignoreSearch ? m.get(u.split('?')[0]) : undefined); return hit?.clone(); },
      addAll: async (rs: any[]) => { for (const r of rs) { const res = await fetchImpl(keyOf(r)); asked.push({ url: keyOf(r), cache: r.cache }); if (!res.ok) throw new Error('addAll'); m.set(keyOf(r), res); } },
      keys: async () => [...m.keys()].map((url) => ({ url })),
      delete: async (k: any) => m.delete(keyOf(k)),
    };
  };
  const caches = { open: async (n: string) => cache(n), keys: async () => [...stores.keys()], delete: async (n: string) => stores.delete(n) };
  const self = { registration: { scope: SCOPE }, clients: { claim: async () => {} }, skipWaiting: () => {}, addEventListener: (n: string, f: Handler) => { on[n] = f; } };
  const fetchFn = async (r: any, o?: any) => { asked.push({ url: keyOf(r), cache: o?.cache }); return fetchImpl(keyOf(r)); };
  const src = readFileSync('src/worker/offline.js', 'utf8').replace('__BUILD__', () => JSON.stringify(b));
  new Function('self', 'caches', 'fetch', src)(self, caches, fetchFn);
}
const fire = async (name: string, extra: object = {}) => { let p: Promise<unknown> = Promise.resolve(); on[name]!({ waitUntil: (x: Promise<unknown>) => { p = x; }, respondWith: (x: Promise<Response>) => { p = x; }, ...extra }); return p; };
const get = (file: string, headers: Record<string, string> = {}, mode = 'cors') => fire('fetch', { request: { method: 'GET', url: SCOPE + file, mode, headers: new Headers(headers) } }) as Promise<Response>;

const BYTES = Uint8Array.from({ length: 100 }, (_, i) => i);
beforeEach(() => {
  stores = new Map(); asked = [];
  net = new Map([['index.html', () => new Response('<script src="index-NEW.js">')], ['index-NEW.js', () => new Response('new')], ['audio/a.m4a', () => new Response(BYTES, { headers: { 'Content-Type': 'audio/mp4' } })], ['audio/b.m4a', () => new Response('b')]]);
  fetchImpl = async (u) => net.get(u.slice(SCOPE.length).split('?')[0]!)?.() ?? new Response('', { status: 404 });
});

describe('offline worker: updates', () => {
  it('installs past the browser cache, so a release minutes after another one is really the new one', async () => {
    load(); await fire('install');
    expect(asked.length).toBe(2);
    expect(asked.every((a) => a.cache === 'reload')).toBe(true);
    expect(await (await get('', {}, 'navigate')).text()).toContain('index-NEW.js');
  });
  it('refuses an old index.html next to new scripts (this opened a blank app) and leaves the running version alone', async () => {
    stores.set('jb--Japanese-Book-next-v1', new Map([[SCOPE + 'index.html', new Response('old')]]));
    net.set('index.html', () => new Response('<script src="index-OLD.js">'));
    load(); await expect(fire('install')).rejects.toThrow();
    expect([...stores.keys()]).toEqual(['jb--Japanese-Book-next-v1']);
  });
  it('a missing file cancels the update', async () => {
    net.delete('index-NEW.js'); load();
    await expect(fire('install')).rejects.toThrow();
    expect(stores.has('jb--Japanese-Book-next-v2')).toBe(false);
  });
  it('switching over removes only this app\'s older caches', async () => {
    for (const n of ['jb--Japanese-Book-next-v1', 'jpbook-v5', 'jb--other-app-v1']) stores.set(n, new Map());
    load(); await fire('install'); await fire('activate');
    expect([...stores.keys()].sort()).toEqual(['jb--Japanese-Book-next-audio', 'jb--Japanese-Book-next-v2', 'jb--other-app-v1', 'jpbook-v5']);
  });
});

describe('offline worker: recordings', () => {
  it('downloads only what is missing, and drops recordings that changed', async () => {
    load(); await fire('message', { data: 'TOP_UP_AUDIO' });
    expect(asked.map((a) => a.url)).toEqual([SCOPE + 'audio/a.m4a?h=h1', SCOPE + 'audio/b.m4a?h=h2']);
    asked = []; load(build({ version: 'v3', audio: { 'audio/a.m4a': 'h1', 'audio/b.m4a': 'CHANGED' } }));
    await fire('message', { data: 'TOP_UP_AUDIO' }); await fire('activate');
    expect(asked.map((a) => a.url)).toEqual([SCOPE + 'audio/b.m4a?h=CHANGED']);
    expect([...stores.get('jb--Japanese-Book-next-audio')!.keys()].sort()).toEqual([SCOPE + 'audio/a.m4a?h=h1', SCOPE + 'audio/b.m4a?h=CHANGED']);
  });
  it('one failed download does not stop the others and is tried again next time', async () => {
    const real = fetchImpl; fetchImpl = async (u) => { if (u.includes('a.m4a')) throw new Error('offline'); return real(u); };
    load(); await fire('message', { data: 'TOP_UP_AUDIO' });
    expect(stores.get('jb--Japanese-Book-next-audio')!.size).toBe(1);
    fetchImpl = real; await fire('message', { data: 'TOP_UP_AUDIO' });
    expect(stores.get('jb--Japanese-Book-next-audio')!.size).toBe(2);
  });
  it('answers the iPhone\'s piece-by-piece requests with exactly that piece', async () => {
    load();
    const first = await get('audio/a.m4a', { Range: 'bytes=0-1' });
    expect([first.status, first.headers.get('Content-Range'), first.headers.get('Content-Length'), first.headers.get('Content-Type')]).toEqual([206, 'bytes 0-1/100', '2', 'audio/mp4']);
    expect([...new Uint8Array(await first.arrayBuffer())]).toEqual([0, 1]);
    const rest = await get('audio/a.m4a', { Range: 'bytes=90-' });
    expect(rest.headers.get('Content-Range')).toBe('bytes 90-99/100');
    expect((await get('audio/a.m4a', { Range: 'bytes=-5' })).headers.get('Content-Range')).toBe('bytes 95-99/100');
    expect((await get('audio/a.m4a', { Range: 'bytes=0-9999' })).headers.get('Content-Range')).toBe('bytes 0-99/100');
    expect((await get('audio/a.m4a', { Range: 'bytes=100-' })).status).toBe(416);
    expect((await get('audio/a.m4a')).status).toBe(200);
    expect(asked.length).toBe(1); // downloaded once, then kept
  });
});
