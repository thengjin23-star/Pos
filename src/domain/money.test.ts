import { describe, expect, it } from 'vitest';
import { formatDelta, formatMoney, parseMoney } from './money';

describe('parseMoney', () => {
  it.each([
    ['120', 120],
    ['0', 0],
    [' 1,280 ', 1280],
    ['$60', 60],
    ['１２０', 120],
    ['1，280', 1280],
    ['100000', 100000],
  ])('%s → %i', (text, expected) => {
    expect(parseMoney(text)).toBe(expected);
  });

  it.each(['', ' ', '12.5', '12.0', 'abc', '1e3', '-5', '１２．５', '100001', '99999999999999999999', '1,5', '12,34'])(
    '拒絕不是整數新台幣的輸入：「%s」',
    (text) => {
      expect(parseMoney(text)).toBeNull();
    },
  );

  it('只有明確允許時才接受負數（例如自備杯折 5 元）', () => {
    expect(parseMoney('-5', { allowNegative: true })).toBe(-5);
    expect(parseMoney('－5', { allowNegative: true })).toBe(-5);
    expect(Object.is(parseMoney('-0', { allowNegative: true }), 0)).toBe(true);
  });
});

describe('顯示金額', () => {
  it('有千分位，負數的負號在最前面', () => {
    expect(formatMoney(1280)).toBe('$1,280');
    expect(formatMoney(-50)).toBe('-$50');
    expect(formatMoney(0)).toBe('$0');
  });
  it('加價 0 元不顯示', () => {
    expect(formatDelta(10)).toBe('+$10');
    expect(formatDelta(-5)).toBe('-$5');
    expect(formatDelta(0)).toBe('');
  });
});
