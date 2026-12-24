import { useState, type ReactNode } from 'react';
import { newId, setItemSoldOut } from '../../data/actions';
import { useOwner } from '../../data/owner';
import { hasSamples } from '../../data/sampleCheck';
import { useStore, type WithId } from '../../data/store';
import { formatMoney } from '../../domain/money';
import { nextSort } from '../../domain/sorting';
import { STATIONS, type Category, type MenuItem } from '../../domain/types';
import { cleanName, isDuplicateName, nameError } from '../../domain/validation';
import { UserFacingError } from '../../firebase/errors';
import { Button, Chip, Empty, FormDialog, SampleChip, TextField, Toggle, useToast } from '../../ui/components';
import { SortableList } from '../../ui/SortableList';
import { ItemDialog } from './ItemDialog';
import { OptionGroups } from './OptionGroups';

const stationLabel = (id: string) => STATIONS.find((s) => s.id === id)?.label ?? id;

export function MenuPage() {
  const { isOwner } = useOwner();
  const [tab, setTab] = useState<'items' | 'options'>('items');
  return (
    <div className="page">
      <h1>菜單</h1>
      {!isOwner && <p className="notice">員工可以標示售完。要改品名、價格或選項，請先按右上角的「店主模式」。</p>}
      <div className="tabs" role="tablist" aria-label="菜單內容">
        <button type="button" role="tab" aria-selected={tab === 'items'} onClick={() => setTab('items')}>
          品項
        </button>
        <button type="button" role="tab" aria-selected={tab === 'options'} onClick={() => setTab('options')}>
          選項（冰熱、甜度、加料）
        </button>
      </div>
      {tab === 'items' ? <Items /> : <OptionGroups />}
    </div>
  );
}

type Editing =
  | { kind: 'item'; item: WithId<MenuItem> | null }
  | { kind: 'category'; category: WithId<Category> | null }
  | null;

function Items() {
  const { categories, menuItems, optionGroups, areas, tables } = useStore();
  const { isOwner, save } = useOwner();
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const [loadingSample, setLoadingSample] = useState(false);

  const activeCategories = categories.filter((c) => c.active);
  const selected = activeCategories.find((c) => c.id === selectedId) ?? activeCategories[0];
  const inCategory = menuItems.filter((m) => m.categoryId === selected?.id);
  const items = inCategory.filter((m) => m.active);
  const stoppedItems = inCategory.filter((m) => !m.active);
  const stoppedCategories = categories.filter((c) => !c.active);

  const run = async (work: () => Promise<void>, done?: string) => {
    try {
      await work();
      if (done) toast.ok(done);
    } catch (e) {
      toast.fail(e);
    }
  };

  // 正式版在建置時就會整段移除，不可能把假資料放進正式店面
  const loadSamples = () =>
    run(async () => {
      if (import.meta.env.VITE_APP_ENV === 'production') return;
      setLoadingSample(true);
      try {
        const { sampleWrites } = await import('../../data/sampleData');
        await save(sampleWrites());
      } finally {
        setLoadingSample(false);
      }
    }, '已載入範例菜單和桌位');

  const sampleButton = import.meta.env.VITE_APP_ENV !== 'production' &&
    isOwner &&
    !hasSamples(categories, menuItems, optionGroups, areas, tables) && (
      <Button onClick={() => void loadSamples()} disabled={loadingSample}>
        {loadingSample ? '載入中…' : '載入範例菜單和桌位'}
      </Button>
    );

  const stopCategory = (category: WithId<Category>) =>
    run(async () => {
      if (items.length > 0) {
        throw new UserFacingError(`「${category.name}」還有 ${items.length} 個品項，請先移到其他分類或停用`);
      }
      await save([{ type: 'update', path: `categories/${category.id}`, data: { active: false } }]);
    }, `已停用「${category.name}」`);

  const restore = (path: 'categories' | 'menuItems', id: string, name: string) =>
    run(async () => {
      const siblings = path === 'categories' ? categories : inCategory;
      if (isDuplicateName(name, siblings, id)) {
        throw new UserFacingError(`已經有使用中的「${name}」，請先把它改名`);
      }
      await save([{ type: 'update', path: `${path}/${id}`, data: { active: true } }]);
    }, `已恢復「${name}」`);

  const renderItem = (item: WithId<MenuItem>, handle: ReactNode) => (
    <div className={`item-row ${item.soldOut ? 'item-soldout' : ''}`}>
      {handle}
      <span className="item-name">
        {item.name} {item.isSample && <SampleChip />}
        <span className="hint">
          {stationLabel(item.station)}
          {item.optionGroupIds
            .map((id) => optionGroups.find((g) => g.id === id && g.active)?.name)
            .filter(Boolean)
            .map((name) => `・${name}`)
            .join('')}
        </span>
      </span>
      <span className="price">{formatMoney(item.price)}</span>
      <span className="item-actions">
        <Toggle
          label="售完"
          checked={item.soldOut}
          onChange={(soldOut) => {
            // 不等伺服器回應，斷網也能標；被拒絕時才提示
            setItemSoldOut(item.id, soldOut).catch(toast.fail);
          }}
        />
        {isOwner && (
          <Button onClick={() => setEditing({ kind: 'item', item })} aria-label={`修改 ${item.name}`}>
            修改
          </Button>
        )}
      </span>
    </div>
  );

  return (
    <>
      {activeCategories.length === 0 ? (
        <Empty title="還沒有菜單">
          {isOwner ? (
            <div className="row row-center">
              <Button variant="primary" onClick={() => setEditing({ kind: 'category', category: null })}>
                新增第一個分類
              </Button>
              {sampleButton}
            </div>
          ) : (
            <p>請店主先建立菜單。</p>
          )}
        </Empty>
      ) : (
        <div className="menu-layout">
          <aside className="card category-list" aria-label="分類">
            <SortableList
              items={activeCategories}
              disabled={!isOwner}
              label="分類"
              onReorder={(changes) =>
                save(changes.map((c) => ({ type: 'update', path: `categories/${c.id}`, data: { sort: c.sort } })))
              }
              renderItem={(category, handle) => (
                <div className="category-row">
                  {handle}
                  <button
                    type="button"
                    className="category-button"
                    aria-pressed={category.id === selected?.id}
                    onClick={() => setSelectedId(category.id)}
                  >
                    {category.name}
                  </button>
                </div>
              )}
            />
            {isOwner && (
              <Button onClick={() => setEditing({ kind: 'category', category: null })}>新增分類</Button>
            )}
          </aside>
          {selected && (
            <section className="card" aria-label={`${selected.name}的品項`}>
              <div className="area-head">
                <h2>
                  {selected.name} {selected.isSample && <SampleChip />}
                </h2>
                <span className="spacer" />
                {isOwner && (
                  <>
                    <Button variant="primary" onClick={() => setEditing({ kind: 'item', item: null })}>
                      新增品項
                    </Button>
                    <Button onClick={() => setEditing({ kind: 'category', category: selected })} aria-label={`修改分類 ${selected.name}`}>
                      改名
                    </Button>
                    <Button variant="quiet" onClick={() => void stopCategory(selected)} aria-label={`停用分類 ${selected.name}`}>
                      停用
                    </Button>
                  </>
                )}
              </div>
              {items.length === 0 ? (
                <p className="hint">這個分類還沒有品項</p>
              ) : (
                <SortableList
                  items={items}
                  disabled={!isOwner}
                  label={`${selected.name}的品項`}
                  onReorder={(changes) =>
                    save(changes.map((c) => ({ type: 'update', path: `menuItems/${c.id}`, data: { sort: c.sort } })))
                  }
                  renderItem={renderItem}
                />
              )}
              {isOwner && stoppedItems.length > 0 && (
                <details>
                  <summary>已停用的品項（{stoppedItems.length}）</summary>
                  <ul className="plain-list">
                    {stoppedItems.map((m) => (
                      <li key={m.id} className="item-row">
                        <span className="item-name">
                          {m.name} <Chip>已停用</Chip>
                        </span>
                        <Button onClick={() => void restore('menuItems', m.id, m.name)} aria-label={`恢復 ${m.name}`}>
                          恢復
                        </Button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          )}
        </div>
      )}
      {isOwner && stoppedCategories.length > 0 && (
        <details className="card">
          <summary>已停用的分類（{stoppedCategories.length}）</summary>
          <ul className="plain-list">
            {stoppedCategories.map((c) => (
              <li key={c.id} className="item-row">
                <span className="item-name">{c.name}</span>
                <Button onClick={() => void restore('categories', c.id, c.name)} aria-label={`恢復 ${c.name}`}>
                  恢復
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {editing?.kind === 'item' && selected && (
        <ItemDialog item={editing.item} defaultCategoryId={selected.id} onClose={() => setEditing(null)} />
      )}
      {editing?.kind === 'category' && (
        <CategoryDialog
          category={editing.category}
          onClose={() => setEditing(null)}
          onCreated={setSelectedId}
        />
      )}
    </>
  );
}

function CategoryDialog({
  category,
  onClose,
  onCreated,
}: {
  category: WithId<Category> | null;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { categories } = useStore();
  const { save } = useOwner();
  const [name, setName] = useState(category?.name ?? '');
  return (
    <FormDialog
      title={category ? `修改「${category.name}」` : '新增分類'}
      submitLabel={category ? '儲存' : '新增'}
      onClose={onClose}
      onSubmit={async () => {
        const problem = nameError(name, '分類名稱');
        if (problem) return problem;
        if (isDuplicateName(name, categories, category?.id)) return `已經有「${cleanName(name)}」了`;
        if (category) {
          await save([{ type: 'update', path: `categories/${category.id}`, data: { name: cleanName(name) } }]);
          return;
        }
        const id = newId();
        await save([
          {
            type: 'set',
            path: `categories/${id}`,
            data: { name: cleanName(name), sort: nextSort(categories), active: true, isSample: false } satisfies Category,
          },
        ]);
        onCreated(id);
      }}
    >
      <TextField label="分類名稱" placeholder="例如 咖啡、炸物" value={name} onChange={setName} maxLength={30} />
    </FormDialog>
  );
}
