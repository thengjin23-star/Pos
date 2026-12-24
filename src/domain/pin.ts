/**
 * 員工 PIN。
 *
 * PIN 只用來記錄是誰操作。4 位數很容易被猜出來，所以不能當成安全機制，
 * 真正的權限由 Firestore 規則依登入帳號判斷。
 * 存雜湊值只是避免有人打開資料庫就直接看到大家的 PIN。
 */
const ITERATIONS = 50_000;

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITERATIONS },
    key,
    256,
  );
  return toHex(new Uint8Array(bits));
}

export async function hashPin(pin: string): Promise<{ pinSalt: string; pinHash: string }> {
  if (!isValidPin(pin)) throw new Error('PIN 必須是 4 位數字');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { pinSalt: toHex(salt), pinHash: await derive(pin, salt) };
}

export async function verifyPin(
  pin: string,
  stored: { pinSalt: string; pinHash: string },
): Promise<boolean> {
  if (!isValidPin(pin)) return false;
  return (await derive(pin, fromHex(stored.pinSalt))) === stored.pinHash;
}
