import { describe, expect, it } from 'vitest';
import {
  businessDateOf,
  businessDayRange,
  DEFAULT_DAY_CUTOFF_MINUTES,
  formatBusinessDate,
  formatCutoff,
} from './businessDay';

/** 用台北時間指定時間點 */
const taipei = (text: string) => Date.parse(`${text}+08:00`);

describe('換日', () => {
  const cutoff = DEFAULT_DAY_CUTOFF_MINUTES;

  it.each([
    ['2026-12-24T14:00:00', '2026-12-24'],
    ['2026-12-24T23:59:59', '2026-12-24'],
    ['2026-12-25T00:00:00', '2026-12-24'],
    ['2026-12-25T04:59:59.999', '2026-12-24'],
    ['2026-12-25T05:00:00', '2026-12-25'],
    ['2027-01-01T03:00:00', '2026-12-31'],
    ['2027-03-01T02:00:00', '2027-02-28'],
    ['2028-03-01T02:00:00', '2028-02-29'],
  ])('台北時間 %s 屬於 %s', (time, expected) => {
    expect(businessDateOf(taipei(time), cutoff)).toBe(expected);
  });

  it('換日時間可以改', () => {
    const at = taipei('2026-12-25T02:30:00');
    expect(businessDateOf(at, 0)).toBe('2026-12-25');
    expect(businessDateOf(at, 120)).toBe('2026-12-25');
    expect(businessDateOf(at, 180)).toBe('2026-12-24');
  });

  it('不受裝置時區影響', () => {
    const original = process.env.TZ;
    try {
      for (const tz of ['UTC', 'America/Los_Angeles', 'Asia/Tokyo']) {
        process.env.TZ = tz;
        expect(businessDateOf(taipei('2026-12-25T04:59:00'), cutoff)).toBe('2026-12-24');
      }
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });

  it('營業日的範圍和 businessDateOf 一致，前後沒有空隙', () => {
    for (const c of [0, 120, 300, 330, 720]) {
      const { start, end } = businessDayRange('2026-12-24', c);
      expect(businessDateOf(start, c)).toBe('2026-12-24');
      expect(businessDateOf(end - 1, c)).toBe('2026-12-24');
      expect(businessDateOf(start - 1, c)).toBe('2026-12-23');
      expect(businessDateOf(end, c)).toBe('2026-12-25');
      expect(businessDayRange('2026-12-25', c).start).toBe(end);
    }
  });

  it('不合理的換日時間直接報錯，不會默默算錯', () => {
    for (const bad of [-1, 721, 4.5, NaN]) expect(() => businessDateOf(0, bad)).toThrow(RangeError);
  });
});

describe('顯示', () => {
  it('換日時間', () => {
    expect(formatCutoff(300)).toBe('凌晨 5:00');
    expect(formatCutoff(0)).toBe('午夜 0:00');
    expect(formatCutoff(390)).toBe('早上 6:30');
  });
  it('營業日', () => {
    expect(formatBusinessDate('2026-12-24')).toBe('12 月 24 日（四）');
  });
});
