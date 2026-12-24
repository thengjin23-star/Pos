import { useState } from 'react';
import { newId, setChoiceSoldOut } from '../../data/actions';
import { useOwner } from '../../data/owner';
import { useStore, type WithId } from '../../data/store';
import { formatDelta } from '../../domain/money';
import { nextSort } from '../../domain/sorting';
import type { OptionGroup } from '../../domain/types';
import {
  cleanName,
  isDuplicateName,
  nameError,
  normalizeDefaults,
  parseChoices,
  type ChoiceDraft,
} from '../../domain/validation';
import { UserFacingError } from '../../firebase/errors';
import { Button, Chip, Empty, FormDialog, SampleChip, Segmented, TextField, Toggle, useToast } from '../../ui/components';
import { SortableList } from '../../ui/SortableList';

export function OptionGroups() {
  const { optionGroups, menuItems } = useStore();
  const { isOwner, save } = useOwner();
  const toast = useToast();
  const [editing, setEditing] = useState<WithId<OptionGroup> | 'new' | null>(null);
  const active = optionGroups.filter((g) => g.active);
  const stopped = optionGroups.filter((g) => !g.active);

  const setActive = async (group: WithId<OptionGroup>, value: boolean) => {
    try {
      if (value && isDuplicateName(group.name, optionGroups, group.id)) {
        throw new UserFacingError(`已經有使用中的「${group.name}」，請先把它改名`);
      }
      await save([{ type: 'update', path: `optionGroups/${group.id}`, data: { active: value } }]);
      toast.ok(value ? `已恢復「${group.name}」` : `已停用「${group.name}」，品項不會再出現這組選項`);
    } catch (e) {
      toast.fail(e);
    }
  };

  const toggleSoldOut = (group: WithId<OptionGroup>, choiceId: string) => {
    const soldOut = group.soldOutChoiceIds.includes(choiceId)
      ? group.soldOutChoiceIds.filter((id) => id !== choiceId)
      : [...group.soldOutChoiceIds, choiceId];
    setChoiceSoldOut(group.id, soldOut).catch(toast.fail);
  };

  return (
    <div className="stack">
      {isOwner && (
        <div className="row">
          <Button variant="primary" onClick={() => setEditing('new')}>
            新增選項群組
          </Button>
        </div>
      )}
      {active.length === 0 ? (
        <Empty title="還沒有選項">
          <p>例如「冰熱」群組裡有冰、少冰、熱。建好後到品項裡勾選要用哪幾組。</p>
        </Empty>
      ) : (
        <SortableList
          items={active}
          disabled={!isOwner}
          label="選項群組"
          onReorder={(changes) =>
            save(changes.map((c) => ({ type: 'update', path: `optionGroups/${c.id}`, data: { sort: c.sort } })))
          }
          renderItem={(group, handle) => (
            <section className="card" aria-label={group.name}>
              <div className="area-head">
                {handle}
                <h2>
                  {group.name} {group.isSample && <SampleChip />}
                </h2>
                <Chip>{group.mode === 'single' ? '單選' : '可多選'}</Chip>
                {group.required && <Chip tone="accent">必選</Chip>}
                <span className="hint">
                  {menuItems.filter((m) => m.active && m.optionGroupIds.includes(group.id)).length} 個品項使用
                </span>
                <span className="spacer" />
                {isOwner && (
                  <>
                    <Button onClick={() => setEditing(group)} aria-label={`修改 ${group.name}`}>
                      修改
                    </Button>
                    <Button variant="quiet" onClick={() => void setActive(group, false)} aria-label={`停用 ${group.name}`}>
                      停用
                    </Button>
                  </>
                )}
              </div>
              <ul className="choice-list">
                {group.choices.map((c) => (
                  <li key={c.id} className={group.soldOutChoiceIds.includes(c.id) ? 'item-soldout' : undefined}>
                    <span className="item-name">
                      {c.name} <span className="price">{formatDelta(c.priceDelta)}</span>
                      {group.defaultChoiceIds.includes(c.id) && <Chip tone="accent">預設</Chip>}
                    </span>
                    <Toggle
                      label="售完"
                      checked={group.soldOutChoiceIds.includes(c.id)}
                      onChange={() => toggleSoldOut(group, c.id)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}
        />
      )}
      {isOwner && stopped.length > 0 && (
        <details className="card">
          <summary>已停用（{stopped.length}）</summary>
          <ul className="plain-list">
            {stopped.map((g) => (
              <li key={g.id} className="item-row">
                <span className="item-name">{g.name}</span>
                <Button onClick={() => void setActive(g, true)} aria-label={`恢復 ${g.name}`}>
                  恢復
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {editing && <OptionGroupDialog group={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

const blank = (): ChoiceDraft => ({ id: newId(), name: '', priceText: '' });

function OptionGroupDialog({ group, onClose }: { group: WithId<OptionGroup> | null; onClose: () => void }) {
  const { optionGroups } = useStore();
  const { save } = useOwner();
  const [name, setName] = useState(group?.name ?? '');
  const [mode, setMode] = useState<OptionGroup['mode']>(group?.mode ?? 'single');
  const [required, setRequired] = useState(group?.required ?? false);
  const [defaults, setDefaults] = useState<string[]>(group?.defaultChoiceIds ?? []);
  const [drafts, setDrafts] = useState<ChoiceDraft[]>(
    () =>
      group?.choices.map((c) => ({ id: c.id, name: c.name, priceText: c.priceDelta ? String(c.priceDelta) : '' })) ?? [
        blank(),
        blank(),
      ],
  );

  const change = (id: string, patch: Partial<ChoiceDraft>) =>
    setDrafts((list) => list.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const toggleDefault = (id: string) =>
    setDefaults((ids) => {
      if (ids.includes(id)) return ids.filter((x) => x !== id);
      return mode === 'single' ? [id] : [...ids, id];
    });

  return (
    <FormDialog
      wide
      title={group ? `修改「${group.name}」` : '新增選項群組'}
      submitLabel={group ? '儲存' : '新增'}
      onClose={onClose}
      onSubmit={async () => {
        const problem = nameError(name, '群組名稱');
        if (problem) return problem;
        if (isDuplicateName(name, optionGroups, group?.id)) return `已經有「${cleanName(name)}」了`;
        const parsed = parseChoices(drafts);
        if ('error' in parsed) return parsed.error;
        const fields = {
          name: cleanName(name),
          mode,
          required,
          choices: parsed.choices,
          defaultChoiceIds: normalizeDefaults({ mode, choices: parsed.choices, defaultChoiceIds: defaults }),
        };
        await save([
          group
            ? { type: 'update', path: `optionGroups/${group.id}`, data: fields }
            : {
                type: 'set',
                path: `optionGroups/${newId()}`,
                data: {
                  ...fields,
                  soldOutChoiceIds: [],
                  sort: nextSort(optionGroups),
                  active: true,
                  isSample: false,
                } satisfies OptionGroup,
              },
        ]);
      }}
    >
      <TextField label="群組名稱" placeholder="例如 冰熱、加料" value={name} onChange={setName} maxLength={30} />
      <div className="field-row">
        <Segmented
          label="可以選幾個"
          value={mode}
          onChange={(next) => {
            setMode(next);
            // 改成單選時只留第一個預設
            if (next === 'single') setDefaults((ids) => ids.slice(0, 1));
          }}
          options={[
            { value: 'single', label: '只能選一個' },
            { value: 'multi', label: '可以選多個' },
          ]}
        />
        <div className="field">
          <span className="field-label">點餐時</span>
          <Toggle label="一定要選" checked={required} onChange={setRequired} />
        </div>
      </div>
      <fieldset className="field">
        <legend>選項</legend>
        <p className="hint">加價留空白就是不加價，也可以輸入負數（例如自備杯 -5）。「預設」是點餐時先幫你選好的。</p>
        <ul className="choice-editor">
          {drafts.map((d, i) => (
            <li key={d.id}>
              <input
                aria-label={`第 ${i + 1} 個選項名稱`}
                placeholder="選項名稱"
                value={d.name}
                maxLength={30}
                onChange={(e) => change(d.id, { name: e.target.value })}
              />
              <input
                aria-label={`第 ${i + 1} 個選項加價`}
                placeholder="加價"
                value={d.priceText}
                maxLength={8}
                onChange={(e) => change(d.id, { priceText: e.target.value })}
              />
              <Toggle label="預設" checked={defaults.includes(d.id)} onChange={() => toggleDefault(d.id)} />
              <Button
                variant="quiet"
                onClick={() => setDrafts((list) => list.filter((x) => x.id !== d.id))}
                aria-label={`移除第 ${i + 1} 個選項`}
              >
                移除
              </Button>
            </li>
          ))}
        </ul>
        <Button onClick={() => setDrafts((list) => [...list, blank()])} disabled={drafts.length >= 30}>
          再加一個選項
        </Button>
      </fieldset>
    </FormDialog>
  );
}
