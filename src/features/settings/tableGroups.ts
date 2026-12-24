import type { WithId } from '../../data/store';
import type { Area, Table } from '../../domain/types';

export interface TableGroup {
  /** '' = 未分區 */
  id: string;
  name: string;
  area: WithId<Area> | null;
  tables: WithId<Table>[];
}

/**
 * 依區域分組。只列出使用中的桌位。
 * 區域被停用或找不到時，桌位歸到「未分區」，不會從畫面上消失。
 */
export function groupTables(areas: WithId<Area>[], tables: WithId<Table>[]): TableGroup[] {
  const groups: TableGroup[] = areas
    .filter((a) => a.active)
    .map((area) => ({ id: area.id, name: area.name, area, tables: [] }));
  const byId = new Map(groups.map((g) => [g.id, g]));
  const loose: TableGroup = { id: '', name: '未分區', area: null, tables: [] };
  for (const t of tables) {
    if (t.active) (byId.get(t.areaId ?? '') ?? loose).tables.push(t);
  }
  return loose.tables.length > 0 ? [...groups, loose] : groups;
}
