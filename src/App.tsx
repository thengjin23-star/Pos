import { useState } from 'react';
import { readLocalDevice, type LocalDevice } from './data/actions';
import { OwnerProvider } from './data/owner';
import { SessionProvider, useSession } from './data/session';
import { StoreProvider } from './data/store';
import type { UserAccount } from './domain/types';
import { DeviceSetupPage } from './features/DeviceSetupPage';
import { LoginPage, NeedsNetworkPage, NoAccessPage } from './features/LoginPage';
import { Shell } from './features/Shell';
import { ToastProvider } from './ui/components';

export function App() {
  return (
    <ToastProvider>
      <SessionProvider>
        <Gate />
      </SessionProvider>
    </ToastProvider>
  );
}

function Gate() {
  const { state } = useSession();
  switch (state.status) {
    case 'loading':
      return <p className="loading">讀取中…</p>;
    case 'signedOut':
      return <LoginPage />;
    case 'noAccess':
      return <NoAccessPage uid={state.uid} />;
    case 'needsNetwork':
      return <NeedsNetworkPage />;
    case 'ready':
      return <SignedIn key={state.uid} account={state.account} />;
  }
}

function SignedIn({ account }: { account: UserAccount }) {
  const [device, setDevice] = useState<LocalDevice | null>(readLocalDevice);
  // 只有會點餐的裝置需要代號（單號會用到）
  if (account.role === 'staff' && !device) return <DeviceSetupPage onDone={setDevice} />;
  return (
    <OwnerProvider>
      <StoreProvider role={account.role}>
        <Shell account={account} device={account.role === 'staff' ? device : null} />
      </StoreProvider>
    </OwnerProvider>
  );
}
