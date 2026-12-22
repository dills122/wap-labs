import { expect } from '@playwright/test';

export async function checkAccessibleMenu(browser, baseUrl, waitForReady) {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  try {
    await page.goto(new URL('browser-story.html', baseUrl).href);
    await waitForReady(page);
    await page.locator('#local-example').selectOption('wrapStress');
    const viewport = page.locator('#viewport');
    await expect(viewport.getByRole('link', { name: 'Continue' })).toHaveCount(1);
    await viewport.press('Enter');
    await expect(viewport.getByRole('link', { name: 'Accessible Menu' })).toHaveCount(1);
    await viewport.press('ArrowDown');
    await expect(viewport.getByRole('link', { name: 'Accessible Menu' })).toHaveAttribute(
      'aria-current', 'true'
    );
    await viewport.press('Enter');
    const names = [
      '1. Login',
      '2. Register',
      '3. About Stack',
      '4. Example Directory Listings',
      '5. ExampleDirectoryListings'
    ];
    await expect(viewport.getByRole('link')).toHaveCount(5);
    for (const name of names) {
      await expect(viewport.getByRole('link', { name, exact: true })).toHaveCount(1);
    }
    const selected = viewport.getByRole('link').and(viewport.locator('[aria-current="true"]'));
    await expect(selected).toHaveAccessibleName(names[0]);
    for (const name of names.slice(1)) {
      await viewport.press('ArrowDown');
      await expect(selected).toHaveAccessibleName(name);
      await expect(page.locator('#live-announcer')).toHaveText(name);
    }
    await viewport.press('Enter');
    await expect(viewport).toContainText('Portal');
    await expect(viewport.getByRole('link')).toHaveCount(0);

    // Activate a different destination directly through its semantic control.
    await viewport.press('Backspace');
    await viewport
      .getByRole('link', { name: names[3], exact: true })
      .evaluate((link) => link.click());
    await expect(viewport.getByRole('link')).toHaveCount(0);
    await expect(viewport).toHaveText('Directory');
  } finally {
    await page.close();
  }
}
