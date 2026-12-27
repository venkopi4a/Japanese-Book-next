// Shared by the newer browser suites: a tiny web server that behaves like GitHub Pages, and short helpers.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core';
export const BASE = '/Japanese-Book-next/';
export const OUT = path.resolve('e2e/out'); fs.mkdirSync(OUT, { recursive: true });
export const SITE = path.resolve(process.env.SITE_DIR || 'dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.m4a': 'audio/mp4', '.webmanifest': 'application/manifest+json' };
/** state: { root, cc (cache-control), log (requested files) } can be changed while it runs. */
export function serve(port, state) {
  return http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (!p.startsWith(BASE)) { r.writeHead(404); return r.end(); }
    p = p.slice(BASE.length) || 'index.html'; state.log?.push(p);
    const f = path.join(state.root, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': state.cc ?? 'no-store' });
    fs.createReadStream(f).pipe(r);
  }).listen(port);
}
export const launch = async () => puppeteer.launch({ args: chromium.args, executablePath: await chromium.executablePath(), headless: 'shell' });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const log = [];
export const ok = (n, c, d = '') => log.push(`${c ? 'PASS' : 'FAIL'} ${n}${d ? ' — ' + d : ''}`);
export const step = async (n, f) => { try { await f(); } catch (e) { ok(n, false, 'threw: ' + e.message); } };
export const report = () => { console.log(log.join('\n')); if (log.some((l) => l.startsWith('FAIL'))) process.exitCode = 1; };
/** E2E_DARK=1 runs a suite in dark mode; its screenshots are called dark-… */
const DARK = !!process.env.E2E_DARK;
/** A phone-sized page with one person already set up (kana skipped, no sound). */
export async function phone(browser, { settings = { kanaSkip: true, autoplay: false }, scale = 2 } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: scale, isMobile: true, hasTouch: true });
  if (DARK) await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  page.on('dialog', (d) => d.accept().catch(() => {}));
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push('pageerror ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push('console ' + m.text()); });
  await page.evaluateOnNewDocument((settings) => {
    const B = 'jb:/Japanese-Book-next/:';
    if (!localStorage.getItem(B + 'profiles') && !localStorage.getItem('noseed')) {
      localStorage.setItem(B + 'profiles', JSON.stringify([{ id: 'local', name: 'Test', colour: 0 }]));
      localStorage.setItem(B + 'settings', JSON.stringify(settings));
    }
  }, settings);
  return page;
}
export const click = async (page, text, sel = 'button') => { const h = await page.evaluateHandle((t, sel) => [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().startsWith(t) && !e.disabled && !e.closest('.ghost')), text, sel); const el = h.asElement(); if (!el) return false; await el.click(); return true; };
export const text = (page) => page.evaluate(() => [...document.body.querySelectorAll(':scope > :not(.ghost, script)')].map((e) => e.innerText).join('\n'));
export const shot = (page, name) => page.screenshot({ path: `${OUT}/${DARK ? 'dark-' : ''}${name}.png` });
/** Runs f({ all, put, clear }, arg) against the person's database. */
export const db = (page, f, arg) => page.evaluate(async (src, arg) => {
  const d = await new Promise((res) => { const r = indexedDB.open('jb:/Japanese-Book-next/:local'); r.onsuccess = () => res(r.result); });
  const all = (s) => new Promise((res) => { const q = d.transaction(s).objectStore(s).getAll(); q.onsuccess = () => res(q.result); });
  const put = (s, rows) => new Promise((res) => { const t = d.transaction(s, 'readwrite'); rows.forEach((x) => t.objectStore(s).put(x)); t.oncomplete = res; });
  const clear = (s) => new Promise((res) => { const t = d.transaction(s, 'readwrite'); t.objectStore(s).clear(); t.oncomplete = res; });
  const out = await (0, eval)('(' + src + ')')({ all, put, clear }, arg); d.close(); return out;
}, f.toString(), arg);
