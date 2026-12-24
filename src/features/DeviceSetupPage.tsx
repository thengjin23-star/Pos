import { useState, type FormEvent } from 'react';
import { registerDevice, type LocalDevice } from '../data/actions';
import { logout } from '../data/session';
import { cleanName, nameError } from '../domain/validation';
import { errorMessage } from '../firebase/errors';
import { Button, ErrorNote, TextField } from '../ui/components';

export function DeviceSetupPage({ onDone }: { onDone: (device: LocalDevice) => void }) {
  const [name, setName] = useState('吧台 iPad');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = nameError(name, '裝置名稱');
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      onDone(await registerDevice(cleanName(name), 'pos'));
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <main className="center-page">
      <form className="card login-card" onSubmit={submit} noValidate>
        <h1>設定這台點餐主機</h1>
        <p>
          系統會給這台裝置一個代號（例如 A），放在單號最前面，斷網時單號也不會重複。只需要設定一次。
        </p>
        <TextField label="裝置名稱" value={name} onChange={setName} maxLength={30} />
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? '設定中…' : '完成設定'}
        </Button>
        <Button variant="quiet" onClick={() => void logout()} disabled={busy}>
          改用其他帳號登入
        </Button>
      </form>
    </main>
  );
}
