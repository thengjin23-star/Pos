import { useState } from 'react';
import type { LocalDevice } from '../data/actions';
import { useOwner } from '../data/owner';
import { logout, useSession } from '../data/session';
import { useStore } from '../data/store';
import type { UserAccount } from '../domain/types';
import { APP_ENV, ENV_LABEL } from '../firebase/env';
import { Button, Chip, ErrorNote, FormDialog, TextField } from '../ui/components';
import { useHashRoute } from '../ui/useHashRoute';
import { HomePage } from './HomePage';
import { MenuPage } from './menu/MenuPage';
import { SettingsPage } from './settings/SettingsPage';

const NAV = [
  { path: '', label: '桌位', icon: 'M3 9h18M5 9v10M19 9v10M8 5h8' },
  { path: 'menu', label: '菜單', icon: 'M5 4h14v16H5zM9 9h6M9 13h6' },
  { path: 'settings', label: '設定', icon: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6' },
];

export function Shell({ account, device }: { account: UserAccount; device: LocalDevice | null }) {
  const route = useHashRoute();
  const { ready, error, settings } = useStore();
  const { online } = useSession();
  const owner = useOwner();
  const [askOwner, setAskOwner] = useState(false);
  const section = route.split('/')[0] ?? '';

  if (account.role === 'kitchen') return <KitchenPlaceholder online={online} />;

  return (
    <div className={`shell ${owner.isTemporary ? 'shell-owner' : ''}`}>
      <OfflineBar online={online} />
      <header className="topbar">
        <strong className="store-name">{settings.storeName}</strong>
        {ENV_LABEL[APP_ENV] && <Chip tone="sample">{ENV_LABEL[APP_ENV]}</Chip>}
        {device && (
          <span className="topbar-device">
            {device.code}・{device.name}
          </span>
        )}
        <span className="spacer" />
        {owner.isTemporary ? (
          <>
            <span className="owner-flag">店主模式</span>
            <Button onClick={() => void owner.leave()}>離開</Button>
          </>
        ) : owner.isOwner ? (
          <span className="topbar-device">{account.name}</span>
        ) : (
          <Button onClick={() => setAskOwner(true)} disabled={!online}>
            店主模式
          </Button>
        )}
      </header>
      <nav className="nav" aria-label="主選單">
        {NAV.map((n) => (
          <a key={n.path} href={`#/${n.path}`} aria-current={section === n.path ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
              <path d={n.icon} />
            </svg>
            {n.label}
          </a>
        ))}
      </nav>
      <main className="content">
        {error && <ErrorNote>{error}</ErrorNote>}
        {!ready ? (
          !error && <p className="loading">讀取中…</p>
        ) : section === 'menu' ? (
          <MenuPage />
        ) : section === 'settings' ? (
          <SettingsPage route={route} device={device} />
        ) : (
          <HomePage />
        )}
      </main>
      {askOwner && <OwnerLogin onClose={() => setAskOwner(false)} />}
    </div>
  );
}

export function OfflineBar({ online }: { online: boolean }) {
  return (
    <div role="alert" className="offline-slot">
      {!online && <p className="offline-bar">離線中，2 樓收不到單，請口頭通知</p>}
    </div>
  );
}

function OwnerLogin({ onClose }: { onClose: () => void }) {
  const { enter } = useOwner();
  const [loginName, setLoginName] = useState('');
  const [password, setPassword] = useState('');
  return (
    <FormDialog
      title="進入店主模式"
      submitLabel="進入"
      onClose={onClose}
      onSubmit={async () => {
        if (!loginName.trim() || !password) return '請輸入店主的登入名稱和密碼';
        await enter(loginName, password);
      }}
    >
      <TextField
        label="店主登入名稱"
        value={loginName}
        onChange={setLoginName}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
      />
      <TextField
        label="密碼"
        type="password"
        value={password}
        onChange={setPassword}
        autoComplete="off"
        hint="閒置 5 分鐘會自動離開店主模式。iPad 平常的登入不受影響。"
      />
    </FormDialog>
  );
}

function KitchenPlaceholder({ online }: { online: boolean }) {
  return (
    <>
      <OfflineBar online={online} />
      <main className="center-page">
        <div className="card login-card">
          <h1>2 樓製作畫面</h1>
          <p>登入成功。待製作清單會在第 3 階段開放。</p>
          <Button onClick={() => void logout()}>登出</Button>
        </div>
      </main>
    </>
  );
}
