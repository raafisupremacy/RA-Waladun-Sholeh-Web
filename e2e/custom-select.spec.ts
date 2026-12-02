import { test, expect } from 'playwright/test';
import { login } from './helpers/auth';

test('select inside a label closes after choosing an option', async ({ page }) => {
    await login(page, 'admin');
    await page.goto('/admin/tagihan', { waitUntil: 'networkidle' });
    const select = page.locator('.invoice-generator [aria-haspopup="listbox"]').first();
    await select.click();
    await page.getByRole('option', { name: 'November', exact: true }).click();
    await expect(select).toHaveAttribute('aria-expanded', 'false');
    await expect(select).toContainText('November');
    await expect(page.getByRole('listbox')).toHaveCount(0);
});
