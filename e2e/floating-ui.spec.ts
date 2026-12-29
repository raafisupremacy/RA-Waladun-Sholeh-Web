import { test, expect, Page } from 'playwright/test';
import { login } from './helpers/auth';

async function expectSelectMenuUsable(page: Page, index: number) {
    const trigger = page.locator('[aria-haspopup="listbox"]:visible').nth(index);
    await trigger.click();
    const menu = page.getByRole('listbox');
    await expect(menu).toBeVisible();
    // Wait for the opening zoom animation before measuring.
    await menu.evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)));
    const lastOption = menu.getByRole('option').last();
    await lastOption.scrollIntoViewIfNeeded();
    const result = await menu.evaluate(element => {
        const rect = element.getBoundingClientRect();
        const option = element.querySelector('[role="option"]:last-child')!.getBoundingClientRect();
        const hit = document.elementFromPoint(option.left + option.width / 2, option.top + option.height / 2);
        return {
            insideViewport: rect.top >= 0 && rect.left >= 0 && rect.bottom <= innerHeight && rect.right <= document.documentElement.clientWidth,
            lastOptionReachable: Boolean(hit && element.contains(hit)),
        };
    });
    expect(result, `select ${index} on ${page.url()}`).toEqual({ insideViewport: true, lastOptionReachable: true });
    await page.keyboard.press('Escape');
    await expect(menu).toHaveCount(0);
}

test('menu kelas tujuan pada bar pindah siswa dapat dijangkau dan bukan kelas asal', async ({ page }) => {
    await login(page, 'admin');
    await page.goto('/admin/kelas', { waitUntil: 'networkidle' });
    for (const name of ['B-3', 'B-4']) {
        await page.getByRole('button', { name: 'Tambah kelas', exact: true }).first().click();
        const dialog = page.getByRole('dialog');
        const inputs = dialog.locator('input');
        await inputs.nth(0).fill(name);
        await inputs.nth(1).fill('5-6 tahun');
        await dialog.locator('button[type="submit"]').click();
        await expect(dialog).toHaveCount(0);
    }
    const source = page.locator('section').filter({ has: page.getByRole('checkbox') }).first();
    const sourceName = (await source.getByRole('heading').innerText()).trim();
    await source.getByRole('checkbox').first().check();
    await expect(page.getByRole('button', { name: /^Pindahkan ke/ })).not.toHaveText(`Pindahkan ke ${sourceName}`);
    await expectSelectMenuUsable(page, 0);
    await page.locator('[aria-haspopup="listbox"]').click();
    await page.screenshot({ path: `e2e-results/screens/admin/pindah-siswa-${page.viewportSize()!.width}.png` });
    await page.getByRole('option', { name: /B-4/ }).click();
    await page.getByRole('button', { name: /^Pindahkan ke .*B-4$/ }).click();
    await page.getByRole('dialog').getByRole('button').last().click();
    await expect(page.getByText('1 siswa dipilih')).toHaveCount(0);
    const target = page.locator('section').filter({ has: page.getByRole('heading', { name: /B-4/ }) });
    await expect(target.getByRole('checkbox')).toHaveCount(1);
});

const selectPages = {
    admin: ['/admin/siswa/create', '/admin/tagihan', '/admin/laporan', '/admin/laporan?tab=ringkasan_kelas', '/admin/audit-log'],
    guru: ['/guru/riwayat'],
    kepsek: ['/kepsek', '/kepsek/laporan-keuangan', '/kepsek/laporan-evaluasi'],
} as const;
for (const [role, paths] of Object.entries(selectPages)) {
    test(`semua menu pilihan ${role} terlihat utuh pada layar pendek`, async ({ page }) => {
        await login(page, role as keyof typeof selectPages);
        await page.setViewportSize({ width: page.viewportSize()!.width, height: 560 });
        for (const path of paths) {
            await page.goto(path, { waitUntil: 'networkidle' });
            const count = await page.locator('[aria-haspopup="listbox"]:visible').count();
            expect(count, path).toBeGreaterThan(0);
            for (let index = 0; index < count; index++) await expectSelectMenuUsable(page, index);
        }
    });
}

test('dialog mengunci scroll halaman, muat di layar pendek, dan Escape hanya menutup menu', async ({ page }) => {
    await login(page, 'admin');
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 420 });
    const scrolls = async () => {
        await page.mouse.move(5, 200);
        const before = await page.evaluate(() => scrollY);
        await page.mouse.wheel(0, 150);
        await page.waitForTimeout(300);
        return (await page.evaluate(() => scrollY)) !== before;
    };
    for (const path of ['/admin/guru', '/admin/orang-tua']) {
        await page.goto(path, { waitUntil: 'networkidle' });
        await page.getByRole('button', { name: /^Ubah/ }).locator('visible=true').first().click();
        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();
        expect(await scrolls(), `${path} background`).toBe(false);
        const save = dialog.getByRole('button', { name: 'Simpan', exact: true });
        await save.scrollIntoViewIfNeeded();
        await expect(save).toBeInViewport({ ratio: 1 });
        const heading = dialog.getByRole('heading');
        await heading.scrollIntoViewIfNeeded();
        await expect(heading).toBeInViewport({ ratio: 1 });
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        expect(await scrolls(), `${path} after close`).toBe(true);
    }
    await page.goto('/admin/kelas', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Ganti', exact: true }).first().click();
    await expectSelectMenuUsable(page, 0);
    await expect(page.getByRole('dialog')).toBeVisible();
});

test('halaman tetap dapat digulir setelah dialog kata sandi sementara ditutup', async ({ page }) => {
    await login(page, 'admin');
    await page.goto('/admin/guru', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Reset/ }).locator('visible=true').first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Reset', exact: true }).click();
    await page.getByRole('button', { name: 'Selesai', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await page.evaluate(() => [getComputedStyle(document.body).overflowY, getComputedStyle(document.documentElement).overflowY])).not.toContain('hidden');
});

test('pilihan dapat dioperasikan dengan keyboard', async ({ page }) => {
    await login(page, 'admin');
    await page.goto('/admin/tagihan', { waitUntil: 'networkidle' });
    const month = page.locator('.invoice-generator [aria-haspopup="listbox"]').first();
    await month.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(month).toContainText('Februari');
    await expect(month).toBeFocused();
});

test('draf jurnal tidak dibuat saat hanya dibuka dan tersimpan walau aspek belum lengkap', async ({ page }) => {
    await login(page, 'guru');
    await page.goto('/guru/jurnal', { waitUntil: 'networkidle' });
    const props = JSON.parse(await page.locator('#app').getAttribute('data-page') ?? '{}').props;
    const studentId = props.journals.data[0].student.id;
    const statuses: number[] = [];
    page.on('response', response => {
        if (response.request().method() === 'POST' && response.url().endsWith('/guru/jurnal')) statuses.push(response.status());
    });
    const url = `/guru/jurnal/${studentId}?date=2025-01-06`;
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2_000);
    expect(statuses, 'membuka jurnal tidak boleh menyimpan').toEqual([]);
    await page.locator('#activity-summary').fill('Kegiatan uji draf');
    await page.getByRole('tab', { name: 'BSH', exact: true }).first().click();
    await expect.poll(() => statuses).toEqual([200]);
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('#activity-summary')).toHaveValue('Kegiatan uji draf');
    await expect(page.getByRole('tab', { name: 'BSH', exact: true }).first()).toHaveAttribute('aria-selected', 'true');
    // Leaving before the debounce elapses must not lose the last edit.
    await page.locator('#activity-summary').fill('Kegiatan uji pindah halaman');
    await page.getByRole('link', { name: 'Beranda', exact: true }).locator('visible=true').first().click();
    await page.waitForURL(address => address.pathname === '/guru');
    await expect.poll(() => statuses).toEqual([200, 200]);
    await page.goto(url, { waitUntil: 'networkidle' });
    await expect(page.locator('#activity-summary')).toHaveValue('Kegiatan uji pindah halaman');
});
