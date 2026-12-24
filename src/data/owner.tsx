import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, getDocFromServer, runTransaction, serverTimestamp } from 'firebase/firestore';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { UserAccount } from '../domain/types';
import { toLoginEmail } from '../domain/validation';
import { main, ownerClient, type Client } from '../firebase/client';
import { UserFacingError, withTimeout } from '../firebase/errors';
import { useSession } from './session';

export interface Write {
  type: 'set' | 'update';
  path: string;
  data: Record<string, unknown>;
}

interface OwnerAccess {
  /** 目前能不能做店主操作 */
  isOwner: boolean;
  /** 店主是在員工的 iPad 上臨時登入（要顯示「離開店主模式」） */
  isTemporary: boolean;
  enter: (loginName: string, password: string) => Promise<void>;
  leave: () => Promise<void>;
  /**
   * 以店主身分存檔。全部成功或全部失敗，並等伺服器確認。
   * 用 transaction 是刻意的：斷網時會直接失敗，不會留下「以為存好了」的菜單修改。
   * 點單和結帳不能用這個函式。
   */
  save: (writes: Write[]) => Promise<void>;
  client: Client;
}

const OwnerContext = createContext<OwnerAccess | null>(null);

export const OWNER_IDLE_MS = 5 * 60 * 1000;
const TIMEOUT_MS = 15_000;

export function OwnerProvider({ children }: { children: ReactNode }) {
  const { state } = useSession();
  const mainIsOwner = state.status === 'ready' && state.account.role === 'owner';
  const [temporary, setTemporary] = useState(false);

  const leave = useCallback(async () => {
    setTemporary(false);
    await signOut(ownerClient().auth);
  }, []);

  const enter = useCallback(async (loginName: string, password: string) => {
    const client = ownerClient();
    const work = (async () => {
      const { user } = await signInWithEmailAndPassword(client.auth, toLoginEmail(loginName), password);
      const snap = await getDocFromServer(doc(client.db, 'users', user.uid));
      const account = snap.data() as UserAccount | undefined;
      if (!account?.active || account.role !== 'owner') {
        await signOut(client.auth);
        throw new UserFacingError('這不是店主帳號');
      }
    })();
    await withTimeout(work, TIMEOUT_MS, '登入逾時，請檢查網路');
    setTemporary(true);
  }, []);

  // 換了平常的登入帳號，店主模式一定要跟著結束
  const uid = state.status === 'ready' ? state.uid : null;
  useEffect(() => {
    if (temporary && !uid) void leave();
  }, [temporary, uid, leave]);

  // 閒置 5 分鐘自動離開，避免店主走開後員工用店主權限操作
  useEffect(() => {
    if (!temporary) return;
    let deadline = Date.now() + OWNER_IDLE_MS;
    const touch = () => (deadline = Date.now() + OWNER_IDLE_MS);
    const timer = setInterval(() => Date.now() >= deadline && void leave(), 5_000);
    window.addEventListener('pointerdown', touch, true);
    window.addEventListener('keydown', touch, true);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pointerdown', touch, true);
      window.removeEventListener('keydown', touch, true);
    };
  }, [temporary, leave]);

  const isOwner = mainIsOwner || temporary;

  const save = useCallback(
    async (writes: Write[]) => {
      if (writes.length === 0) return;
      const client = mainIsOwner ? main : ownerClient();
      const user = client.auth.currentUser;
      if (!isOwner || !user) throw new UserFacingError('請先進入店主模式');
      const stamp = { updatedAt: serverTimestamp(), updatedBy: user.uid };
      const work = runTransaction(client.db, async (tx) => {
        for (const w of writes) {
          const ref = doc(client.db, w.path);
          if (w.type === 'set') tx.set(ref, { ...w.data, ...stamp });
          else tx.update(ref, { ...w.data, ...stamp });
        }
      });
      await withTimeout(work, TIMEOUT_MS, '網路太慢，不確定有沒有存好，請稍後確認內容');
    },
    [isOwner, mainIsOwner],
  );

  const value = useMemo<OwnerAccess>(
    () => ({
      isOwner,
      isTemporary: temporary && !mainIsOwner,
      enter,
      leave,
      save,
      client: mainIsOwner ? main : ownerClient(),
    }),
    [isOwner, temporary, mainIsOwner, enter, leave, save],
  );
  return <OwnerContext value={value}>{children}</OwnerContext>;
}

export function useOwner(): OwnerAccess {
  const owner = useContext(OwnerContext);
  if (!owner) throw new Error('OwnerProvider 不存在');
  return owner;
}
