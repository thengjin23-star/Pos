import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// 開發環境已內建 Chromium；GitHub Actions 上則用 playwright install 安裝的版本
const preinstalled = '/opt/pw-browsers/chromium';

export default defineConfig({
  testDir: 'e2e',
  // 所有測試共用同一個 Emulator，每個檔案會清空資料，所以不能同時跑
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    viewport: { width: 1180, height: 820 },
    locale: 'zh-TW',
    timezoneId: 'Asia/Taipei',
    screenshot: 'only-on-failure',
    // 找不到元件時早點失敗，不要等到整個測試逾時
    actionTimeout: 8_000,
    launchOptions: existsSync(preinstalled) ? { executablePath: preinstalled } : {},
  },
  webServer: {
    command: 'npx vite build --mode emulator --outDir dist-e2e --emptyOutDir && npx vite preview --outDir dist-e2e --port 4173 --host 127.0.0.1',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    env: { VITE_APP_ENV: 'emulator' },
  },
});
