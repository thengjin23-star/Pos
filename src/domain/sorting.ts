export interface Sortable {
  id: string;
  sort: number;
}

/** 依 sort 排序；相同時用 id，確保每台裝置看到的順序一樣 */
export function bySort<T extends Sortable>(a: T, b: T): number {
  return a.sort - b.sort || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function nextSort(items: Sortable[]): number {
  return items.reduce((max, item) => Math.max(max, item.sort), 0) + 10;
}

/** 把 fromId 移到 toId 的位置，回傳需要更新 sort 的項目 */
export function reorder<T extends Sortable>(
  items: T[],
  fromId: string,
  toId: string,
): { id: string; sort: number }[] {
  const from = items.findIndex((i) => i.id === fromId);
  const to = items.findIndex((i) => i.id === toId);
  if (from < 0 || to < 0 || from === to) return [];
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved!);
  return next
    .map((item, index) => ({ id: item.id, sort: (index + 1) * 10, old: item.sort }))
    .filter((x) => x.sort !== x.old)
    .map(({ id, sort }) => ({ id, sort }));
}
