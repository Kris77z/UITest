import { test } from '@playwright/test';
import { Actor } from '@testla/screenplay';
import { BrowseTheWeb, Navigate } from '@testla/screenplay-playwright/web';
import { FormValidation } from '../src/tasks/FormValidation';
import { ModalToggle } from '../src/tasks/ModalToggle';
import { DropdownSearch } from '../src/tasks/DropdownSearch';
import { ToastCheck } from '../src/tasks/ToastCheck';

const actorFor = (page) => Actor.named('UX Tester').can(BrowseTheWeb.using(page));

test.describe('UI interactions', () => {
  test('@smoke form validation shows error', async ({ page }) => {
    const user = actorFor(page);
    await user.attemptsTo(Navigate.to('/login')); // TODO: 替换为真实路径

    await user.attemptsTo(
      FormValidation.withData({
        email: 'invalid@example.com',
        password: 'wrong-pass',
        expectError: '请输入正确的邮箱', // TODO: 替换为真实错误文案
      }),
    );
  });

  test('@smoke modal opens and closes', async ({ page }) => {
    const user = actorFor(page);
    await user.attemptsTo(Navigate.to('/')); // TODO: 替换为真实路径
    await user.attemptsTo(ModalToggle.openAndClose(true));
  });

  test('dropdown selects option', async ({ page }) => {
    const user = actorFor(page);
    await user.attemptsTo(Navigate.to('/')); // TODO: 替换为真实路径
    await user.attemptsTo(
      DropdownSearch.select({
        query: 'Option A',
        optionText: /Option A/i,
      }),
    );
  });

  test('toast appears then hides', async ({ page }) => {
    const user = actorFor(page);
    await user.attemptsTo(Navigate.to('/')); // TODO: 替换为真实路径
    await user.attemptsTo(
      ToastCheck.shows({
        expectedText: /已保存/i, // TODO: 替换为真实文案
      }),
    );
  });

  test('@visual ui remains stable', async ({ page }) => {
    const user = actorFor(page);
    await user.attemptsTo(Navigate.to('/')); // TODO: 替换为视觉基线页面
    await test.step('stable state', async () => {
      await page.waitForTimeout(500); // TODO: 用具体等待条件替换
    });
    await test.expect(page).toHaveScreenshot('homepage.png', { fullPage: true });
  });
});


