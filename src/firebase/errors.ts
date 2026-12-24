export class UserFacingError extends Error {}

const MESSAGES: Record<string, string> = {
  'permission-denied': '這個帳號沒有權限，資料沒有存檔',
  unavailable: '連不上網路，資料沒有存檔',
  'deadline-exceeded': '網路太慢，資料可能沒有存檔，請重新整理後確認',
  'auth/network-request-failed': '連不上網路，請檢查 Wi-Fi',
  'auth/invalid-credential': '登入名稱或密碼不正確',
  'auth/user-not-found': '登入名稱或密碼不正確',
  'auth/wrong-password': '登入名稱或密碼不正確',
  'auth/invalid-email': '登入名稱格式不正確',
  'auth/user-disabled': '這個帳號已在 Firebase 停用',
  'auth/too-many-requests': '嘗試太多次，請等幾分鐘再試',
  'auth/email-already-in-use': '這個登入名稱已經有人用了',
  'auth/weak-password': '密碼太簡單，請換長一點的',
  'auth/operation-not-allowed': 'Firebase 還沒開啟「電子郵件/密碼」登入，請看設定說明',
};

/** 把錯誤轉成看得懂的中文。認不得的錯誤附上代碼，方便回報 */
export function errorMessage(error: unknown): string {
  if (error instanceof UserFacingError) return error.message;
  const code = (error as { code?: string } | null)?.code;
  if (code && MESSAGES[code]) return MESSAGES[code];
  console.error(error);
  return `發生問題，請再試一次（${code ?? (error as Error)?.message ?? '不明錯誤'}）`;
}

export function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new UserFacingError(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
