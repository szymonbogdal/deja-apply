import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, expect, test } from '@playwright/test';
import type { browser } from 'wxt/browser';

// Only in code evaluated in the extension's service worker.
declare const chrome: typeof browser;

const EXTENSION = join(import.meta.dirname, '..', '..', '.output', 'chrome-mv3-e2e');
const LIST_URL = 'https://nofluffjobs.com/pl/php';
const OFFER_URL = 'https://nofluffjobs.com/pl/job/senior-php-software-engineer-symfony-spyrosoft-remote';
const OFFER_TITLE = 'Senior PHP Software Engineer (Symfony)';

const PAGES: Record<string, string> = { [LIST_URL]: 'nofluffjobs-list.html', [OFFER_URL]: 'nofluffjobs-offer.html' };

const fixture = (name: string) => readFileSync(join(import.meta.dirname, '..', 'fixtures', name), 'utf8');

test('an offer applied to from its page is marked on the list', async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
  });
  try {
    await context.route(/^https?:/, (route) => {
      const page = PAGES[route.request().url()];
      return page
        ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: fixture(page) })
        : route.abort('blockedbyclient');
    });
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    // The content script is registered at runtime, for the portals the extension has access to.
    await expect
      .poll(() => worker.evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).length))
      .toBe(1);

    // The UI follows the browser's language, so expected texts come from the extension's own catalog.
    const message = (key: Parameters<typeof chrome.i18n.getMessage>[0]) =>
      worker.evaluate((name) => chrome.i18n.getMessage(name), key);

    const page = await context.newPage();
    await page.goto(LIST_URL);
    const cards = page.locator('[data-deja-apply-sig]');
    await expect(cards).toHaveCount(20);
    await expect(page.locator('.ribbon')).toHaveCount(0);

    await page.goto(OFFER_URL);
    const pill = page.locator('[data-deja-apply-slot="pill"] .pill');
    await expect(pill).toContainText(`Spyrosoft · ${OFFER_TITLE}`);
    await expect(pill).not.toHaveClass(/lv-/);

    await page.locator('#applyButton').click();
    const prompt = page.locator('[data-deja-apply-slot="pending"] .card');
    await expect(prompt).toContainText(await message('pendingTitle'));
    await expect(prompt).toContainText(`${OFFER_TITLE} · Spyrosoft`);
    await prompt.getByRole('button', { name: await message('actionApplied') }).click();
    await expect(prompt).toHaveCount(0);
    await expect(pill).toHaveClass(/lv-same-offer/);

    await page.goto(LIST_URL);
    await expect(cards.filter({ hasText: OFFER_TITLE }).locator('.lv-same-offer')).toHaveCount(1);
    // The other offers of the company are marked as well, and nothing else is.
    await expect(cards.filter({ hasText: 'Spyrosoft' }).locator('.ribbon')).toHaveCount(3);
    await expect(page.locator('.ribbon')).toHaveCount(3);
  } finally {
    await context.close();
  }
});
