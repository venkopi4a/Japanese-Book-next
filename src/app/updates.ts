/** Starts the offline worker, offers "Reload" when a new version is ready, and keeps the recordings complete. */
export function startUpdates() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  const sw = navigator.serviceWorker;
  let offered: ServiceWorker | null = null;
  const offer = (w: ServiceWorker) => {
    if (offered === w) return;
    offered = w;
    document.querySelector('.toast.update')?.remove();
    const bar = document.createElement('div');
    bar.className = 'toast update'; bar.setAttribute('role', 'status');
    bar.innerHTML = 'An update is ready <button>Reload</button>';
    bar.querySelector('button')!.addEventListener('click', () => { w.postMessage('SKIP_WAITING'); });
    document.body.appendChild(bar);
  };

  sw.register(`${import.meta.env.BASE_URL}sw.js`).then((reg) => {
    if (reg.waiting && sw.controller) offer(reg.waiting); // downloaded earlier, never applied
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && sw.controller) offer(w); });
    });
    // an iPhone Home Screen app is usually resumed, not restarted, so also look for a new version whenever it comes back
    // to the screen (at most every 10 minutes) instead of only when it starts
    let lastCheck = Date.now();
    const check = () => { if (Date.now() - lastCheck > 10 * 60_000) { lastCheck = Date.now(); void reg.update().catch(() => {}); } };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    window.addEventListener('focus', check);
  }).catch(() => { /* the app still works online without the offline worker */ });

  // the recordings download in the background, so neither the first start nor an update has to wait for them
  sw.ready.then((reg) => reg.active?.postMessage('TOP_UP_AUDIO')).catch(() => {});

  // On the first visit the worker takes over a page that already is this version: a reload would only lose a half-typed
  // name. Every later change of worker is an update the person asked for.
  let controlled = !!sw.controller, reloaded = false;
  sw.addEventListener('controllerchange', () => {
    if (!controlled) { controlled = true; return; }
    if (!reloaded) { reloaded = true; location.reload(); }
  });
}
