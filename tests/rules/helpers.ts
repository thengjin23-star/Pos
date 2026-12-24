import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectFirestoreEmulator,
  doc,
  getFirestore,
  serverTimestamp,
  setDoc,
  setLogLevel,
  type Firestore,
} from 'firebase/firestore';
import { expect } from 'vitest';

export const PROJECT = 'demo-c3-pos';
const HOST = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
const [host, port] = HOST.split(':') as [string, string];

setLogLevel('silent');

const apps: FirebaseApp[] = [];
let counter = 0;

function connect(token: Parameters<typeof connectFirestoreEmulator>[3]): Firestore {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'demo' }, `t${counter++}`);
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, host, Number(port), token);
  return db;
}

/** 以某個登入帳號連線；null = 沒登入 */
export function as(uid: string | null): Firestore {
  return connect(uid ? { mockUserToken: { sub: uid } } : undefined);
}

/** 略過規則，用來準備資料 */
export function admin(): Firestore {
  return connect({ mockUserToken: 'owner' });
}

export async function cleanup() {
  await Promise.all(apps.splice(0).map((app) => deleteApp(app)));
}

export async function clearData() {
  const res = await fetch(
    `http://${HOST}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
    { method: 'DELETE' },
  );
  if (!res.ok) throw new Error(`清除 Emulator 資料失敗：${res.status}`);
}

export async function denied(promise: Promise<unknown>) {
  await expect(promise).rejects.toMatchObject({ code: 'permission-denied' });
}

export const stamp = (uid: string) => ({ updatedAt: serverTimestamp(), updatedBy: uid });

export async function seedUsers(db: Firestore) {
  const user = (role: string, active = true) => ({ name: role, loginName: role, role, active });
  await Promise.all([
    setDoc(doc(db, 'users/owner1'), user('owner')),
    setDoc(doc(db, 'users/staff1'), user('staff')),
    setDoc(doc(db, 'users/kitchen1'), user('kitchen')),
    setDoc(doc(db, 'users/fired1'), user('staff', false)),
  ]);
}
