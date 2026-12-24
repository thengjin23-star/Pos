import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import {
  collection,
  doc,
  getDocsFromServer,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import { nextDeviceCode } from '../domain/deviceCode';
import type { Device, DevicePurpose, Order } from '../domain/types';
import { toLoginEmail } from '../domain/validation';
import { main, withTemporaryClient } from '../firebase/client';
import { UserFacingError, withTimeout } from '../firebase/errors';

export const newId = () => crypto.randomUUID();

const TIMEOUT_MS = 15_000;

function mainStamp() {
  const user = main.auth.currentUser;
  if (!user) throw new UserFacingError('請先登入');
  return { updatedAt: serverTimestamp(), updatedBy: user.uid };
}

/**
 * 標售完。員工也能做，斷網時先存在裝置上，恢復後自動同步。
 * 回傳的 promise 只用來回報被伺服器拒絕的情況，畫面不要等它。
 */
export function setItemSoldOut(itemId: string, soldOut: boolean): Promise<void> {
  return updateDoc(doc(main.db, 'menuItems', itemId), { soldOut, ...mainStamp() });
}

export function setChoiceSoldOut(groupId: string, soldOutChoiceIds: string[]): Promise<void> {
  return updateDoc(doc(main.db, 'optionGroups', groupId), { soldOutChoiceIds, ...mainStamp() });
}

/** 查某個桌位目前未結帳訂單的單號。一定要問伺服器，不能用裝置上的舊資料 */
export async function openOrdersOnTable(db: Firestore, tableId: string): Promise<string[]> {
  const snap = await withTimeout(
    getDocsFromServer(
      query(
        collection(db, 'orders'),
        where('status', '==', 'open'),
        where('tableIds', 'array-contains', tableId),
        limit(5),
      ),
    ),
    TIMEOUT_MS,
    '網路太慢，沒辦法確認這個桌位有沒有未結帳訂單，請稍後再試',
  );
  return snap.docs.map((d) => (d.data() as Order).orderNo);
}

/** 建立登入帳號，回傳 uid。不會影響目前登入的人 */
export async function createLogin(loginName: string, password: string): Promise<string> {
  const email = toLoginEmail(loginName);
  return withTemporaryClient(async ({ auth }) => {
    try {
      return (await createUserWithEmailAndPassword(auth, email, password)).user.uid;
    } catch (error) {
      if ((error as { code?: string }).code !== 'auth/email-already-in-use') throw error;
      // 上次可能建到一半斷網（帳號有了、權限還沒設）。密碼相同就接著設定完
      try {
        return (await signInWithEmailAndPassword(auth, email, password)).user.uid;
      } catch {
        throw error;
      }
    }
  });
}

/* ---------- 這台裝置的代號 ---------- */

export interface LocalDevice {
  code: string;
  name: string;
  purpose: DevicePurpose;
}

const DEVICE_KEY = 'c3pos.device';

export function readLocalDevice(): LocalDevice | null {
  try {
    const value = JSON.parse(localStorage.getItem(DEVICE_KEY) ?? 'null') as LocalDevice | null;
    return value?.code ? value : null;
  } catch {
    return null;
  }
}

/**
 * 向伺服器登記一個沒人用過的裝置代號。只在首次設定時做一次，需要網路。
 * App 重裝後本機紀錄會消失，重新登記會拿到新代號，所以單號不會和以前重複。
 */
export async function registerDevice(name: string, purpose: DevicePurpose): Promise<LocalDevice> {
  const work = (async () => {
    const snap = await getDocsFromServer(collection(main.db, 'devices'));
    const used = new Set(snap.docs.map((d) => d.id));
    const uid = main.auth.currentUser?.uid;
    if (!uid) throw new UserFacingError('請先登入');
    for (;;) {
      const code = nextDeviceCode(used);
      const ref = doc(main.db, 'devices', code);
      const claimed = await runTransaction(main.db, async (tx) => {
        if ((await tx.get(ref)).exists()) return false;
        const device: Device = { name, purpose, createdBy: uid };
        tx.set(ref, { ...device, ...mainStamp() });
        return true;
      });
      if (claimed) return { code, name, purpose };
      used.add(code);
    }
  })();
  const device = await withTimeout(work, TIMEOUT_MS, '網路太慢，裝置還沒設定好，請再試一次');
  localStorage.setItem(DEVICE_KEY, JSON.stringify(device));
  // 請瀏覽器不要自動清掉這台裝置上的資料（未同步的訂單會存在這裡）
  void navigator.storage?.persist?.();
  return device;
}
