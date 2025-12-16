import { test, expect } from '@playwright/test';
import { injectAxe, getViolations } from '@axe-core/playwright';
import { Actor } from '@testla/screenplay';
import { BrowseTheWeb, Navigate } from '@testla/screenplay-playwright/web';

const actorFor = (page) => Actor.named('AXE Auditor').can(BrowseTheWeb.using(page));

test.describe('Accessibility', () => {
  test('@axe page has no critical violations', async ({ page }) => {
    const user = actorFor(page);
    await user.attemptsTo(Navigate.to('/')); // TODO: 替换为要扫描的页面路径

    await injectAxe(page);
    const violations = await getViolations(page, {
      runOnly: ['wcag2a', 'wcag2aa'],
    });

    if (violations.length) {
      console.warn('AXE violations', JSON.stringify(violations, null, 2));
    }
    expect(violations.length, 'axe violations').toBe(0);
  });
});


