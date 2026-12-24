import { useState } from 'react';
import { newId } from '../../data/actions';
import { useOwner } from '../../data/owner';
import { useStore, type WithId } from '../../data/store';
import { hashPin, isValidPin } from '../../domain/pin';
import { toHalfWidth } from '../../domain/money';
import { nextSort } from '../../domain/sorting';
import type { StaffMember } from '../../domain/types';
import { cleanName, isDuplicateName, nameError } from '../../domain/validation';
import { Button, Chip, Empty, FormDialog, TextField, useToast } from '../../ui/components';
import { SortableList } from '../../ui/SortableList';

export function StaffSettings() {
  const { staff } = useStore();
  const { save } = useOwner();
  const toast = useToast();
  const [editing, setEditing] = useState<WithId<StaffMember> | 'new' | null>(null);
  const active = staff.filter((s) => s.active);
  const stopped = staff.filter((s) => !s.active);

  const setActive = async (member: WithId<StaffMember>, value: boolean) => {
    try {
      await save([{ type: 'update', path: `staff/${member.id}`, data: { active: value } }]);
      toast.ok(value ? `已恢復「${member.name}」` : `已停用「${member.name}」`);
    } catch (e) {
      toast.fail(e);
    }
  };

  return (
    <div className="stack">
      <p className="notice">
        作廢、折扣、日結時要選姓名並輸入 PIN，用來記錄是誰操作。PIN 不是安全機制，權限仍依登入帳號判斷。
      </p>
      <div className="row">
        <Button variant="primary" onClick={() => setEditing('new')}>
          新增員工
        </Button>
      </div>
      {active.length === 0 ? (
        <Empty title="還沒有員工">
          <p>店主自己也要加進來，作廢和日結時才選得到名字。</p>
        </Empty>
      ) : (
        <section className="card">
          <SortableList
            items={active}
            label="員工"
            onReorder={(changes) =>
              save(changes.map((c) => ({ type: 'update', path: `staff/${c.id}`, data: { sort: c.sort } })))
            }
            renderItem={(member, handle) => (
              <div className="item-row">
                {handle}
                <span className="item-name">{member.name}</span>
                <span className="item-actions">
                  <Button onClick={() => setEditing(member)} aria-label={`修改 ${member.name}`}>
                    修改
                  </Button>
                  <Button variant="quiet" onClick={() => void setActive(member, false)} aria-label={`停用 ${member.name}`}>
                    停用
                  </Button>
                </span>
              </div>
            )}
          />
        </section>
      )}
      {stopped.length > 0 && (
        <details className="card">
          <summary>已停用（{stopped.length}）</summary>
          <ul className="plain-list">
            {stopped.map((m) => (
              <li key={m.id} className="item-row">
                <span className="item-name">
                  {m.name} <Chip>已停用</Chip>
                </span>
                <Button onClick={() => void setActive(m, true)} aria-label={`恢復 ${m.name}`}>
                  恢復
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {editing && <StaffDialog member={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function StaffDialog({ member, onClose }: { member: WithId<StaffMember> | null; onClose: () => void }) {
  const { staff } = useStore();
  const { save } = useOwner();
  const [name, setName] = useState(member?.name ?? '');
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');

  return (
    <FormDialog
      title={member ? `修改「${member.name}」` : '新增員工'}
      submitLabel={member ? '儲存' : '新增'}
      onClose={onClose}
      onSubmit={async () => {
        const problem = nameError(name, '姓名');
        if (problem) return problem;
        if (isDuplicateName(name, staff, member?.id)) return `已經有「${cleanName(name)}」了，請加上可以分辨的字`;
        if (!member || pin || again) {
          if (!isValidPin(pin)) return 'PIN 請輸入 4 位數字';
          if (pin !== again) return '兩次輸入的 PIN 不一樣';
        }
        const pinFields = pin ? await hashPin(pin) : {};
        await save([
          member
            ? { type: 'update', path: `staff/${member.id}`, data: { name: cleanName(name), ...pinFields } }
            : {
                type: 'set',
                path: `staff/${newId()}`,
                data: { name: cleanName(name), ...pinFields, active: true, sort: nextSort(staff) },
              },
        ]);
      }}
    >
      <TextField label="姓名" value={name} onChange={setName} maxLength={30} />
      <div className="field-row">
        <TextField
          label={member ? '新的 PIN' : 'PIN（4 位數字）'}
          type="password"
          inputMode="numeric"
          maxLength={4}
          value={pin}
          onChange={(v) => setPin(toHalfWidth(v))}
          autoComplete="new-password"
          hint={member ? '不改就留空白' : undefined}
        />
        <TextField
          label="再輸入一次"
          type="password"
          inputMode="numeric"
          maxLength={4}
          value={again}
          onChange={(v) => setAgain(toHalfWidth(v))}
          autoComplete="new-password"
        />
      </div>
    </FormDialog>
  );
}
