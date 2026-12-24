import { collection, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { createLogin } from '../../data/actions';
import { useOwner } from '../../data/owner';
import type { WithId } from '../../data/store';
import { ROLE_LABELS, type Role, type UserAccount } from '../../domain/types';
import { cleanName, loginNameError, nameError, passwordError } from '../../domain/validation';
import { errorMessage } from '../../firebase/errors';
import { Button, Chip, ErrorNote, FormDialog, Segmented, TextField, useToast } from '../../ui/components';

export function AccountSettings() {
  const { client, save } = useOwner();
  const toast = useToast();
  const [users, setUsers] = useState<WithId<UserAccount>[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const myUid = client.auth.currentUser?.uid;

  useEffect(
    () =>
      onSnapshot(
        collection(client.db, 'users'),
        (snap) => setUsers(snap.docs.map((d) => ({ ...(d.data() as UserAccount), id: d.id }))),
        (e) => setError(errorMessage(e)),
      ),
    [client],
  );

  const setActive = async (user: WithId<UserAccount>, active: boolean) => {
    try {
      await save([{ type: 'update', path: `users/${user.id}`, data: { active } }]);
      toast.ok(active ? `已恢復「${user.name}」` : `已停用「${user.name}」`);
    } catch (e) {
      toast.fail(e);
    }
  };

  return (
    <div className="stack">
      <p className="notice">
        登入帳號是給裝置用的：iPad 一個、2 樓手機一個。員工不用各自有帳號，用姓名和 PIN 分辨。
      </p>
      <div className="row">
        <Button variant="primary" onClick={() => setAdding(true)}>
          新增登入帳號
        </Button>
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
      {users === null ? (
        !error && <p className="loading">讀取中…</p>
      ) : (
        <ul className="card plain-list">
          {users.map((u) => (
            <li key={u.id} className="item-row">
              <span className="item-name">
                {u.name} <Chip tone={u.active ? 'accent' : 'neutral'}>{u.active ? ROLE_LABELS[u.role] : '已停用'}</Chip>
                <span className="hint">登入名稱：{u.loginName}</span>
              </span>
              {u.id === myUid ? (
                <span className="hint">你自己</span>
              ) : (
                <Button
                  variant={u.active ? 'quiet' : 'plain'}
                  onClick={() => void setActive(u, !u.active)}
                  aria-label={`${u.active ? '停用' : '恢復'} ${u.name}`}
                >
                  {u.active ? '停用' : '恢復'}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding && <NewAccountDialog users={users ?? []} onClose={() => setAdding(false)} />}
    </div>
  );
}

const PRESETS: Record<Role, { name: string; login: string }> = {
  staff: { name: '吧台 iPad', login: 'ipad' },
  kitchen: { name: '2 樓手機', login: 'floor2' },
  owner: { name: '店主', login: '' },
};

function NewAccountDialog({ users, onClose }: { users: WithId<UserAccount>[]; onClose: () => void }) {
  const { save } = useOwner();
  const toast = useToast();
  const [role, setRole] = useState<Role>('staff');
  const [name, setName] = useState(PRESETS.staff.name);
  const [loginName, setLoginName] = useState(PRESETS.staff.login);
  const [password, setPassword] = useState('');

  const pickRole = (next: Role) => {
    // 還是預設值才跟著換，不蓋掉已經自己輸入的內容
    if (name === PRESETS[role].name) setName(PRESETS[next].name);
    if (loginName === PRESETS[role].login) setLoginName(PRESETS[next].login);
    setRole(next);
  };

  return (
    <FormDialog
      title="新增登入帳號"
      submitLabel="新增"
      onClose={onClose}
      onSubmit={async () => {
        const login = loginName.trim().toLowerCase();
        const problem = nameError(name, '顯示名稱') ?? loginNameError(login) ?? passwordError(password);
        if (problem) return problem;
        if (users.some((u) => u.loginName === login)) return '這個登入名稱已經有人用了';
        const uid = await createLogin(login, password);
        if (users.some((u) => u.id === uid)) return '這個登入名稱已經有人用了';
        await save([
          {
            type: 'set',
            path: `users/${uid}`,
            data: { name: cleanName(name), loginName: login, role, active: true } satisfies UserAccount,
          },
        ]);
        toast.ok(`已新增「${cleanName(name)}」`);
      }}
    >
      <Segmented
        label="用途"
        value={role}
        onChange={pickRole}
        options={[
          { value: 'staff', label: '點餐主機' },
          { value: 'kitchen', label: '2 樓製作' },
          { value: 'owner', label: '店主' },
        ]}
      />
      {role === 'owner' && <p className="notice">店主帳號可以改菜單、看報表、作廢已結帳訂單，請只給信任的人。</p>}
      <TextField label="顯示名稱" value={name} onChange={setName} maxLength={30} />
      <TextField
        label="登入名稱"
        value={loginName}
        onChange={setLoginName}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        hint="用英文或數字就好，例如 ipad。店主帳號建議用 Email，忘記密碼時才能重設。"
      />
      <TextField
        label="密碼"
        type="password"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        hint="至少 8 個字。請記下來，之後裝置重新登入時會用到。"
      />
    </FormDialog>
  );
}
