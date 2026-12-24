import { useOwner } from '../data/owner';
import { useStore } from '../data/store';
import { Empty, SampleChip } from '../ui/components';
import { groupTables } from './settings/tableGroups';

export function HomePage() {
  const { isOwner, isTemporary } = useOwner();
  const { areas, tables, settings } = useStore();
  const groups = groupTables(areas, tables).filter((g) => g.tables.length > 0);

  return (
    <div className="page">
      {isOwner && !isTemporary && <SetupChecklist />}
      <h1>桌位</h1>
      <p className="notice">點餐和結帳會在第 2 階段開放。這裡先顯示目前設定的桌位，店主改完會馬上更新。</p>
      {groups.length === 0 ? (
        <Empty title={settings.skipTables ? '目前只用外帶點餐' : '還沒有桌位'}>
          <p>沒有桌位也能用外帶點餐。店主可以到「設定、桌位」新增。</p>
        </Empty>
      ) : (
        groups.map((g) => (
          <section key={g.id} aria-label={g.name}>
            <h2>{g.name}</h2>
            <ul className="table-grid">
              {g.tables.map((t) => (
                <li key={t.id} className="table-tile">
                  <span className="table-name">{t.name}</span>
                  {t.isSample ? <SampleChip /> : <span className="table-state">空桌</span>}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}

/** 店主第一次使用時的引導。全部完成後自動消失 */
function SetupChecklist() {
  const { settingsSaved, settings, tables, staff, menuItems } = useStore();
  const steps = [
    {
      done: settingsSaved,
      title: '確認店名和換日時間',
      detail: '換日時間預設凌晨 5 點',
      href: '#/settings/store',
    },
    {
      done: tables.some((t) => t.active) || settings.skipTables,
      title: '新增桌位',
      detail: '名稱和數量都由你決定，也可以先跳過、只用外帶',
      href: '#/settings/tables',
    },
    {
      done: menuItems.some((m) => m.active),
      title: '建立菜單',
      detail: '先建分類，再加品項',
      href: '#/menu',
    },
    {
      done: staff.some((s) => s.active),
      title: '新增員工和 PIN',
      detail: 'PIN 用來記錄作廢、折扣、日結是誰做的',
      href: '#/settings/staff',
    },
  ];
  const left = steps.filter((s) => !s.done).length;
  if (left === 0) return null;
  return (
    <section className="card checklist" aria-label="開店前設定">
      <h2>開店前設定，還有 {left} 項</h2>
      <ul>
        {steps.map((s) => (
          <li key={s.href}>
            <a href={s.href} className={s.done ? 'step step-done' : 'step'}>
              <span className="step-mark" aria-hidden="true">
                {s.done ? '✓' : ''}
              </span>
              <span>
                <strong>{s.title}</strong>
                <span className="hint">{s.done ? '已完成' : s.detail}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
