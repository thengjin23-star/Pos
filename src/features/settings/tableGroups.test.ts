import { expect, it } from 'vitest';
import { groupTables } from './tableGroups';

const area = (id: string, active = true) => ({ id, name: id, sort: 10, active, isSample: false });
const table = (id: string, areaId: string | null, active = true) => ({
  id,
  name: id,
  areaId,
  sort: 10,
  active,
  isSample: false,
});

it('依區域分組，停用的桌位不列出', () => {
  const groups = groupTables([area('sofa'), area('wall')], [table('s1', 'sofa'), table('w1', 'wall', false)]);
  expect(groups.map((g) => [g.id, g.tables.map((t) => t.id)])).toEqual([
    ['sofa', ['s1']],
    ['wall', []],
  ]);
});

it('區域停用、不存在或沒設定時，桌位歸到未分區，不會從畫面消失', () => {
  const groups = groupTables([area('old', false)], [table('a', 'old'), table('b', 'missing'), table('c', null)]);
  expect(groups).toHaveLength(1);
  expect(groups[0]).toMatchObject({ name: '未分區', area: null });
  expect(groups[0]!.tables.map((t) => t.id)).toEqual(['a', 'b', 'c']);
});

it('完全沒有桌位時不會有未分區', () => {
  expect(groupTables([], [])).toEqual([]);
});
