// Builds the app and runs every browser test, a few suites at a time. Usage: npm run e2e (E2E_JOBS=1 for one by one)
import { spawn } from 'node:child_process';
import os from 'node:os';
import chromium from '@sparticuz/chromium';
const BASE = process.env.APP_BASE || '/Japanese-Book-next/';
const shell = process.platform === 'win32';
const run = (cmd, args, env = {}, limit = 0) => new Promise((done) => {
  const p = spawn(cmd, args, { shell, env: { ...process.env, ...env } }); let out = '', err = '', timedOut = false;
  const timer = limit ? setTimeout(() => { timedOut = true; p.kill('SIGKILL'); }, limit) : 0;
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
  p.on('close', (status) => { clearTimeout(timer); done({ status, out, err, timedOut }); });
});

console.log('Building the app and the test variant...');
const app = await run('npm', ['run', 'build'], { VITE_BASE: BASE });
if (app.status) { console.log(app.out + app.err); process.exit(1); }
// the test variant makes photo recognition fail on purpose, to check the error screen
const variant = await run('npx', ['vite', 'build', '--outDir', 'e2e/.dist-fail', '--emptyOutDir'], { VITE_BASE: BASE, VITE_RECOGNISER: 'fail' });
if (variant.status) { console.log(variant.out + variant.err); process.exit(1); }

// unpacks the browser once: on a fresh machine (GitHub) the first suites did it at the same time and broke each other's copy
await chromium.executablePath();

// longest first; every suite has its own port, its own browser and its own data
const queue = ['e2e-kana.mjs', 'e2e-photo.mjs', 'e2e.mjs', 'offline.mjs', 'e2e-review.mjs', 'e2e-typing.mjs', 'e2e-design.mjs', 'e2e-writing.mjs', 'e2e-forms.mjs', 'e2e-sentences.mjs', 'e2e-mixups.mjs', 'e2e-voice.mjs', 'e2e-lookup.mjs', 'e2e-backup.mjs', 'e2e-fail.mjs'];
const jobs = Number(process.env.E2E_JOBS) || Math.max(1, Math.min(3, os.cpus().length - 1));
let failed = 0, total = 0;
await Promise.all(Array.from({ length: jobs }, async () => {
  for (let suite = queue.shift(); suite; suite = queue.shift()) {
    const t = Date.now(), p = await run('node', ['e2e/' + suite], {}, 280000);
    const lines = p.out.split('\n'), pass = lines.filter((l) => l.startsWith('PASS')).length, fail = lines.filter((l) => l.startsWith('FAIL'));
    total += pass;
    console.log(`${suite}: ${pass} passed, ${fail.length} failed${p.timedOut ? ' (timed out)' : ''} (${Math.round((Date.now() - t) / 1000)} s)`);
    fail.forEach((l) => console.log('  ' + l.slice(0, 300)));
    if (fail.length || p.status || pass === 0) { failed++; if (p.err) console.log(p.err.slice(0, 800)); }
  }
}));
console.log(`${total} checks passed${failed ? `, ${failed} suites with problems` : ''}`);
process.exit(failed ? 1 : 0);
