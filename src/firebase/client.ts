import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
  inMemoryPersistence,
  type Auth,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { APP_ENV, firebaseConfig } from './env';

export interface Client {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

function createClient(name: string | undefined, durable: boolean): Client {
  const app = name ? initializeApp(firebaseConfig(), name) : initializeApp(firebaseConfig());
  const auth = initializeAuth(app, {
    persistence: durable ? [indexedDBLocalPersistence, browserLocalPersistence] : inMemoryPersistence,
  });
  const db = initializeFirestore(app, {
    localCache: durable
      ? persistentLocalCache({ tabManager: persistentMultipleTabManager() })
      : memoryLocalCache(),
  });
  if (APP_ENV === 'emulator') {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  return { app, auth, db };
}

/** 這台裝置平常的登入。資料和未同步的寫入都存在裝置上，斷網也能用 */
export const main: Client = createClient(undefined, true);

let owner: Client | null = null;

/**
 * 店主在 iPad 上臨時登入用的獨立連線。
 *
 * 不能直接把 main 換成店主帳號：Firestore 的未同步寫入是跟著登入帳號走的，
 * 換帳號會讓員工帳號還沒同步的訂單卡住。
 * 登入狀態只放在記憶體，關掉 App 就消失。
 */
export function ownerClient(): Client {
  owner ??= createClient('owner', false);
  return owner;
}

/** 建立新登入帳號用的一次性連線，避免把目前的使用者登出 */
export async function withTemporaryClient<T>(work: (client: Client) => Promise<T>): Promise<T> {
  const client = createClient(`temp-${Date.now()}`, false);
  try {
    return await work(client);
  } finally {
    await deleteApp(client.app);
  }
}
