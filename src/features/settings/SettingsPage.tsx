import { useState } from 'react';
import type { LocalDevice } from '../../data/actions';
import { useOwner } from '../../data/owner';
import { logout, useSession } from '../../data/session';
import { useStore } from '../../data/store';
import { businessDateOf, formatBusinessDate, formatCutoff, MAX_DAY_CUTOFF_MINUTES } from '../../domain/businessDay';
import { cleanName, nameError } from '../../domain/validation';
import { errorMessage } from '../../firebase/errors';
import { Button, Dialog, ErrorNote, SelectField, TextField, useToast } from '../../ui/components';
import { useAppUpdate } from '../../ui/useAppUpdate';
import { AccountSettings } from './AccountSettings';
import { StaffSettings } from './StaffSettings';
import { TableSettings } from './TableSettings';

const TABS = [
  { path: 'store', label: '店家', ownerOnly: true },
  { path: 'tables', label: '桌位', ownerOnly: true },
  { path: 'staff', label: '員工和 PIN', ownerOnly: true },
  { path: 'accounts', label: '登入帳號', ownerOnly: true },
  { path: 'device', label: '這台裝置', ownerOnly: false },
];

export function SettingsPage({ route, device }: { route: string; device: LocalDevice | null }) {
  const { isOwner } = useOwner();
  const tabs = TABS.filter((t) => isOwner || !t.ownerOnly);
  const tab = tabs.find((t) => t.path === route.split('/')[1]) ?? tabs[0]!;
  return (
    <div className="page">
      <h1>設定</h1>
      {!isOwner && <p className="notice">桌位、員工、換日時間等設定限店主。請先按右上角的「店主模式」。</p>}
      {tabs.length > 1 && (
        <nav className="tabs" aria-label="設定項目">
          {tabs.map((t) => (
            <a key={t.path} href={`#/settings/${t.path}`} aria-current={t === tab ? 'page' : undefined}>
              {t.label}
            </a>
          ))}
        </nav>
      )}
      {tab.path === 'store' && <StoreSettingsForm />}
      {tab.path === 'tables' && <TableSettings />}
      {tab.path === 'staff' && <StaffSettings />}
      {tab.path === 'accounts' && <AccountSettings />}
      {tab.path === 'device' && <DeviceSettings device={device} />}
    </div>
  );
}

const CUTOFF_OPTIONS = Array.from({ length: MAX_DAY_CUTOFF_MINUTES / 30 + 1 }, (_, i) => ({
  value: String(i * 30),
  label: formatCutoff(i * 30),
}));

function StoreSettingsForm() {
  const { settings, settingsSaved } = useStore();
  const { save } = useOwner();
  const toast = useToast();
  const [name, setName] = useState(settings.storeName);
  const [cutoff, setCutoff] = useState(settings.dayCutoffMinutes);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = !settingsSaved || cleanName(name) !== settings.storeName || cutoff !== settings.dayCutoffMinutes;

  const submit = async () => {
    const problem = nameError(name, '店名');
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      await save([
        {
          type: 'set',
          path: 'settings/store',
          data: { ...settings, storeName: cleanName(name), dayCutoffMinutes: cutoff },
        },
      ]);
      toast.ok('已儲存');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card form-card">
      <TextField label="店名" value={name} onChange={setName} maxLength={30} />
      <SelectField
        label="換日時間"
        value={String(cutoff)}
        options={CUTOFF_OPTIONS}
        onChange={(v) => setCutoff(Number(v))}
        hint={
          <>
            這個時間以前的帳算前一天。照這個設定，現在是{' '}
            <strong>{formatBusinessDate(businessDateOf(Date.now(), cutoff))}</strong>
            的營業日。改了只影響之後的訂單。
          </>
        }
      />
      {error && <ErrorNote>{error}</ErrorNote>}
      <Button variant="primary" onClick={submit} disabled={busy || !changed}>
        {busy ? '儲存中…' : changed ? '儲存' : '已儲存'}
      </Button>
    </section>
  );
}

function DeviceSettings({ device }: { device: LocalDevice | null }) {
  const update = useAppUpdate();
  const toast = useToast();
  const { state, online } = useSession();
  const [confirmLogout, setConfirmLogout] = useState(false);

  const check = async () => {
    try {
      if (!(await update.check())) toast.ok('已經是最新版');
    } catch (e) {
      toast.fail(e);
    }
  };

  return (
    <section className="card form-card">
      <dl className="facts">
        {device && (
          <>
            <dt>裝置代號</dt>
            <dd>
              {device.code}（{device.name}）
            </dd>
          </>
        )}
        <dt>登入帳號</dt>
        <dd>{state.status === 'ready' ? state.account.name : ''}</dd>
        <dt>連線狀態</dt>
        <dd>{online ? '已連線' : '離線中'}</dd>
        <dt>App 版本</dt>
        <dd>{update.buildId}</dd>
      </dl>
      {update.updateReady ? (
        <div className="notice">
          <p>有新版可以更新。更新時畫面會重新載入，請在沒有客人時再按。</p>
          <Button variant="primary" onClick={() => void update.apply()}>
            立即更新
          </Button>
        </div>
      ) : (
        <Button onClick={check} disabled={update.checking || !online}>
          {update.checking ? '檢查中…' : '檢查更新'}
        </Button>
      )}
      <Button variant="danger" onClick={() => setConfirmLogout(true)}>
        登出這台裝置
      </Button>
      {confirmLogout && (
        <Dialog title="要登出嗎？" onClose={() => setConfirmLogout(false)}>
          <p>登出後要有網路才能再登入。營業中請不要登出。</p>
          <div className="dialog-actions">
            <span className="spacer" />
            <Button onClick={() => setConfirmLogout(false)}>取消</Button>
            <Button variant="danger" onClick={() => void logout()}>
              登出
            </Button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
