import { useState, type FormEvent } from 'react';
import { login, logout } from '../data/session';
import { APP_ENV, ENV_LABEL } from '../firebase/env';
import { errorMessage } from '../firebase/errors';
import { Button, Chip, ErrorNote, TextField } from '../ui/components';

export function LoginPage() {
  const [loginName, setLoginName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!loginName.trim() || !password) return setError('請輸入登入名稱和密碼');
    setBusy(true);
    setError(null);
    try {
      await login(loginName, password);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <main className="center-page">
      <form className="card login-card" onSubmit={submit} noValidate>
        <img src="/icon-192.png" alt="" width="72" height="72" />
        <h1>C3 POS {ENV_LABEL[APP_ENV] && <Chip tone="sample">{ENV_LABEL[APP_ENV]}</Chip>}</h1>
        <TextField
          label="登入名稱"
          hint="店主用 Email；店內裝置用店主設定的名稱"
          value={loginName}
          onChange={setLoginName}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        <TextField
          label="密碼"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? '登入中…' : '登入'}
        </Button>
      </form>
    </main>
  );
}

export function NoAccessPage({ uid }: { uid: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <main className="center-page">
      <div className="card login-card">
        <h1>這個帳號還不能使用</h1>
        <p>帳號還沒有設定權限，或已經被店主停用。請店主到「設定、登入帳號」確認。</p>
        <p className="hint">第一次建立店主帳號時，請把下面這串使用者 UID 填到 Firebase，步驟在設定說明裡。</p>
        <code className="uid">{uid}</code>
        <div className="row">
          <Button
            onClick={() => navigator.clipboard.writeText(uid).then(() => setCopied(true), () => setCopied(false))}
          >
            {copied ? '已複製' : '複製 UID'}
          </Button>
          <Button onClick={() => void logout()}>登出</Button>
        </div>
      </div>
    </main>
  );
}

export function NeedsNetworkPage() {
  return (
    <main className="center-page">
      <div className="card login-card">
        <h1>第一次使用需要網路</h1>
        <p>這台裝置還沒有下載過資料。連上 Wi-Fi 後會自動繼續，之後斷網也能使用。</p>
        <Button onClick={() => void logout()}>登出</Button>
      </div>
    </main>
  );
}
