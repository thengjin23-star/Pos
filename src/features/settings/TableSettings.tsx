import { useState, type ReactNode } from 'react';
import { newId, openOrdersOnTable } from '../../data/actions';
import { useOwner } from '../../data/owner';
import { useStore, type WithId } from '../../data/store';
import { nextSort } from '../../domain/sorting';
import type { Area, Table } from '../../domain/types';
import { cleanName, isDuplicateName, nameError, sequentialNames, toHalfWidthNumber } from '../../domain/validation';
import { UserFacingError } from '../../firebase/errors';
import { Button, Empty, FormDialog, SampleChip, Segmented, SelectField, TextField, useToast } from '../../ui/components';
import { SortableList } from '../../ui/SortableList';
import { groupTables } from './tableGroups';

type Editing =
  | { kind: 'table'; table: WithId<Table> }
  | { kind: 'newTables'; areaId: string }
  | { kind: 'area'; area: WithId<Area> | null }
  | null;

export function TableSettings() {
  const { areas, tables, settings } = useStore();
  const { save, client } = useOwner();
  const toast = useToast();
  const [editing, setEditing] = useState<Editing>(null);
  const [checking, setChecking] = useState<string | null>(null);

  const groups = groupTables(areas, tables);
  const activeAreas = areas.filter((a) => a.active);
  const stopped = [
    ...areas.filter((a) => !a.active).map((a) => ({ kind: 'areas' as const, item: a, label: `區域：${a.name}` })),
    ...tables.filter((t) => !t.active).map((t) => ({ kind: 'tables' as const, item: t, label: t.name })),
  ];

  const run = async (work: () => Promise<void>, done?: string) => {
    try {
      await work();
      if (done) toast.ok(done);
    } catch (e) {
      toast.fail(e);
    }
  };

  const reorderIn = (path: 'tables' | 'areas') => (changes: { id: string; sort: number }[]) =>
    save(changes.map((c) => ({ type: 'update', path: `${path}/${c.id}`, data: { sort: c.sort } })));

  const stopTable = (table: WithId<Table>) =>
    run(async () => {
      setChecking(table.id);
      try {
        const open = await openOrdersOnTable(client.db, table.id);
        if (open.length > 0) {
          throw new UserFacingError(
            `「${table.name}」還有未結帳的訂單（${open.join('、')}），請先結帳或換桌，再停用`,
          );
        }
        await save([{ type: 'update', path: `tables/${table.id}`, data: { active: false } }]);
      } finally {
        setChecking(null);
      }
    }, `已停用「${table.name}」`);

  const stopArea = (area: WithId<Area>, count: number) =>
    run(async () => {
      if (count > 0) {
        throw new UserFacingError(`「${area.name}」還有 ${count} 個桌位，請先移到其他區域或停用`);
      }
      await save([{ type: 'update', path: `areas/${area.id}`, data: { active: false } }]);
    }, `已停用「${area.name}」`);

  const restore = (kind: 'areas' | 'tables', item: WithId<Area> | WithId<Table>) =>
    run(async () => {
      if (isDuplicateName(item.name, kind === 'areas' ? areas : tables, item.id)) {
        throw new UserFacingError(`已經有使用中的「${item.name}」，請先把它改名`);
      }
      await save([{ type: 'update', path: `${kind}/${item.id}`, data: { active: true } }]);
    }, `已恢復「${item.name}」`);

  const renderTable = (table: WithId<Table>, handle: ReactNode) => (
    <div className="item-row">
      {handle}
      <span className="item-name">
        {table.name} {table.isSample && <SampleChip />}
      </span>
      <span className="item-actions">
        <Button onClick={() => setEditing({ kind: 'table', table })} aria-label={`修改 ${table.name}`}>
          修改
        </Button>
        <Button
          variant="quiet"
          disabled={checking !== null}
          onClick={() => void stopTable(table)}
          aria-label={`停用 ${table.name}`}
        >
          {checking === table.id ? '檢查中…' : '停用'}
        </Button>
      </span>
    </div>
  );

  const renderTables = (list: WithId<Table>[], label: string) =>
    list.length === 0 ? (
      <p className="hint">這個區域還沒有桌位</p>
    ) : (
      <SortableList
        items={list}
        layout="grid"
        label={`${label}的桌位`}
        onReorder={reorderIn('tables')}
        renderItem={renderTable}
      />
    );

  const areaGroups = groups.filter((g) => g.area);
  const loose = groups.find((g) => !g.area);

  return (
    <div className="stack">
      <div className="row">
        <Button variant="primary" onClick={() => setEditing({ kind: 'newTables', areaId: activeAreas[0]?.id ?? '' })}>
          新增桌位
        </Button>
        <Button onClick={() => setEditing({ kind: 'area', area: null })}>新增區域</Button>
      </div>

      {groups.length === 0 && (
        <Empty title="還沒有桌位">
          <p>可以先新增區域（例如沙發區、牆邊），再新增桌位；不分區也可以。</p>
          {settings.skipTables ? (
            <p>目前設定為只用外帶點餐，隨時可以回來新增桌位。</p>
          ) : (
            <Button
              onClick={() =>
                run(
                  () => save([{ type: 'set', path: 'settings/store', data: { ...settings, skipTables: true } }]),
                  '已設定為只用外帶',
                )
              }
            >
              先不設桌位，只用外帶
            </Button>
          )}
        </Empty>
      )}

      {areaGroups.length > 0 && (
        <SortableList
          items={areaGroups.map((g) => ({ ...g.area!, tables: g.tables }))}
          label="區域"
          onReorder={reorderIn('areas')}
          renderItem={(area, handle) => (
            <section className="card area-card" aria-label={area.name}>
              <div className="area-head">
                {handle}
                <h2>
                  {area.name} {area.isSample && <SampleChip />}
                </h2>
                <span className="spacer" />
                <Button onClick={() => setEditing({ kind: 'newTables', areaId: area.id })} aria-label={`在${area.name}新增桌位`}>
                  新增桌位
                </Button>
                <Button
                  onClick={() => setEditing({ kind: 'area', area: areas.find((a) => a.id === area.id)! })}
                  aria-label={`修改區域 ${area.name}`}
                >
                  改名
                </Button>
                <Button variant="quiet" onClick={() => void stopArea(area, area.tables.length)} aria-label={`停用區域 ${area.name}`}>
                  停用
                </Button>
              </div>
              {renderTables(area.tables, area.name)}
            </section>
          )}
        />
      )}

      {loose && (
        <section className="card area-card" aria-label="未分區">
          <div className="area-head">
            <h2>未分區</h2>
          </div>
          {renderTables(loose.tables, '未分區')}
        </section>
      )}

      {stopped.length > 0 && (
        <details className="card">
          <summary>已停用（{stopped.length}）</summary>
          <ul className="plain-list">
            {stopped.map(({ kind, item, label }) => (
              <li key={item.id} className="item-row">
                <span className="item-name">{label}</span>
                <Button onClick={() => void restore(kind, item)} aria-label={`恢復 ${label}`}>
                  恢復
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {editing?.kind === 'newTables' && (
        <NewTablesDialog areaId={editing.areaId} onClose={() => setEditing(null)} />
      )}
      {editing?.kind === 'table' && <TableDialog table={editing.table} onClose={() => setEditing(null)} />}
      {editing?.kind === 'area' && <AreaDialog area={editing.area} onClose={() => setEditing(null)} />}
    </div>
  );
}

function useAreaOptions() {
  const { areas } = useStore();
  return [
    ...areas.filter((a) => a.active).map((a) => ({ value: a.id, label: a.name })),
    { value: '', label: '不分區' },
  ];
}

function NewTablesDialog({ areaId: initialArea, onClose }: { areaId: string; onClose: () => void }) {
  const { tables } = useStore();
  const { save } = useOwner();
  const options = useAreaOptions();
  const [mode, setMode] = useState<'one' | 'many'>('one');
  const [name, setName] = useState('');
  const [prefix, setPrefix] = useState('');
  const [from, setFrom] = useState('1');
  const [to, setTo] = useState('4');
  const [areaId, setAreaId] = useState(initialArea);

  const names =
    mode === 'one' ? [cleanName(name)] : sequentialNames(prefix, toHalfWidthNumber(from), toHalfWidthNumber(to));

  return (
    <FormDialog
      title="新增桌位"
      submitLabel={mode === 'many' && names.length > 1 ? `新增 ${names.length} 個` : '新增'}
      onClose={onClose}
      onSubmit={async () => {
        if (names.length === 0) return '號碼不正確，請輸入由小到大的數字，一次最多 100 個';
        for (const n of names) {
          const problem = nameError(n, '桌位名稱');
          if (problem) return problem;
          if (isDuplicateName(n, tables)) return `已經有「${n}」了，請換一個名稱`;
        }
        const start = nextSort(tables);
        await save(
          names.map((n, i) => ({
            type: 'set',
            path: `tables/${newId()}`,
            data: {
              name: n,
              areaId: areaId || null,
              sort: start + i * 10,
              active: true,
              isSample: false,
            } satisfies Table,
          })),
        );
      }}
    >
      <Segmented
        label="方式"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'one', label: '新增一個' },
          { value: 'many', label: '連號新增' },
        ]}
      />
      {mode === 'one' ? (
        <TextField label="桌位名稱" placeholder="例如 S1、窗邊" value={name} onChange={setName} maxLength={30} />
      ) : (
        <>
          <div className="field-row">
            <TextField label="開頭文字" placeholder="例如 W" value={prefix} onChange={setPrefix} maxLength={20} />
            <TextField label="從" inputMode="numeric" value={from} onChange={setFrom} maxLength={3} />
            <TextField label="到" inputMode="numeric" value={to} onChange={setTo} maxLength={3} />
          </div>
          {names.length > 0 && (
            <p className="hint">
              會新增：{names.slice(0, 6).join('、')}
              {names.length > 6 && `…共 ${names.length} 個`}
            </p>
          )}
        </>
      )}
      <SelectField label="區域" value={areaId} options={options} onChange={setAreaId} />
    </FormDialog>
  );
}

function TableDialog({ table, onClose }: { table: WithId<Table>; onClose: () => void }) {
  const { tables, areas } = useStore();
  const { save } = useOwner();
  const options = useAreaOptions();
  const [name, setName] = useState(table.name);
  const [areaId, setAreaId] = useState(
    areas.some((a) => a.active && a.id === table.areaId) ? table.areaId! : '',
  );
  return (
    <FormDialog
      title={`修改「${table.name}」`}
      onClose={onClose}
      onSubmit={async () => {
        const problem = nameError(name, '桌位名稱');
        if (problem) return problem;
        if (isDuplicateName(name, tables, table.id)) return `已經有「${cleanName(name)}」了，請換一個名稱`;
        await save([
          { type: 'update', path: `tables/${table.id}`, data: { name: cleanName(name), areaId: areaId || null } },
        ]);
      }}
    >
      <TextField
        label="桌位名稱"
        value={name}
        onChange={setName}
        maxLength={30}
        hint="改名不會影響已經開的訂單和以前的報表"
      />
      <SelectField label="區域" value={areaId} options={options} onChange={setAreaId} />
    </FormDialog>
  );
}

function AreaDialog({ area, onClose }: { area: WithId<Area> | null; onClose: () => void }) {
  const { areas } = useStore();
  const { save } = useOwner();
  const [name, setName] = useState(area?.name ?? '');
  return (
    <FormDialog
      title={area ? `修改「${area.name}」` : '新增區域'}
      submitLabel={area ? '儲存' : '新增'}
      onClose={onClose}
      onSubmit={async () => {
        const problem = nameError(name, '區域名稱');
        if (problem) return problem;
        if (isDuplicateName(name, areas, area?.id)) return `已經有「${cleanName(name)}」了，請換一個名稱`;
        await save([
          area
            ? { type: 'update', path: `areas/${area.id}`, data: { name: cleanName(name) } }
            : {
                type: 'set',
                path: `areas/${newId()}`,
                data: { name: cleanName(name), sort: nextSort(areas), active: true, isSample: false } satisfies Area,
              },
        ]);
      }}
    >
      <TextField label="區域名稱" placeholder="例如 沙發區、牆邊" value={name} onChange={setName} maxLength={30} />
    </FormDialog>
  );
}
