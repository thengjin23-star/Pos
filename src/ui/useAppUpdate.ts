import { useCallback, useEffect, useState } from 'react';
import { BUILD_ID } from '../firebase/env';

/**
 * 新版更新。
 *
 * Service worker 會先把新版下載好，但畫面固定使用目前的版本，
 * 即使中途關掉重開也不會換，直到有人按下更新。細節見 src/sw/sw.js。
 */
interface SwStatus {
  current: string;
  latest: string;
}

function askWorker<T>(message: { type: 'STATUS' | 'UPDATE' }): Promise<T | null> {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return Promise.resolve(null);
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), 5_000);
    channel.port1.onmessage = (e) => {
      clearTimeout(timer);
      resolve(e.data as T);
    };
    worker.postMessage(message, [channel.port2]);
  });
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
}

export function useAppUpdate() {
  const [updateReady, setUpdateReady] = useState(false);
  const [checking, setChecking] = useState(false);

  const refresh = useCallback(async () => {
    const status = await askWorker<SwStatus>({ type: 'STATUS' });
    setUpdateReady(Boolean(status && status.latest !== status.current));
    return status;
  }, []);

  useEffect(() => {
    void refresh();
    const onChange = () => void refresh();
    navigator.serviceWorker?.addEventListener('controllerchange', onChange);
    return () => navigator.serviceWorker?.removeEventListener('controllerchange', onChange);
  }, [refresh]);

  /** 回傳是否有新版 */
  const check = useCallback(async (): Promise<boolean> => {
    setChecking(true);
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      if (!registration) return false;
      await registration.update();
      const incoming = registration.installing ?? registration.waiting;
      if (incoming) {
        await new Promise<void>((resolve) => {
          const done = () => {
            if (['activated', 'redundant'].includes(incoming.state)) resolve();
          };
          incoming.addEventListener('statechange', done);
          setTimeout(resolve, 30_000);
          done();
        });
      }
      const status = await refresh();
      return Boolean(status && status.latest !== status.current);
    } finally {
      setChecking(false);
    }
  }, [refresh]);

  const apply = useCallback(async () => {
    await askWorker({ type: 'UPDATE' });
    location.reload();
  }, []);

  return { buildId: BUILD_ID, updateReady, checking, check, apply };
}
