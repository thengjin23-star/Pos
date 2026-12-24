import { expect, test } from '@playwright/test';
import {
  createAuthUser,
  enterOwnerMode,
  list,
  login,
  loginStaffDevice,
  nav,
  OWNER,
  resetEmulator,
  seed,
  seedOwner,
  seedSmallMenu,
  seedStaff,
  STAFF,
} from './helpers';

test.beforeEach(async () => {
  await resetEmulator();
  await seedOwner();
});

test('店主從零開始設定：桌位、員工、帳號，再換員工登入', async ({ page }) => {
  await login(page, OWNER);
  await expect(page.getByText('開店前設定，還有 4 項')).toBeVisible();

  // 店名和換日時間
  await page.getByRole('link', { name: /確認店名和換日時間/ }).click();
  await expect(page.getByLabel('換日時間')).toHaveValue('300');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('button', { name: '已儲存' })).toBeDisabled();

  // 沒有預設桌位；先建區域，再連號新增
  await page.getByRole('link', { name: '桌位' }).last().click();
  await expect(page.getByText('還沒有桌位')).toBeVisible();
  await page.getByRole('button', { name: '新增區域' }).click();
  await page.getByLabel('區域名稱').fill('牆邊');
  await page.getByRole('button', { name: '新增', exact: true }).click();
  await page.getByRole('button', { name: '在牆邊新增桌位' }).click();
  await page.getByText('連號新增').click();
  await page.getByLabel('開頭文字').fill('W');
  await expect(page.getByText('會新增：W1、W2、W3、W4')).toBeVisible();
  await page.getByRole('button', { name: '新增 4 個' }).click();
  const wall = page.getByRole('list', { name: '牆邊的桌位' });
  await expect(wall.getByRole('listitem')).toHaveCount(4);

  // 重複名稱會擋
  await page.getByRole('button', { name: '新增桌位', exact: true }).click();
  await page.getByLabel('桌位名稱').fill('w2');
  await page.getByRole('button', { name: '新增', exact: true }).click();
  await expect(page.getByRole('alert').getByText('已經有「w2」了')).toBeVisible();
  await page.getByRole('button', { name: '取消' }).click();

  // 改名
  await page.getByRole('button', { name: '修改 W4' }).click();
  await page.getByLabel('桌位名稱').fill('窗邊');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(wall.getByText('窗邊')).toBeVisible();

  // 員工和 PIN
  await page.getByRole('link', { name: '員工和 PIN' }).click();
  await page.getByRole('button', { name: '新增員工' }).click();
  await page.getByLabel('姓名').fill('小美');
  await page.getByLabel('PIN（4 位數字）').fill('0427');
  await page.getByLabel('再輸入一次').fill('0428');
  await page.getByRole('button', { name: '新增', exact: true }).click();
  await expect(page.getByText('兩次輸入的 PIN 不一樣')).toBeVisible();
  await page.getByLabel('再輸入一次').fill('0427');
  await page.getByRole('button', { name: '新增', exact: true }).click();
  await expect(page.getByRole('list', { name: '員工' }).getByText('小美')).toBeVisible();
  expect(JSON.stringify(await list('staff'))).not.toContain('0427');

  // 建立 iPad 用的帳號
  await page.getByRole('link', { name: '登入帳號' }).click();
  await page.getByRole('button', { name: '新增登入帳號' }).click();
  await page.getByLabel('密碼').fill(STAFF.password);
  await page.getByRole('button', { name: '新增', exact: true }).click();
  await expect(page.getByText('登入名稱：ipad')).toBeVisible();
  // 建帳號不會把店主登出
  await expect(page.getByText('你自己')).toBeVisible();

  // 登出，換員工帳號登入，拿到裝置代號 A
  await page.getByRole('link', { name: '這台裝置' }).click();
  await page.getByRole('button', { name: '登出這台裝置' }).click();
  await page.getByRole('button', { name: '登出', exact: true }).click();
  await expect(page.getByRole('button', { name: '登入' })).toBeVisible();
  await loginStaffDevice(page);
  await expect(page.getByText('A・吧台 iPad')).toBeVisible();
  await expect(page.getByText('窗邊')).toBeVisible();
  await nav(page, '設定');
  await expect(page.getByRole('link', { name: '登入帳號' })).toHaveCount(0);
});

test('範例菜單：載入、改價、選項群組、停用和恢復', async ({ page }) => {
  await login(page, OWNER);
  await nav(page, '菜單');
  await page.getByRole('button', { name: '載入範例菜單和桌位' }).click();
  await expect(page.getByRole('list', { name: '咖啡的品項' }).getByRole('listitem')).toHaveCount(4);
  await expect(page.getByRole('button', { name: '載入範例菜單和桌位' })).toHaveCount(0);
  const samples = [...(await list('menuItems')), ...(await list('tables'))];
  expect(samples.every((d) => d.fields.isSample.booleanValue === true)).toBe(true);

  // 不是整數的價格會擋
  await page.getByRole('button', { name: '修改 拿鐵' }).click();
  await page.getByLabel('價格（元）').fill('12.5');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByText('價格請輸入 0 到 100,000 的整數')).toBeVisible();
  await page.getByLabel('價格（元）').fill('１３５');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByText('$135')).toBeVisible();

  // 新增品項會帶入同分類的製作區
  await page.getByRole('button', { name: '炸物', exact: true }).click();
  await page.getByRole('button', { name: '新增品項' }).click();
  await expect(page.getByRole('radio', { name: '2 樓' })).toBeChecked();
  await page.getByLabel('品名').fill('雞塊');
  await page.getByLabel('價格（元）').fill('90');
  await page.getByText('不辣、小辣、大辣').click();
  await page.getByRole('button', { name: '新增', exact: true }).click();
  const fried = page.getByRole('list', { name: '炸物的品項' });
  await expect(fried.getByText('雞塊')).toBeVisible();

  // 停用後可以恢復
  await page.getByRole('button', { name: '修改 雞塊' }).click();
  await page.getByRole('button', { name: '停用這個品項' }).click();
  await expect(fried.getByText('雞塊')).toHaveCount(0);
  await page.getByText('已停用的品項（1）').click();
  await page.getByRole('button', { name: '恢復 雞塊' }).click();
  await expect(fried.getByText('雞塊')).toBeVisible();

  // 選項群組：加價可以是負數
  await page.getByRole('tab', { name: /選項/ }).click();
  await page.getByRole('button', { name: '新增選項群組' }).click();
  await page.getByLabel('群組名稱').fill('外帶');
  await page.getByLabel('第 1 個選項名稱').fill('紙袋');
  await page.getByLabel('第 1 個選項加價').fill('2');
  await page.getByLabel('第 2 個選項名稱').fill('自備袋');
  await page.getByLabel('第 2 個選項加價').fill('-1');
  await page.getByRole('button', { name: '新增', exact: true }).click();
  const group = page.getByRole('region', { name: '外帶' });
  await expect(group.getByText('+$2')).toBeVisible();
  await expect(group.getByText('-$1')).toBeVisible();
});

test('拖曳調整桌位順序，重新整理後順序不變', async ({ page }) => {
  await seedSmallMenu();
  await login(page, OWNER);
  await page.goto('/#/settings/tables');
  const rows = page.getByRole('list', { name: '未分區的桌位' }).getByRole('listitem');
  await expect(rows).toHaveText([/S1/, /S2/]);

  const from = (await page.getByRole('button', { name: '拖曳調整「S1」的順序' }).boundingBox())!;
  const to = (await page.getByRole('button', { name: '拖曳調整「S2」的順序' }).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 30, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2 + 20, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(rows).toHaveText([/S2/, /S1/]);
  await expect
    .poll(async () => (await list('tables')).sort((a, b) => a.fields.sort.integerValue - b.fields.sort.integerValue).map((t) => t.id))
    .toEqual(['s2', 's1']);
  await page.reload();
  await expect(rows).toHaveText([/S2/, /S1/]);
});

test('還有未結帳訂單的桌位不能停用', async ({ page }) => {
  await seedSmallMenu();
  await seed('orders/o1', { orderNo: 'A1224-003', status: 'open', tableIds: ['s1'] });
  await seed('orders/o2', { orderNo: 'A1224-002', status: 'closed', tableIds: ['s2'] });
  await login(page, OWNER);
  await page.goto('/#/settings/tables');
  await page.getByRole('button', { name: '停用 S1' }).click();
  await expect(page.getByText('「S1」還有未結帳的訂單（A1224-003），請先結帳或換桌，再停用')).toBeVisible();
  await expect(page.getByRole('button', { name: '停用 S1' })).toBeVisible();
  // 已結帳的不影響
  await page.getByRole('button', { name: '停用 S2' }).click();
  await expect(page.getByText('已停用（1）')).toBeVisible();
});

test('員工只能標售完；店主模式才能改，離開後恢復', async ({ page }) => {
  await seedStaff();
  await seedSmallMenu();
  await loginStaffDevice(page);
  await nav(page, '菜單');
  await expect(page.getByText('拿鐵')).toBeVisible();
  await expect(page.getByRole('button', { name: '修改 拿鐵' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '新增品項' })).toHaveCount(0);

  await page.getByText('售完', { exact: true }).click();
  await expect
    .poll(async () => (await list('menuItems'))[0]?.fields.soldOut.booleanValue)
    .toBe(true);

  await enterOwnerMode(page);
  await page.getByRole('button', { name: '修改 拿鐵' }).click();
  await page.getByLabel('價格（元）').fill('140');
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByText('$140')).toBeVisible();

  await page.getByRole('button', { name: '離開' }).click();
  await expect(page.getByRole('button', { name: '修改 拿鐵' })).toHaveCount(0);
  // iPad 平常的登入沒有被登出
  await expect(page.getByText('A・吧台 iPad')).toBeVisible();
});

test('員工帳號不能用來進入店主模式', async ({ page }) => {
  await seedStaff();
  await loginStaffDevice(page);
  await page.getByRole('button', { name: '店主模式' }).click();
  await page.getByLabel('店主登入名稱').fill(STAFF.login);
  await page.getByLabel('密碼').fill(STAFF.password);
  await page.getByRole('button', { name: '進入', exact: true }).click();
  await expect(page.getByText('這不是店主帳號')).toBeVisible();
});

test('店主在別台改菜單和桌位，iPad 馬上更新；兩台裝置代號不同', async ({ page, browser }) => {
  await seedStaff();
  await seedSmallMenu();
  await loginStaffDevice(page);
  await nav(page, '菜單');

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const ownerPhone = await phone.newPage();
  await login(ownerPhone, OWNER);
  await nav(ownerPhone, '菜單');
  await ownerPhone.getByRole('button', { name: '修改 拿鐵' }).click();
  await ownerPhone.getByLabel('品名').fill('燕麥拿鐵');
  await ownerPhone.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByText('燕麥拿鐵')).toBeVisible();
  await phone.close();

  const second = await browser.newContext();
  const secondPage = await second.newPage();
  await loginStaffDevice(secondPage);
  await expect(secondPage.getByText('B・吧台 iPad')).toBeVisible();
  await second.close();
});

test('店主停用帳號後，那台裝置馬上不能用', async ({ page, browser }) => {
  await seedStaff();
  await loginStaffDevice(page);
  const other = await browser.newContext();
  const ownerPage = await other.newPage();
  await login(ownerPage, OWNER);
  await ownerPage.goto('/#/settings/accounts');
  await ownerPage.getByRole('button', { name: '停用 吧台 iPad' }).click();
  await expect(page.getByText('這個帳號還不能使用')).toBeVisible();
  await other.close();
});

test('登入失敗有中文說明；沒有權限的帳號會顯示 UID', async ({ page }) => {
  await login(page, { login: OWNER.login, password: 'wrong-password' });
  await expect(page.getByText('登入名稱或密碼不正確')).toBeVisible();
  const uid = await createAuthUser('new@example.com', 'some-pass-1');
  await login(page, { login: 'new@example.com', password: 'some-pass-1' });
  await expect(page.getByText(uid)).toBeVisible();
});
