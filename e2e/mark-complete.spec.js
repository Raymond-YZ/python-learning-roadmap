'use strict';
const { test, expect } = require('@playwright/test');

const scrollTop = (page) => page.evaluate(() => Math.round(window.scrollY));

for (const [name, hash, label] of [
  ['lesson', '#/lesson/functions-args', /lesson complete/i],
  ['exercise', '#/exercise/functions-ex1', /exercise complete/i],
  ['module', '#/module/functions', /module complete/i],
]) {
  test('marking a ' + name + ' complete keeps the scroll position and focus', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 420 });
    await page.goto('/' + hash);
    const button = page.locator('[data-action="toggle-' + name + '"]');
    await expect(button).toHaveText(label);
    await button.focus();
    await page.evaluate(() => window.scrollBy(0, 60));
    const before = await scrollTop(page);
    expect(before).toBeGreaterThan(0);

    await page.keyboard.press('Enter');
    await expect(button).toContainText('✓');
    await expect(button).toBeFocused();
    expect(await scrollTop(page)).toBe(before);

    await page.keyboard.press('Enter');
    await expect(button).not.toContainText('✓');
    await expect(button).toBeFocused();
    expect(await scrollTop(page)).toBe(before);
  });
}

test('marking complete on an exercise leaves the open solution open', async ({ page }) => {
  await page.goto('/#/exercise/functions-ex1');
  await page.locator('[data-action="show-solution"]').click();
  await page.locator('[data-action="toggle-exercise"]').click();
  await expect(page.locator('#solution-block')).toBeVisible();
});

test('moving to another page still starts at the top', async ({ page }) => {
  await page.goto('/#/lesson/functions-args');
  await page.locator('.pager a').last().scrollIntoViewIfNeeded();
  expect(await scrollTop(page)).toBeGreaterThan(0);
  await page.locator('.pager a').last().click();
  await expect(page).not.toHaveURL(/functions-args/);
  await expect.poll(() => scrollTop(page)).toBe(0);
});
