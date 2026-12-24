import { useState } from 'react';
import { newId } from '../../data/actions';
import { useOwner } from '../../data/owner';
import { useStore, type WithId } from '../../data/store';
import { parseMoney } from '../../domain/money';
import { nextSort } from '../../domain/sorting';
import { STATIONS, type MenuItem, type Station } from '../../domain/types';
import { cleanName, isDuplicateName, nameError } from '../../domain/validation';
import { Button, FormDialog, Segmented, SelectField, TextField, useToast } from '../../ui/components';

export function ItemDialog({
  item,
  defaultCategoryId,
  onClose,
}: {
  item: WithId<MenuItem> | null;
  defaultCategoryId: string;
  onClose: () => void;
}) {
  const { categories, menuItems, optionGroups } = useStore();
  const { save } = useOwner();
  const toast = useToast();
  const groups = optionGroups.filter((g) => g.active);
  const [name, setName] = useState(item?.name ?? '');
  const [price, setPrice] = useState(item ? String(item.price) : '');
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? defaultCategoryId);
  // 新品項先帶入同分類最後一項的製作區，例如炸物幾乎都在 2 樓
  const [station, setStation] = useState<Station>(
    item?.station ??
      menuItems.filter((m) => m.active && m.categoryId === defaultCategoryId).at(-1)?.station ??
      'bar',
  );
  const [groupIds, setGroupIds] = useState<string[]>(item?.optionGroupIds ?? []);
  const [stopping, setStopping] = useState(false);

  const toggleGroup = (id: string) =>
    setGroupIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  const stop = async () => {
    if (!item) return;
    setStopping(true);
    try {
      await save([{ type: 'update', path: `menuItems/${item.id}`, data: { active: false } }]);
      toast.ok(`已停用「${item.name}」`);
      onClose();
    } catch (e) {
      toast.fail(e);
      setStopping(false);
    }
  };

  return (
    <FormDialog
      wide
      title={item ? `修改「${item.name}」` : '新增品項'}
      submitLabel={item ? '儲存' : '新增'}
      onClose={onClose}
      extraAction={
        item && (
          <Button variant="danger" onClick={() => void stop()} disabled={stopping}>
            停用這個品項
          </Button>
        )
      }
      onSubmit={async () => {
        const problem = nameError(name, '品名');
        if (problem) return problem;
        const amount = parseMoney(price);
        if (amount === null) return '價格請輸入 0 到 100,000 的整數';
        const siblings = menuItems.filter((m) => m.categoryId === categoryId);
        if (isDuplicateName(name, siblings, item?.id)) return `這個分類已經有「${cleanName(name)}」了`;
        const fields = {
          name: cleanName(name),
          price: amount,
          categoryId,
          station,
          // 照選項群組的順序存，點餐時的順序才固定
          optionGroupIds: groups.map((g) => g.id).filter((id) => groupIds.includes(id)),
        };
        await save([
          item
            ? {
                type: 'update',
                path: `menuItems/${item.id}`,
                data: item.categoryId === categoryId ? fields : { ...fields, sort: nextSort(siblings) },
              }
            : {
                type: 'set',
                path: `menuItems/${newId()}`,
                data: {
                  ...fields,
                  soldOut: false,
                  sort: nextSort(siblings),
                  active: true,
                  isSample: false,
                } satisfies MenuItem,
              },
        ]);
      }}
    >
      <div className="field-row">
        <TextField label="品名" value={name} onChange={setName} maxLength={30} />
        <TextField label="價格（元）" inputMode="numeric" value={price} onChange={setPrice} maxLength={8} />
      </div>
      <SelectField
        label="分類"
        value={categoryId}
        onChange={setCategoryId}
        options={categories.filter((c) => c.active).map((c) => ({ value: c.id, label: c.name }))}
      />
      <Segmented
        label="製作區"
        value={station}
        onChange={setStation}
        options={STATIONS.map((s) => ({ value: s.id, label: s.label }))}
      />
      <fieldset className="field">
        <legend>可以選的選項</legend>
        {groups.length === 0 ? (
          <p className="hint">還沒有選項群組。可以先存檔，之後到「選項」新增再回來勾選。</p>
        ) : (
          <div className="check-grid">
            {groups.map((g) => (
              <label key={g.id} className="check-tile">
                <input type="checkbox" checked={groupIds.includes(g.id)} onChange={() => toggleGroup(g.id)} />
                <span>
                  {g.name}
                  <span className="hint">{g.choices.map((c) => c.name).join('、')}</span>
                </span>
              </label>
            ))}
          </div>
        )}
      </fieldset>
      {item && <p className="hint">改名或改價只影響之後的點單，舊訂單不變。</p>}
    </FormDialog>
  );
}
