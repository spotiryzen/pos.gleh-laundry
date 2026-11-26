import { expect, test } from '@playwright/test';

test.describe('Gleh Laundry POS — Auth & Responsiveness', () => {
  test('redirects unauthenticated users to login with official Gleh branding', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: 'Masuk ke akun Anda' })).toBeVisible();
    await expect(page.getByText('Bersih, Harum dan Cepat.')).toBeVisible();
    await expect(page.getByAltText('Gleh Laundry')).toBeVisible();
  });

  test('has zero horizontal overflow on 360px small mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/login');
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow).toBe(false);
  });
});
