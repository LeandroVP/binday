import { expect, test } from '@playwright/test';

test('opens the app and shows the scaffold home screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('ion-title')).toContainText('binday');
  await expect(page.getByTestId('waste-type-count')).toContainText('7 waste types known');
});
