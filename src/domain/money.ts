import type { Money } from './types';

export const MAX_PRICE = 100_000;

const formatter = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 });

/** 顯示金額，例如 $1,280、-$50 */
export function formatMoney(amount: Money): string {
  const text = `$${formatter.format(Math.abs(amount))}`;
  return amount < 0 ? `-${text}` : text;
}

/** 顯示加價，例如 +$10、-$5；0 元不顯示 */
export function formatDelta(amount: Money): string {
  if (amount === 0) return '';
  return amount > 0 ? `+${formatMoney(amount)}` : formatMoney(amount);
}

/** 把全形數字和符號轉成半形，方便用中文輸入法的人輸入 */
export function toHalfWidth(text: string): string {
  return text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[－−]/g, '-')
    .replace(/，/g, ',');
}

/**
 * 把輸入的文字轉成整數新台幣。
 * 不是整數就回傳 null（例如空白、小數、文字），絕不偷偷四捨五入。
 */
export function parseMoney(text: string, options: { allowNegative?: boolean } = {}): Money | null {
  const cleaned = toHalfWidth(text).trim().replace(/^\$/, '');
  // 有逗號時必須是正確的千分位，避免把 1,5 當成 15
  if (!/^-?(\d+|\d{1,3}(,\d{3})+)$/.test(cleaned)) return null;
  const value = Number(cleaned.replace(/,/g, ''));
  if (!Number.isSafeInteger(value) || Math.abs(value) > MAX_PRICE) return null;
  if (value < 0 && !options.allowNegative) return null;
  return value === 0 ? 0 : value;
}
