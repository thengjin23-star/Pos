import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { UserAccount } from '../domain/types';
import { toLoginEmail } from '../domain/validation';
import { main } from '../firebase/client';
import { withTimeout } from '../firebase/errors';

type AccountState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  /** 登入成功，但還沒有被店主設定權限 */
  | { status: 'noAccess'; uid: string }
  /** 沒網路，而且這台裝置從來沒讀過這個帳號的資料 */
  | { status: 'needsNetwork' }
  | { status: 'ready'; uid: string; account: UserAccount };

interface Session {
  state: AccountState;
  /** 目前是否連得上伺服器 */
  online: boolean;
}

const SessionContext = createContext<Session | null>(null);

/** 剛開啟時會先讀到本機資料，等這段時間還沒連上才算離線，避免畫面閃一下 */
const OFFLINE_GRACE_MS = 4000;

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [state, setState] = useState<AccountState>({ status: 'loading' });
  const [fromServer, setFromServer] = useState(false);
  const [graceOver, setGraceOver] = useState(false);
  const [browserOnline, setBrowserOnline] = useState(navigator.onLine);

  useEffect(() => onAuthStateChanged(main.auth, setUser), []);

  useEffect(() => {
    const update = () => setBrowserOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  useEffect(() => {
    if (user === undefined) return;
    if (user === null) {
      setState({ status: 'signedOut' });
      return;
    }
    setState({ status: 'loading' });
    return onSnapshot(
      doc(main.db, 'users', user.uid),
      { includeMetadataChanges: true },
      (snap) => {
        setFromServer(!snap.metadata.fromCache);
        const account = snap.data() as UserAccount | undefined;
        if (account?.active) setState({ status: 'ready', uid: user.uid, account });
        else if (!snap.metadata.fromCache || account) setState({ status: 'noAccess', uid: user.uid });
        else setState({ status: 'needsNetwork' });
      },
      () => setState({ status: 'noAccess', uid: user.uid }),
    );
  }, [user]);

  useEffect(() => {
    if (fromServer) {
      setGraceOver(false);
      return;
    }
    const timer = setTimeout(() => setGraceOver(true), OFFLINE_GRACE_MS);
    return () => clearTimeout(timer);
  }, [fromServer]);

  const online = browserOnline && (fromServer || !graceOver);
  const value = useMemo(() => ({ state, online }), [state, online]);
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('SessionProvider 不存在');
  return session;
}

export async function login(loginName: string, password: string) {
  await withTimeout(
    signInWithEmailAndPassword(main.auth, toLoginEmail(loginName), password),
    15_000,
    '登入逾時，請檢查網路',
  );
}

export async function logout() {
  await signOut(main.auth);
}
