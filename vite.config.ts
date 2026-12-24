import { execSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

function buildId(): string {
  if (process.env.BUILD_ID) return process.env.BUILD_ID;
  const time = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  try {
    return `${time}-${execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()}`;
  } catch {
    return time;
  }
}

/** 產生 sw.js：把版本編號和這一版的全部檔案清單填進去 */
function serviceWorker(id: string): Plugin {
  return {
    name: 'c3pos-service-worker',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const built = Object.keys(bundle).filter((f) => f !== 'index.html' && !f.endsWith('.map'));
        const copied = readdirSync(join(import.meta.dirname, 'public'));
        const assets = ['/', ...[...built, ...copied].map((f) => `/${f}`)];
        const source = readFileSync(join(import.meta.dirname, 'src/sw/sw.js'), 'utf8')
          .replace("'__BUILD_ID__'", JSON.stringify(id))
          .replace('= __ASSETS__', `= ${JSON.stringify(assets)}`);
        this.emitFile({ type: 'asset', fileName: 'sw.js', source });
      },
    },
  };
}

export default defineConfig(() => {
  const id = buildId();
  return {
    plugins: [react(), serviceWorker(id)],
    define: { __BUILD_ID__: JSON.stringify(id) },
    build: { target: 'safari16', chunkSizeWarningLimit: 1200 },
    server: { host: '127.0.0.1', port: 5173 },
  };
});
