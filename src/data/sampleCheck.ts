/** 是否已經載入過範例資料 */
export function hasSamples(...lists: { isSample: boolean }[][]): boolean {
  return lists.some((list) => list.some((item) => item.isSample));
}
