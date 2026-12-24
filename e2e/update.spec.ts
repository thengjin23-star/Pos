import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

/**
 * 模擬「部署了新版」：同一個網址，先提供第 1 版，再換成第 2 版。
 * 重點是營業中重開 App 不能自己換版本。
 */
const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

let folder: string;
let server: Server;
let live = 'v1';
let origin: string;

test.beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), 'c3pos-update-'));
  for (const version of ['v1', 'v2']) {
    execFileSync('npx', ['vite', 'build', '--outDir', join(folder, version), '--logLevel', 'error'], {
      env: { ...process.env, BUILD_ID: version, VITE_APP_ENV: 'emulator' },
    });
  }
  server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://x').pathname;
    try {
      const file = path === '/' ? '/index.html' : path;
      const body = readFileSync(join(folder, live, file));
      res.writeHead(200, {
        'Content-Type': TYPES[extname(file)] ?? 'text/plain',
        'Cache-Control': 'no-cache',
        // Firebase Hosting 會送 Vary。快取比對若理會它，斷網時會找不到檔案而變成白畫面
        Vary: 'x-fh-requested-host, accept-encoding, origin',
      });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

test.afterAll(() => {
  server.close();
  rmSync(folder, { recursive: true, force: true });
});

const status = (page: Page, type = 'STATUS') =>
  page.evaluate(
    (type) =>
      new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = (e) => resolve(e.data);
        navigator.serviceWorker.controller!.postMessage({ type }, [channel.port2]);
      }),
    type,
  );

/** 目前畫面實際載入的程式檔 */
const script = (page: Page) =>
  page.evaluate(() => document.querySelector<HTMLScriptElement>('script[type=module]')!.src);

test('新版下載後，重開 App 仍是舊版；按下更新才換', async ({ page }) => {
  await page.goto(origin);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  expect(await status(page)).toEqual({ current: 'v1', latest: 'v1' });
  const v1Script = await script(page);

  live = 'v2';
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())!.update());
  await expect.poll(() => status(page)).toEqual({ current: 'v1', latest: 'v2' });

  // 重新整理、關掉再開，都還是舊版，而且畫面正常
  await page.reload();
  expect(await script(page)).toBe(v1Script);
  await expect(page.getByRole('button', { name: '登入' })).toBeVisible();
  const context = page.context();
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto(origin);
  expect(await script(reopened)).toBe(v1Script);
  await expect(reopened.getByRole('button', { name: '登入' })).toBeVisible();

  // 按下更新
  expect(await status(reopened, 'UPDATE')).toEqual({ current: 'v2', latest: 'v2' });
  await reopened.reload();
  expect(await script(reopened)).not.toBe(v1Script);
  await expect(reopened.getByRole('button', { name: '登入' })).toBeVisible();
  // 舊版檔案已清掉
  expect(await reopened.evaluate(() => caches.keys())).toEqual(expect.arrayContaining(['c3pos-app-v2']));
  expect(await reopened.evaluate(() => caches.has('c3pos-app-v1'))).toBe(false);
});
