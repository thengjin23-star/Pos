/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_APP_ENV?: 'emulator' | 'test' | 'production';
  readonly VITE_FIREBASE_CONFIG?: string;
}
declare const __BUILD_ID__: string;
