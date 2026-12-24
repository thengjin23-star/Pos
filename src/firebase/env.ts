import type { FirebaseOptions } from 'firebase/app';

export const APP_ENV = import.meta.env.VITE_APP_ENV ?? 'emulator';
export const IS_PRODUCTION = import.meta.env.VITE_APP_ENV === 'production';
export const BUILD_ID = __BUILD_ID__;

export const ENV_LABEL: Record<typeof APP_ENV, string | null> = {
  emulator: '開發版',
  test: '測試版',
  production: null,
};

export function firebaseConfig(): FirebaseOptions {
  // demo- 開頭的專案只存在於 Emulator，不可能連到真的 Firebase
  if (APP_ENV === 'emulator') return { projectId: 'demo-c3-pos', apiKey: 'demo' };
  const raw = import.meta.env.VITE_FIREBASE_CONFIG;
  if (!raw) throw new Error('缺少 VITE_FIREBASE_CONFIG，這個版本沒有正確建置');
  return JSON.parse(raw) as FirebaseOptions;
}
