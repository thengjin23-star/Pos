import { collection, doc, onSnapshot } from 'firebase/firestore';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_DAY_CUTOFF_MINUTES } from '../domain/businessDay';
import { bySort } from '../domain/sorting';
import type {
  Area,
  Category,
  MenuItem,
  OptionGroup,
  Role,
  StaffMember,
  StoreSettings,
  Table,
} from '../domain/types';
import { main } from '../firebase/client';

export type WithId<T> = T & { id: string };

interface Collections {
  areas: WithId<Area>[];
  tables: WithId<Table>[];
  categories: WithId<Category>[];
  menuItems: WithId<MenuItem>[];
  optionGroups: WithId<OptionGroup>[];
  staff: WithId<StaffMember>[];
}

interface Store extends Collections {
  settings: StoreSettings;
  /** 店主是否已經存過店家設定 */
  settingsSaved: boolean;
  ready: boolean;
  error: string | null;
}

const EMPTY: Collections = {
  areas: [],
  tables: [],
  categories: [],
  menuItems: [],
  optionGroups: [],
  staff: [],
};

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'C3 咖啡廳',
  dayCutoffMinutes: DEFAULT_DAY_CUTOFF_MINUTES,
  skipTables: false,
};

const StoreContext = createContext<Store | null>(null);

/**
 * 一登入就訂閱全部設定和菜單，存在裝置上。
 * 這樣斷網時菜單、桌位、員工名單都還在，而且店主改完馬上生效。
 */
export function StoreProvider({ role, children }: { role: Role; children: ReactNode }) {
  const [collections, setCollections] = useState<Collections>(EMPTY);
  const [settings, setSettings] = useState<StoreSettings | null | undefined>(undefined);
  const [loaded, setLoaded] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const names = useMemo(() => {
    const all = Object.keys(EMPTY) as (keyof Collections)[];
    return role === 'kitchen' ? all.filter((n) => n !== 'staff') : all;
  }, [role]);

  useEffect(() => {
    const onError = (name: string) => (e: { code?: string }) =>
      setError(`讀取資料失敗（${name}：${e.code ?? '不明'}），請重新整理`);
    const stops = names.map((name) =>
      onSnapshot(
        collection(main.db, name),
        (snap) => {
          const rows = snap.docs.map((d) => ({ ...d.data(), id: d.id }) as WithId<{ sort: number }>);
          setCollections((prev) => ({ ...prev, [name]: rows.sort(bySort) }));
          setLoaded((prev) => (prev.has(name) ? prev : new Set(prev).add(name)));
        },
        onError(name),
      ),
    );
    stops.push(
      onSnapshot(
        doc(main.db, 'settings', 'store'),
        (snap) => setSettings((snap.data() as StoreSettings | undefined) ?? null),
        onError('settings'),
      ),
    );
    return () => stops.forEach((stop) => stop());
  }, [names]);

  const value = useMemo<Store>(
    () => ({
      ...collections,
      settings: settings ?? DEFAULT_SETTINGS,
      settingsSaved: Boolean(settings),
      ready: settings !== undefined && names.every((n) => loaded.has(n)),
      error,
    }),
    [collections, settings, loaded, names, error],
  );
  return <StoreContext value={value}>{children}</StoreContext>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('StoreProvider 不存在');
  return store;
}
