/**
 * 部署到「測試專案」。
 *
 * 只會部署到金鑰所屬的專案，而且專案 ID 必須含有 -test，
 * 所以不可能動到正式專案或你其他的 Firebase 專案。
 *
 * 需要環境變數 GOOGLE_APPLICATION_CREDENTIALS 指向服務帳戶金鑰檔。
 * 通常由 GitHub Actions 執行，見 .github/workflows/ci.yml。
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

function stop(message) {
  console.error(`\n✘ ${message}\n`);
  process.exit(1);
}

function readProjectId() {
  const path = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!path) stop('沒有設定 GOOGLE_APPLICATION_CREDENTIALS');
  let key;
  try {
    key = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    // 不印出內容，避免金鑰出現在紀錄裡
    stop('金鑰不是正確的 JSON。請把下載的檔案內容「整個」貼到 GitHub Secret，包含最前面和最後面的大括號');
  }
  if (key.type !== 'service_account' || !key.project_id) stop('這不是服務帳戶金鑰，請照 docs/FIREBASE-SETUP.md 重新下載');
  if (!/-test(-[a-z0-9]+)?$/.test(key.project_id)) {
    stop(`為了安全，只能部署到 ID 以 -test 結尾的測試專案，但這把金鑰屬於「${key.project_id}」`);
  }
  return key.project_id;
}

const project = readProjectId();

const run = (command, args, options = {}) =>
  execFileSync('npx', [command, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...options });

/** 執行 firebase 指令並取回 JSON 結果 */
function firebase(...args) {
  let output;
  try {
    output = run('firebase', [...args, '--project', project, '--non-interactive', '--json']);
  } catch (error) {
    output = error.stdout ?? '';
  }
  let body;
  try {
    body = JSON.parse(output);
  } catch {
    stop(`firebase ${args[0]} 沒有正常回應`);
  }
  if (body.status !== 'success') stop(`firebase ${args[0]} 失敗：${body.error ?? '不明原因'}`);
  return body.result;
}

console.log(`測試專案：${project}`);

const apps = firebase('apps:list', 'WEB');
const appId = apps[0]?.appId ?? firebase('apps:create', 'WEB', 'C3 POS').appId;
const { sdkConfig } = firebase('apps:sdkconfig', 'WEB', appId);
if (!sdkConfig?.apiKey) stop('讀不到網頁應用程式設定');

console.log('建置測試版…');
run('vite', ['build', '--emptyOutDir'], {
  stdio: 'inherit',
  env: { ...process.env, VITE_APP_ENV: 'test', VITE_FIREBASE_CONFIG: JSON.stringify(sdkConfig) },
});

console.log('部署權限規則和網頁…');
run('firebase', ['deploy', '--only', 'firestore,hosting', '--project', project, '--non-interactive'], {
  stdio: 'inherit',
});

console.log(`\n✔ 完成：https://${project}.web.app\n`);
