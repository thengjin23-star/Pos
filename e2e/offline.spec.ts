import { expect, test } from '@playwright/test';
import { enterOwnerMode, list, loginStaffDevice, nav, resetEmulator, seedOwner, seedSmallMenu, seedStaff } from './helpers';

test('斷網後重開 App 仍可使用，標售完會在恢復後自動同步', async ({ page, context }) => {
  await resetEmulator();
  await seedOwner();
  await seedStaff();
  await seedSmallMenu();
  await loginStaffDevice(page);
  await nav(page, '菜單');
  await expect(page.getByText('拿鐵')).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await context.setOffline(true);
  await expect(page.getByText('離線中，2 樓收不到單，請口頭通知')).toBeVisible();
  await expect(page.getByRole('button', { name: '店主模式' })).toBeDisabled();

  await page.reload();
  await expect(page.getByText('離線中，2 樓收不到單，請口頭通知')).toBeVisible();
  await expect(page.getByText('A・吧台 iPad')).toBeVisible();
  await expect(page.getByText('拿鐵')).toBeVisible();

  // 離線時操作，畫面馬上反應，不等伺服器
  await page.getByText('售完', { exact: true }).click();
  await expect(page.getByRole('switch', { name: '售完' })).toBeChecked();
  expect((await list('menuItems'))[0]?.fields.soldOut.booleanValue).toBe(false);

  // 離線中再重開一次，尚未同步的操作還在
  await page.reload();
  await expect(page.getByRole('switch', { name: '售完' })).toBeChecked();

  await context.setOffline(false);
  await expect(page.getByText('離線中，2 樓收不到單，請口頭通知')).toBeHidden({ timeout: 20_000 });
  await expect
    .poll(async () => (await list('menuItems'))[0]?.fields.soldOut.booleanValue, { timeout: 20_000 })
    .toBe(true);
});

test('店主改價存到一半斷網：明確告知沒存好，不會假裝成功', async ({ page, context }) => {
  await resetEmulator();
  await seedOwner();
  await seedStaff();
  await seedSmallMenu();
  await loginStaffDevice(page);
  await nav(page, '菜單');
  await enterOwnerMode(page);
  await page.getByRole('button', { name: '修改 拿鐵' }).click();
  await page.getByLabel('價格（元）').fill('999');
  await context.setOffline(true);
  await page.getByRole('button', { name: '儲存' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(/沒有存檔|不確定有沒有存好/, { timeout: 20_000 });
  // 輸入的內容還留著，可以恢復後再按一次
  await expect(page.getByLabel('價格（元）')).toHaveValue('999');
  await page.getByRole('button', { name: '取消' }).click();
  await expect(page.getByText('$120')).toBeVisible();
});

test('店主模式閒置 5 分鐘自動離開，iPad 平常的登入不受影響', async ({ page }) => {
  await resetEmulator();
  await seedOwner();
  await seedStaff();
  await seedSmallMenu();
  await page.clock.install();
  await loginStaffDevice(page);
  await nav(page, '菜單');
  await enterOwnerMode(page);
  await page.clock.fastForward('04:50');
  await expect(page.getByRole('button', { name: '離開' })).toBeVisible();
  await page.clock.fastForward('00:20');
  await expect(page.getByRole('button', { name: '店主模式' })).toBeVisible();
  await expect(page.getByRole('button', { name: '修改 拿鐵' })).toHaveCount(0);
  await expect(page.getByText('A・吧台 iPad')).toBeVisible();
});
