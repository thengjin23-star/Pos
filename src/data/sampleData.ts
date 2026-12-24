import type { Write } from './owner';
import type { Area, Category, MenuItem, OptionGroup, Station, Table } from '../domain/types';

/**
 * 範例菜單和桌位。只會出現在開發版和測試版，正式版不會包含這個檔案。
 * 每一筆都有 isSample: true，畫面上會標「範例」。價格都是假的。
 */
const base = (index: number) => ({ sort: (index + 1) * 10, active: true, isSample: true });

const choices = (...list: [id: string, name: string, priceDelta?: number][]) =>
  list.map(([id, name, priceDelta = 0]) => ({ id, name, priceDelta }));

const GROUPS: [string, Omit<OptionGroup, 'sort' | 'active' | 'isSample' | 'soldOutChoiceIds'>][] = [
  [
    'temperature',
    {
      name: '冰熱',
      mode: 'single',
      required: true,
      choices: choices(['ice', '冰'], ['less-ice', '少冰'], ['hot', '熱']),
      defaultChoiceIds: ['ice'],
    },
  ],
  [
    'sweetness',
    {
      name: '甜度',
      mode: 'single',
      required: true,
      choices: choices(['full', '正常甜'], ['half', '半糖'], ['none', '無糖']),
      defaultChoiceIds: ['full'],
    },
  ],
  [
    'extra',
    {
      name: '加料',
      mode: 'multi',
      required: false,
      choices: choices(['shot', '加濃縮', 30], ['oat', '換燕麥奶', 20], ['own-cup', '自備杯', -5]),
      defaultChoiceIds: [],
    },
  ],
  [
    'spicy',
    {
      name: '辣度',
      mode: 'single',
      required: true,
      choices: choices(['no', '不辣'], ['mild', '小辣'], ['hot', '大辣']),
      defaultChoiceIds: ['no'],
    },
  ],
];

const DRINK = ['temperature', 'sweetness', 'extra'];

const MENU: [id: string, name: string, station: Station, items: [string, number, string[]?][]][] = [
  ['coffee', '咖啡', 'bar', [['美式咖啡', 90, ['temperature', 'extra']], ['拿鐵', 120, DRINK], ['卡布奇諾', 120, DRINK], ['手沖單品', 160]]],
  ['snack', '輕食', 'bar', [['起司蛋糕', 130], ['火腿起司三明治', 150], ['鬆餅', 160]]],
  ['cocktail', '調酒', 'bar', [['琴通寧', 220], ['莫希托', 240], ['威士忌蘇打', 220]]],
  ['fried', '炸物', 'floor2', [['炸雞', 160, ['spicy']], ['薯條', 100, ['spicy']], ['炸物拼盤', 280, ['spicy']]]],
  ['oden', '關東煮', 'bar', [['白蘿蔔', 30], ['水煮蛋', 20], ['綜合關東煮', 150]]],
];

const TABLES: [id: string, area: string, names: string[]][] = [
  ['sofa', '沙發區', ['S1', 'S2', 'S3']],
  ['wall', '牆邊', ['W1', 'W2', 'W3', 'W4']],
];

export function sampleWrites(): Write[] {
  const writes: Write[] = [];
  const add = (path: string, data: object) =>
    writes.push({ type: 'set', path, data: data as Record<string, unknown> });

  GROUPS.forEach(([id, group], i) =>
    add(`optionGroups/sample-${id}`, { ...group, soldOutChoiceIds: [], ...base(i) } satisfies OptionGroup),
  );
  MENU.forEach(([id, name, station, items], i) => {
    add(`categories/sample-${id}`, { name, ...base(i) } satisfies Category);
    items.forEach(([itemName, price, groups = []], j) =>
      add(`menuItems/sample-${id}-${j + 1}`, {
        name: itemName,
        price,
        categoryId: `sample-${id}`,
        station,
        optionGroupIds: groups.map((g) => `sample-${g}`),
        soldOut: false,
        ...base(j),
      } satisfies MenuItem),
    );
  });
  let tableIndex = 0;
  TABLES.forEach(([id, name, names], i) => {
    add(`areas/sample-${id}`, { name, ...base(i) } satisfies Area);
    names.forEach((tableName) =>
      add(`tables/sample-${tableName.toLowerCase()}`, {
        name: tableName,
        areaId: `sample-${id}`,
        ...base(tableIndex++),
      } satisfies Table),
    );
  });
  return writes;
}
