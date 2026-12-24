'use strict';
const { test, expect, modules, seed, finished } = require('./support.js');

const title = (page) => page.locator('#view h1');

for (const [hash, heading, tab, current] of [
  ['', 'Your Python roadmap', 'roadmap', 'page'],
  ['#/', 'Your Python roadmap', 'roadmap', 'page'],
  ['#/module/functions', 'Functions', 'roadmap', 'true'],
  ['#/lesson/functions-args', '*args and **kwargs', 'roadmap', 'true'],
  ['#/practice', 'Practice', 'practice', 'page'],
  ['#/exercise/functions-ex1', 'Friendly Defaults', 'practice', 'true'],
  ['#/progress', 'Your progress', 'progress', 'page'],
]) {
  test('the address "' + hash + '" opens ' + heading, async ({ page }) => {
    await page.goto('/' + hash);
    await expect(title(page)).toHaveText(heading);
    await expect(page).toHaveTitle(heading + ' · Python Learning Roadmap');
    await expect(page.locator('.tabs [aria-current]')).toHaveCount(1);
    await expect(page.locator('[data-tab="' + tab + '"]')).toHaveAttribute('aria-current', current);
  });
}

for (const [hash, text] of [
  ['#/nope', 'That page doesn\'t exist.'],
  ['#/module/nope', 'Module not found.'],
  ['#/module/__proto__', 'Module not found.'],
  ['#/lesson/nope', 'Lesson not found.'],
  ['#/exercise/nope', 'Exercise not found.'],
  ['#/lesson/functions-ex1', 'Lesson not found.'],
  ['#/lesson/%E0%A4%A', 'That page doesn\'t exist.'],
]) {
  test('the address "' + hash + '" is not found', async ({ page }) => {
    await page.goto('/' + hash);
    await expect(title(page)).toHaveText('Not found');
    await expect(page.locator('#view .panel')).toContainText(text);
    await page.locator('#view .btn').click();
    await expect(title(page)).toHaveText('Your Python roadmap');
  });
}

test('every module, lesson and exercise in the curriculum opens', async ({ page }) => {
  await page.goto('/');
  await expect(title(page)).toBeVisible();
  for (const [kind, item] of modules.flatMap((m) => [
    ['module', m], ...m.lessons.map((l) => ['lesson', l]), ...m.exercises.map((e) => ['exercise', e]),
  ])) {
    await page.evaluate((hash) => { location.hash = hash; }, '#/' + kind + '/' + item.id);
    await expect(title(page), item.id).toHaveText(item.title);
  }
});

test('moving to another page puts the focus on its title', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-tab="practice"]').click();
  await expect(title(page)).toHaveText('Practice');
  await expect(title(page)).toBeFocused();
  await page.goBack();
  await expect(title(page)).toHaveText('Your Python roadmap');
});

test('a slow page never replaces the one opened after it', async ({ page }) => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/modules/oop.json', async (route) => { await held; await route.continue(); });
  await page.goto('/');
  await expect(title(page)).toBeVisible();
  const asked = page.waitForRequest('**/modules/oop.json');
  await page.evaluate(() => { location.hash = '#/module/oop'; });
  await asked;
  await page.locator('[data-tab="practice"]').click();
  await expect(title(page)).toHaveText('Practice');
  const answered = page.waitForResponse('**/modules/oop.json');
  release();
  await (await answered).finished();
  await page.evaluate(() => ensureModule('oop')); // the slow file has arrived and been used by now
  await expect(title(page)).toHaveText('Practice');
});

test('previous and next walk through the course across modules', async ({ page }) => {
  await page.goto('/#/lesson/setup-install');
  await expect(page.locator('.pager .prev')).toHaveCount(0);
  await page.locator('.pager .next').click();
  await expect(title(page)).toHaveText(modules[0].lessons[1].title);
  await page.locator('.pager .prev').click();
  await expect(title(page)).toHaveText(modules[0].lessons[0].title);

  // A module's exercises come after its lessons, and then the next module starts.
  await page.goto('/#/lesson/' + modules[0].lessons.at(-1).id);
  await expect(page.locator('.pager .next')).toContainText('Next exercise');
  await page.locator('.pager .next').click();
  await expect(title(page)).toHaveText(modules[0].exercises[0].title);
  await expect(page.locator('.pager .prev')).toContainText('Previous lesson');
  await page.goto('/#/exercise/' + modules[0].exercises.at(-1).id);
  await expect(page.locator('.pager .next')).toContainText('Next lesson');
  await page.locator('.pager .next').click();
  await expect(title(page)).toHaveText(modules[1].lessons[0].title);
  await page.locator('.pager .prev').click();
  await expect(title(page)).toHaveText(modules[0].exercises.at(-1).title);

  await page.goto('/#/exercise/' + modules.at(-1).exercises.at(-1).id);
  await expect(page.locator('.pager .prev')).toHaveCount(1);
  await expect(page.locator('.pager .next')).toHaveCount(0);

  await page.goto('/#/module/variables');
  await expect(page.locator('.pager .prev .t')).toHaveText(modules[0].title);
  await expect(page.locator('.pager .next .t')).toHaveText(modules[2].title);
});

test('Practice offers the first exercise that is not done', async ({ page }) => {
  await seed(page, finished('setup'));
  await page.goto('/#/practice');
  await expect(page.locator('.page-top')).toContainText('3 of 47 exercises done');
  await page.getByRole('link', { name: 'Open the exercise' }).click();
  await expect(title(page)).toHaveText(modules[1].exercises[0].title);
});

test.describe('when files do not load', () => {
  test.use({ expectedErrors: /Failed to load resource/ });

  for (const [name, file, hash, heading] of [
    ['curriculum', '**/curriculum/index.json', '#/lesson/functions-args', 'Couldn\'t load the curriculum'],
    ['module', '**/modules/functions.json', '#/lesson/functions-args', 'Couldn\'t load this page'],
  ]) {
    test('a missing ' + name + ' file explains itself, and Try again recovers', async ({ page }) => {
      await page.route(file, (route) => route.fulfill({ status: 500 }));
      await page.goto('/' + hash);
      await expect(title(page)).toHaveText(heading);
      await expect(page.locator('#view .panel')).toContainText('HTTP 500');
      await expect(page.locator('#view .panel')).toContainText('python3 run.py');
      await page.unroute(file);
      await page.getByRole('button', { name: 'Try again' }).click();
      await expect(title(page)).toHaveText('*args and **kwargs');
    });
  }

  test('a stopped server does not break the page that is open', async ({ page }) => {
    await page.goto('/');
    await expect(title(page)).toBeVisible();
    await page.route('**/curriculum/**', (route) => route.abort());
    await page.evaluate(() => { location.hash = '#/module/oop'; });
    await expect(title(page)).toHaveText('Couldn\'t load this page');
    await page.locator('[data-tab="progress"]').click();
    await expect(title(page)).toHaveText('Your progress');
  });
});
