'use strict';
const { test, expect } = require('./support.js');
const exercise = require('../curriculum/modules/functions.json').exercises[0];

const solution = (page) => page.locator('#solution-block');

test('a lesson shows its title once, its notes and its takeaways', async ({ page }) => {
  await page.goto('/#/lesson/functions-args');
  await expect(page.getByRole('heading', { name: '*args and **kwargs' })).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Coming from Java / JavaScript' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Key takeaways' })).toBeVisible();
  await expect(page.locator('.house-card [aria-current="page"]')).toContainText('*args and **kwargs');
});

for (const [name, action, block] of [['hints', 'show-hints', '#hints-block'], ['solution', 'show-solution', '#solution-block']]) {
  test('the ' + name + ' open and close from the keyboard', async ({ page }) => {
    await page.goto('/#/exercise/functions-ex1');
    const button = page.locator('[data-action="' + action + '"]');
    await expect(page.locator(block)).toBeHidden();
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator(block)).toBeVisible();
    await expect(button).toHaveText(new RegExp('^Hide ' + name));
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Enter');
    await expect(page.locator(block)).toBeHidden();
    await expect(button).toHaveText(new RegExp('^Show ' + name));
    await expect(button).toHaveAttribute('aria-expanded', 'false');
  });
}

test('Copy puts the exact code on the clipboard and says so', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/#/exercise/functions-ex1');
  await page.locator('[data-action="show-solution"]').click();
  const copy = solution(page).locator('[data-action="copy"]');
  await copy.click();
  await expect(page.locator('#status')).toHaveText('Copied!');
  await expect(copy).toHaveText('Copied!');
  await expect(copy).toHaveText('Copy');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(exercise.solution.trimEnd());
});

test('Copy works without the clipboard interface, and leaves nothing selected', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
    document.addEventListener('copy', () => { window.copied = String(getSelection()); });
  });
  await page.goto('/#/exercise/functions-ex1');
  await page.locator('[data-action="show-solution"]').click();
  await solution(page).locator('[data-action="copy"]').click();
  await expect(page.locator('#status')).toHaveText('Copied!');
  expect(await page.evaluate(() => window.copied.trimEnd())).toBe(exercise.solution.trimEnd());
  expect(await page.evaluate(() => String(getSelection()))).toBe(''); // a selection would block snowballs
});

test('a refused copy says so', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } });
  });
  await page.goto('/#/exercise/functions-ex1');
  await page.locator('[data-action="copy"]').first().click();
  await expect(page.locator('#status')).toHaveText('Couldn\'t copy');
});

test('focus can be seen on links, buttons and code', async ({ page }) => {
  await page.goto('/#/exercise/functions-ex1');
  await page.locator('#view h1').focus();
  for (let i = 0; i < 9; i++) { // the ninth is the link to the next exercise
    await page.keyboard.press('Tab');
    const [what, style, width] = await page.evaluate(() => {
      const s = getComputedStyle(document.activeElement);
      return [document.activeElement.outerHTML.slice(0, 60), s.outlineStyle, s.outlineWidth];
    });
    expect([style, width], what).toEqual(['solid', '2px']);
  }
});

/* ---------------- small pieces of app.js, called directly ---------------- */

test('windowPanes and windowsText agree with the number of lit windows', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#view h1')).toBeVisible();
  const lit = await page.evaluate(() => [0, 1, 2, 3, 4].map((n) => windowPanes(n).split('class="on"').length - 1));
  expect(lit).toEqual([0, 1, 2, 3, 4]);
  expect(await page.evaluate(() => [0, 1, 2, 4].map((done) => windowsText({ done, total: 4 })))).toEqual([
    'No windows lit so far.', 'One window lit so far.', 'Two windows lit so far.', 'All four windows are lit.',
  ]);
});
