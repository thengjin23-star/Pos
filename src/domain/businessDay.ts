import type { BusinessDate } from './types';

/**
 * 營業日計算。
 *
 * 一律用台北時間（UTC+8，沒有日光節約），不看裝置設定的時區，
 * 避免 iPad 時區設錯時把帳算到別天。
 */
const TAIPEI_OFFSET_MINUTES = 8 * 60;
const MINUTE = 60_000;

export const DEFAULT_DAY_CUTOFF_MINUTES = 5 * 60;
/** 換日時間最晚可設到中午 12 點 */
export const MAX_DAY_CUTOFF_MINUTES = 12 * 60;

export function isValidCutoff(minutes: number): boolean {
  return Number.isInteger(minutes) && minutes >= 0 && minutes <= MAX_DAY_CUTOFF_MINUTES;
}

/** 某個時間點屬於哪個營業日。剛好等於換日時間，算新的一天 */
export function businessDateOf(atMillis: number, cutoffMinutes: number): BusinessDate {
  if (!isValidCutoff(cutoffMinutes)) throw new RangeError(`換日時間不正確：${cutoffMinutes}`);
  const shifted = atMillis + (TAIPEI_OFFSET_MINUTES - cutoffMinutes) * MINUTE;
  return new Date(shifted).toISOString().slice(0, 10);
}

/** 營業日的開始和結束時間（毫秒，含開始、不含結束） */
export function businessDayRange(
  date: BusinessDate,
  cutoffMinutes: number,
): { start: number; end: number } {
  if (!isValidCutoff(cutoffMinutes)) throw new RangeError(`換日時間不正確：${cutoffMinutes}`);
  const utcMidnight = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(utcMidnight)) throw new RangeError(`日期不正確：${date}`);
  const start = utcMidnight + (cutoffMinutes - TAIPEI_OFFSET_MINUTES) * MINUTE;
  return { start, end: start + 24 * 60 * MINUTE };
}

/** 300 → "凌晨 5:00" */
export function formatCutoff(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  const minute = String(minutes % 60).padStart(2, '0');
  if (minutes === 0) return '午夜 0:00';
  if (hour < 6) return `凌晨 ${hour}:${minute}`;
  if (hour < 12) return `早上 ${hour}:${minute}`;
  return `中午 ${hour}:${minute}`;
}

/** "2026-12-24" → "12 月 24 日（四）" */
export function formatBusinessDate(date: BusinessDate): string {
  const d = new Date(`${date}T00:00:00Z`);
  const weekday = '日一二三四五六'[d.getUTCDay()];
  return `${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日（${weekday}）`;
}
