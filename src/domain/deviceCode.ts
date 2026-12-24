/**
 * 裝置代號，會出現在單號最前面（例如 A1224-003）。
 * 不用 I 和 O，避免看成 1 和 0。
 */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

export function isValidDeviceCode(code: string): boolean {
  return /^[A-HJ-NP-Z]{1,2}$/.test(code);
}

function* allCodes(): Generator<string> {
  for (const a of LETTERS) yield a;
  for (const a of LETTERS) for (const b of LETTERS) yield a + b;
}

/** 找出下一個沒用過的代號。用過的永遠不重複使用，單號才不會撞號 */
export function nextDeviceCode(used: Iterable<string>): string {
  const taken = new Set(used);
  for (const code of allCodes()) if (!taken.has(code)) return code;
  throw new Error('裝置代號已用完');
}
