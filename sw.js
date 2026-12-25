// '미리 받아 두기'를 누른 사람의 기기에서만 켜집니다. 인터넷이 되면 늘 새것을, 안 되면 받아 둔 것을 씁니다.
const BOX = 'sumimasen';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const still = /\/(voice|vendor|img)\/[^/]+\.(?!json)\w+$/.test(u.pathname); // 이름이 같으면 내용도 같은 파일
  e.respondWith((async () => {
    const box = await caches.open(BOX), kept = await box.match(e.request, { ignoreSearch: true });
    if (still && kept) return kept;
    try {
      const fresh = await Promise.race([fetch(e.request), new Promise((_, no) => setTimeout(() => no(new Error('늦음')), kept ? 4000 : 25000))]);
      if (fresh.ok && kept) box.put(e.request, fresh.clone()).catch(() => {});
      return fresh;
    } catch (err) { if (kept) return kept; throw err; }
  })());
});
