import { expect, type Page } from '@playwright/test';

const PROJECT = 'demo-c3-pos';
const AUTH = 'http://127.0.0.1:9099';
const FIRESTORE = 'http://127.0.0.1:8080';
const DOCS = `${FIRESTORE}/v1/projects/${PROJECT}/databases/(default)/documents`;
// Emulator 的管理者權杖，只在 Emulator 有效
const ADMIN = { Authorization: 'Bearer owner' };

export const OWNER = { login: 'boss@example.com', password: 'owner-pass-1' };
export const STAFF = { login: 'ipad', password: 'staff-pass-1' };

async function ok(res: Response): Promise<Response> {
  if (!res.ok) throw new Error(`${res.url} ${res.status} ${await res.text()}`);
  return res;
}

export async function resetEmulator() {
  await Promise.all([
    fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE', headers: ADMIN }).then(ok),
    fetch(`${FIRESTORE}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' }).then(ok),
  ]);
}

function encode(value: unknown): object {
  if (value === null) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') return { integerValue: String(value) };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  return { stringValue: String(value) };
}

/** 略過權限規則直接寫入，用來準備資料 */
export async function seed(path: string, data: Record<string, unknown>) {
  const fields = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, encode(v)]));
  await ok(await fetch(`${DOCS}/${path}`, { method: 'PATCH', headers: ADMIN, body: JSON.stringify({ fields }) }));
}

export async function list(path: string): Promise<{ id: string; fields: Record<string, any> }[]> {
  const res = await ok(await fetch(`${DOCS}/${path}?pageSize=300`, { headers: ADMIN }));
  const body = (await res.json()) as { documents?: { name: string; fields: Record<string, any> }[] };
  return (body.documents ?? []).map((d) => ({ id: d.name.split('/').pop()!, fields: d.fields }));
}

export async function createAuthUser(email: string, password: string): Promise<string> {
  const res = await ok(
    await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }),
  );
  return ((await res.json()) as { localId: string }).localId;
}

export async function seedOwner() {
  const uid = await createAuthUser(OWNER.login, OWNER.password);
  await seed(`users/${uid}`, { name: '店主', loginName: OWNER.login, role: 'owner', active: true });
}

export async function seedStaff() {
  const uid = await createAuthUser(`${STAFF.login}@c3pos.invalid`, STAFF.password);
  await seed(`users/${uid}`, { name: '吧台 iPad', loginName: STAFF.login, role: 'staff', active: true });
}

export async function seedSmallMenu() {
  const flags = { active: true, isSample: true };
  await seed('categories/coffee', { name: '咖啡', sort: 10, ...flags });
  await seed('menuItems/latte', {
    name: '拿鐵',
    price: 120,
    categoryId: 'coffee',
    station: 'bar',
    optionGroupIds: [],
    soldOut: false,
    sort: 10,
    ...flags,
  });
  await seed('tables/s1', { name: 'S1', areaId: null, sort: 10, ...flags });
  await seed('tables/s2', { name: 'S2', areaId: null, sort: 20, ...flags });
}

export async function login(page: Page, who: { login: string; password: string }) {
  await page.goto('/');
  await page.getByLabel('登入名稱').fill(who.login);
  await page.getByLabel('密碼').fill(who.password);
  await page.getByRole('button', { name: '登入' }).click();
}

/** 員工第一次登入，完成裝置設定 */
export async function loginStaffDevice(page: Page) {
  await login(page, STAFF);
  await page.getByRole('button', { name: '完成設定' }).click();
  await expect(page.getByRole('heading', { name: '桌位' })).toBeVisible();
}

export async function enterOwnerMode(page: Page) {
  await page.getByRole('button', { name: '店主模式' }).click();
  await page.getByLabel('店主登入名稱').fill(OWNER.login);
  await page.getByLabel('密碼').fill(OWNER.password);
  await page.getByRole('button', { name: '進入', exact: true }).click();
  await expect(page.getByRole('button', { name: '離開' })).toBeVisible();
}

export const nav = (page: Page, name: '桌位' | '菜單' | '設定') =>
  page.getByRole('navigation', { name: '主選單' }).getByRole('link', { name }).click();
