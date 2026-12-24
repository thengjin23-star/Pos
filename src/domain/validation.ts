import { parseMoney, toHalfWidth } from './money';
import type { OptionChoice, OptionGroup } from './types';

export const NAME_MAX = 30;

/** 去掉前後空白，連續空白合併成一個 */
export function cleanName(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export function nameError(text: string, label: string): string | null {
  const name = cleanName(text);
  if (!name) return `請輸入${label}`;
  if (name.length > NAME_MAX) return `${label}最多 ${NAME_MAX} 個字`;
  return null;
}

/** 名稱是否和現有的重複（不分大小寫）。excludeId 是正在編輯的那一筆 */
export function isDuplicateName(
  text: string,
  existing: { id: string; name: string; active: boolean }[],
  excludeId?: string,
): boolean {
  const name = cleanName(text).toLowerCase();
  return existing.some(
    (e) => e.active && e.id !== excludeId && cleanName(e.name).toLowerCase() === name,
  );
}

/** 文字轉整數；不是整數就回傳 NaN */
export function toHalfWidthNumber(text: string): number {
  const cleaned = toHalfWidth(text).trim();
  return /^\d+$/.test(cleaned) ? Number(cleaned) : NaN;
}

/** 連續新增桌位：前綴 W、從 1 到 4 → W1、W2、W3、W4 */
export function sequentialNames(prefix: string, from: number, to: number): string[] {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < from) return [];
  if (to - from >= 100) return [];
  const names: string[] = [];
  for (let n = from; n <= to; n++) names.push(`${cleanName(prefix)}${n}`);
  return names;
}

export interface ChoiceDraft {
  id: string;
  name: string;
  priceText: string;
}

/** 檢查選項群組的輸入，回傳錯誤訊息，或整理好的選項 */
export function parseChoices(
  drafts: ChoiceDraft[],
): { error: string } | { choices: OptionChoice[] } {
  const filled = drafts.filter((d) => cleanName(d.name) || d.priceText.trim());
  if (filled.length === 0) return { error: '至少要有一個選項' };
  const choices: OptionChoice[] = [];
  for (const d of filled) {
    const error = nameError(d.name, '選項名稱');
    if (error) return { error };
    const priceDelta = d.priceText.trim() ? parseMoney(d.priceText, { allowNegative: true }) : 0;
    if (priceDelta === null) return { error: `「${cleanName(d.name)}」的加價要是整數` };
    choices.push({ id: d.id, name: cleanName(d.name), priceDelta });
  }
  const names = new Set(choices.map((c) => c.name));
  if (names.size !== choices.length) return { error: '選項名稱不能重複' };
  return { choices };
}

/** 去掉已不存在的選項；單選只留第一個預設 */
export function normalizeDefaults(
  group: Pick<OptionGroup, 'mode' | 'choices' | 'defaultChoiceIds'>,
): string[] {
  const ids = new Set(group.choices.map((c) => c.id));
  const kept = group.defaultChoiceIds.filter((id) => ids.has(id));
  return group.mode === 'single' ? kept.slice(0, 1) : kept;
}

/**
 * 登入名稱。店主用真正的 Email；店內共用帳號只要輸入簡單名稱（例如 ipad），
 * 系統自動補成 Firebase 需要的 Email 格式。.invalid 是保留網域，不會真的寄信。
 */
export const LOGIN_DOMAIN = 'c3pos.invalid';

export function toLoginEmail(loginName: string): string {
  const name = loginName.trim().toLowerCase();
  return name.includes('@') ? name : `${name}@${LOGIN_DOMAIN}`;
}

export function loginNameError(loginName: string): string | null {
  const name = loginName.trim();
  if (!name) return '請輸入登入名稱';
  if (name.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name) ? null : 'Email 格式不正確';
  if (!/^[a-zA-Z0-9._-]{2,30}$/.test(name)) return '登入名稱請用 2 到 30 個英文字母或數字';
  return null;
}

export const PASSWORD_MIN = 8;

export function passwordError(password: string): string | null {
  return password.length < PASSWORD_MIN ? `密碼至少 ${PASSWORD_MIN} 個字` : null;
}
