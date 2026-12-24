import { describe, expect, it } from 'vitest';
import { isValidDeviceCode, nextDeviceCode } from './deviceCode';
import { hashPin, verifyPin } from './pin';
import { bySort, nextSort, reorder } from './sorting';
import {
  isDuplicateName,
  loginNameError,
  normalizeDefaults,
  parseChoices,
  sequentialNames,
  toLoginEmail,
} from './validation';

describe('裝置代號', () => {
  it('依序給代號，跳過 I 和 O', () => {
    expect(nextDeviceCode([])).toBe('A');
    expect(nextDeviceCode(['A', 'B'])).toBe('C');
    expect(nextDeviceCode([...'ABCDEFGH'])).toBe('J');
    expect(nextDeviceCode([...'ABCDEFGHJKLMN'])).toBe('P');
  });
  it('單一字母用完後用兩個字母，連續產生 600 個都不重複且格式正確', () => {
    const used: string[] = [];
    for (let i = 0; i < 600; i++) used.push(nextDeviceCode(used));
    expect(new Set(used).size).toBe(600);
    expect(used[24]).toBe('AA');
    expect(used.every(isValidDeviceCode)).toBe(true);
    expect(() => nextDeviceCode(used)).toThrow('已用完');
  });
});

describe('PIN', () => {
  it('正確的 PIN 才通過，且不存明碼', async () => {
    const stored = await hashPin('0427');
    expect(JSON.stringify(stored)).not.toContain('0427');
    expect(stored.pinSalt).toHaveLength(32);
    expect(stored.pinHash).toHaveLength(64);
    expect(await verifyPin('0427', stored)).toBe(true);
    expect(await verifyPin('0428', stored)).toBe(false);
    expect(await verifyPin('427', stored)).toBe(false);
  });
  it('同樣的 PIN 每次雜湊結果不同', async () => {
    expect((await hashPin('1234')).pinHash).not.toBe((await hashPin('1234')).pinHash);
  });
  it('只接受 4 位數字', async () => {
    for (const bad of ['', '123', '12345', '12a4', '１２３４']) await expect(hashPin(bad)).rejects.toThrow();
  });
});

describe('排序', () => {
  const items = [
    { id: 'a', sort: 10 },
    { id: 'b', sort: 20 },
    { id: 'c', sort: 30 },
  ];
  it('往下拖和往上拖', () => {
    const apply = (from: string, to: string) => {
      const changes = new Map(reorder(items, from, to).map((c) => [c.id, c.sort]));
      return items
        .map((i) => ({ ...i, sort: changes.get(i.id) ?? i.sort }))
        .sort(bySort)
        .map((i) => i.id)
        .join('');
    };
    expect(apply('a', 'c')).toBe('bca');
    expect(apply('c', 'a')).toBe('cab');
    expect(apply('a', 'b')).toBe('bac');
  });
  it('沒有移動就不產生寫入', () => {
    expect(reorder(items, 'a', 'a')).toEqual([]);
    expect(reorder(items, 'a', 'x')).toEqual([]);
  });
  it('排序值重複時也能正確重排', () => {
    const same = [{ id: 'a', sort: 10 }, { id: 'b', sort: 10 }, { id: 'c', sort: 10 }];
    expect(reorder(same, 'c', 'a')).toEqual([{ id: 'a', sort: 20 }, { id: 'b', sort: 30 }]);
  });
  it('新項目排在最後', () => {
    expect(nextSort([])).toBe(10);
    expect(nextSort(items)).toBe(40);
  });
});

describe('輸入檢查', () => {
  it('連續新增桌位', () => {
    expect(sequentialNames('W', 1, 4)).toEqual(['W1', 'W2', 'W3', 'W4']);
    expect(sequentialNames('騎樓 ', 1, 1)).toEqual(['騎樓1']);
    expect(sequentialNames('W', 4, 1)).toEqual([]);
    expect(sequentialNames('W', 1, 500)).toEqual([]);
  });
  it('重複名稱只比對使用中的，且排除自己', () => {
    const list = [
      { id: '1', name: 'S1', active: true },
      { id: '2', name: 'S2', active: false },
    ];
    expect(isDuplicateName(' s1 ', list)).toBe(true);
    expect(isDuplicateName('S1', list, '1')).toBe(false);
    expect(isDuplicateName('S2', list)).toBe(false);
  });
  it('選項加價要是整數，空白當作 0', () => {
    expect(
      parseChoices([
        { id: '1', name: '珍珠', priceText: '10' },
        { id: '2', name: '自備杯', priceText: '-5' },
        { id: '3', name: '去冰', priceText: '' },
        { id: '4', name: ' ', priceText: '' },
      ]),
    ).toEqual({
      choices: [
        { id: '1', name: '珍珠', priceDelta: 10 },
        { id: '2', name: '自備杯', priceDelta: -5 },
        { id: '3', name: '去冰', priceDelta: 0 },
      ],
    });
    expect(parseChoices([{ id: '1', name: '珍珠', priceText: '10.5' }])).toHaveProperty('error');
    expect(parseChoices([{ id: '1', name: '', priceText: '10' }])).toHaveProperty('error');
    expect(parseChoices([])).toHaveProperty('error');
    expect(
      parseChoices([
        { id: '1', name: '冰', priceText: '' },
        { id: '2', name: '冰', priceText: '' },
      ]),
    ).toHaveProperty('error');
  });
  it('刪掉選項後，預設值跟著清掉；單選最多一個預設', () => {
    const choices = [
      { id: 'a', name: '冰', priceDelta: 0 },
      { id: 'b', name: '熱', priceDelta: 0 },
    ];
    expect(normalizeDefaults({ mode: 'single', choices, defaultChoiceIds: ['x', 'b', 'a'] })).toEqual(['b']);
    expect(normalizeDefaults({ mode: 'multi', choices, defaultChoiceIds: ['x', 'b', 'a'] })).toEqual(['b', 'a']);
  });
  it('登入名稱', () => {
    expect(toLoginEmail(' iPad ')).toBe('ipad@c3pos.invalid');
    expect(toLoginEmail('Boss@Example.com')).toBe('boss@example.com');
    expect(loginNameError('ipad')).toBeNull();
    expect(loginNameError('平板')).not.toBeNull();
    expect(loginNameError('a@b')).not.toBeNull();
  });
});
