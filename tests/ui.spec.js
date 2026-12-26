import { test, expect } from '@playwright/test';

test('homepage and sample report are navigable and responsive', async ({ page }, testInfo) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('What will your home');
    await expect(page.getByRole('button', { name: 'Explore my climate' })).toBeDisabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
    await page.screenshot({ path: testInfo.outputPath('homepage.png'), fullPage: true });
    await page.getByRole('link', { name: 'Explore a sample report' }).click();
    await expect(page.getByText('Sample data only.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Annual mean temperature' })).toBeVisible();
    await page.getByText('Very high', { exact: true }).click();
    await expect(page.getByText('Projected mean · RCP 8.5').first()).toBeVisible();
    await expect(page.getByText('Projected mean · RCP 4.5').first()).toBeHidden();
    await page.getByText('View yearly trends').first().click();
    await page.getByText('View data table').first().click();
    await expect(page.getByRole('table').first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
    await page.screenshot({ path: testInfo.outputPath('sample-report.png'), fullPage: true });
});

test('address suggestions can be selected and are invalidated when edited', async ({ page }) => {
    await page.route('**/api/addresses', route => route.fulfill({ json: { results: [{ id: 'GANSW12345', label: 'Example Road, NSW' }] } }));
    await page.goto('/');
    const input = page.getByRole('combobox');
    await input.fill('Example');
    await expect(page.getByRole('option', { name: 'Example Road, NSW' })).toBeVisible();
    await input.press('ArrowDown'); await input.press('Enter');
    await expect(input).toHaveValue('Example Road, NSW');
    await expect(page.getByRole('button', { name: 'Explore my climate' })).toBeEnabled();
    await input.fill('Another place');
    await expect(page.getByRole('button', { name: 'Explore my climate' })).toBeDisabled();
});

test('NSW projections consent, pathway switching, missing values and layout', async ({ page }) => {
    const { default: ejs } = await import('ejs');
    const panel = await ejs.renderFile('views/data-overview/narclim.ejs', { addressMetadata: { LATITUDE: -33.868, LONGITUDE: 151.208 } });
    await page.route('**/nsw-projections-test', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.min.css"><script src="/frontend-functions.min.js"></script></head><body><main class="report-main">${panel}</main></body></html>` }));
    let requested = 0;
    await page.route('**/api/narclim', route => {
        requested++;
        expect(route.request().postDataJSON()).toEqual({ lat: -33.868, lon: 151.208 });
        return route.fulfill({ json: { available: true, partial: true, accessed: '2026-12-26', rows: [{ name: 'Annual rainfall', units: '%', values: { ssp126: { near: 0, mid: -4.3, late: null }, ssp245: { near: 2, mid: -6.977765, late: null }, ssp370: { near: null, mid: -15.012276, late: null } } }] } });
    });
    await page.goto('/nsw-projections-test');
    await expect(page.getByRole('button', { name: 'Load NSW projections' })).toBeVisible();
    expect(requested).toBe(0);
    await page.getByRole('button', { name: 'Load NSW projections' }).click();
    await expect(page.getByRole('cell', { name: '-7.0 %' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'No data' })).toBeVisible();
    await page.getByLabel('Emissions pathway').selectOption('ssp126');
    await expect(page.getByRole('cell', { name: '0.0 %', exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: '-4.3 %' })).toBeVisible();
    expect(requested).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
});
