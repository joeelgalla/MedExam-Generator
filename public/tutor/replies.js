// A short-lived mailbox for a reload during one tutor request. Deliberately no
// fetch handler, background sync, disk cache, stored credentials or automatic retry.
// This worker's scope is /tutor/ only. A page must know the random request ID.
const replies = new Map();

self.addEventListener('message', event => {
  const { action, id, authorization, body } = event.data || {};
  const port = event.ports[0];
  if (event.origin !== self.location.origin || !/^[0-9a-f-]{36}$/.test(id)) return;
  if (action === 'forget') {
    replies.get(id)?.controller.abort();
    replies.delete(id);
    return;
  }
  if (!port) return;
  let entry = replies.get(id);
  if (action === 'send' && !entry && typeof body === 'string' && typeof authorization === 'string') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 110000);
    const result = fetch('/api/chat', {
      method: 'POST',
      headers: { Authorization: authorization, 'Content-Type': 'application/json' },
      body, signal: controller.signal, redirect: 'error', cache: 'no-store',
    }).then(async response => ({status: response.status, text: await response.text()}))
      .catch(() => ({failed: true,timeout:controller.signal.aborted}))
      .finally(() => clearTimeout(timer));
    entry = { controller, result };
    replies.set(id, entry);
    setTimeout(() => replies.delete(id), 130000);
  }
  // Looking up an unknown ID must never trigger another paid generation.
  if (!entry) {
    port.postMessage({ missing: true });
    return;
  }
  event.waitUntil(entry.result.then(reply => port.postMessage(reply)));
});
