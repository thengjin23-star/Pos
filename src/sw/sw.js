/*
 * C3 POS service worker
 *
 * 目的：斷網也能開啟 App，而且「營業中絕對不會自己換版本」。
 *
 * 一般 PWA 的做法是新版下載後，下次開啟就自動換過去，
 * 這樣 iPad 營業中重開 App 就會突然變成新版。
 * 所以這裡把每個版本完整存成一份，另外記住「目前使用哪一版」，
 * 只有收到 UPDATE 訊息才切換。
 *
 * __BUILD_ID__ 和 __ASSETS__ 由 vite.config.ts 在建置時填入。
 */
const BUILD_ID = '__BUILD_ID__';
const ASSETS = __ASSETS__;

const PREFIX = 'c3pos-app-';
const META = 'c3pos-meta';
const POINTER = '/__current-version';

const cacheName = (id) => PREFIX + id;

async function readCurrent() {
  const hit = await (await caches.open(META)).match(POINTER);
  return hit ? hit.text() : null;
}

async function writeCurrent(id) {
  await (await caches.open(META)).put(POINTER, new Response(id));
}

/** 目前使用的版本。紀錄遺失或那一版的檔案不見時，改用這個 worker 自己的版本 */
async function current() {
  const id = await readCurrent();
  if (id && (await caches.has(cacheName(id)))) return id;
  await writeCurrent(BUILD_ID);
  return BUILD_ID;
}

/** 只保留使用中的版本和最新版 */
async function cleanUp() {
  const keep = new Set([cacheName(await current()), cacheName(BUILD_ID)]);
  const names = await caches.keys();
  await Promise.all(
    names.filter((n) => n.startsWith(PREFIX) && !keep.has(n)).map((n) => caches.delete(n)),
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName(BUILD_ID));
      await cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })));
      // 可以馬上接手，因為接手後仍然提供「目前使用的版本」，不是新版
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await cleanUp();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js' || url.pathname.startsWith('/__')) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName(await current()));
      const hit = await cache.match(request.mode === 'navigate' ? '/' : request, {
        ignoreSearch: true,
        // 伺服器送的 Vary 標頭會讓比對失敗，斷網時就變成白畫面
        ignoreVary: true,
      });
      return hit ?? fetch(request);
    })(),
  );
});

self.addEventListener('message', (event) => {
  const reply = event.ports[0];
  if (!reply) return;
  event.waitUntil(
    (async () => {
      if (event.data?.type === 'UPDATE') {
        await writeCurrent(BUILD_ID);
        await cleanUp();
      }
      reply.postMessage({ current: await current(), latest: BUILD_ID });
    })(),
  );
});
