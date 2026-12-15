import { expect, test } from '@playwright/test';

test.describe('language (US-8)', () => {
  test.describe('English phone', () => {
    test.use({ locale: 'en-GB' });

    test('starts in English, switches to German at once and remembers the choice', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByTestId('waste-type-count')).toContainText('7 waste types known');
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');

      await page.getByTestId('language-de').click();
      await expect(page.getByTestId('waste-type-count')).toContainText('7 Abfallarten bekannt');
      await expect(page.locator('html')).toHaveAttribute('lang', 'de');

      await page.reload();
      await expect(page.getByTestId('waste-type-count')).toContainText('7 Abfallarten bekannt');
    });
  });

  test.describe('German phone', () => {
    test.use({ locale: 'de-CH' });

    test('starts in German and can be switched to English', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByTestId('waste-type-count')).toContainText('7 Abfallarten bekannt');
      await expect(page.locator('html')).toHaveAttribute('lang', 'de');

      await page.getByTestId('language-en').click();
      await expect(page.getByTestId('waste-type-count')).toContainText('7 waste types known');
    });
  });

  test.describe('French phone', () => {
    test.use({ locale: 'fr-CH' });

    test('falls back to English', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByTestId('waste-type-count')).toContainText('7 waste types known');
    });
  });
});
