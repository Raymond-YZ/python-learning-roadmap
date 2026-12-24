'use strict';
const fs = require('node:fs');
const { test, expect, STORAGE_KEY, finished, seed, saved } = require('./support.js');

const PROGRESS = finished('setup', 'variables');
const message = (page) => page.locator('#import-msg');
const choose = (page, text) => page.locator('#import-file')
  .setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) });

test('export, reset and import bring the same progress back', async ({ page }) => {
  await seed(page, PROGRESS);
  await page.goto('/#/progress');
  const downloading = page.waitForEvent('download');
  await page.locator('[data-action="export-progress"]').click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^python-roadmap-progress-\d{4}-\d\d-\d\d\.json$/);
  const file = await download.path();
  expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual(PROGRESS);

  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('[data-action="reset"]').click();
  await expect(page.locator('#course-pct')).toContainText('0%');
  await expect(page.locator('[data-action="reset"]')).toBeFocused();
  expect(await saved(page)).toBeNull();

  const choosing = page.waitForEvent('filechooser');
  await page.locator('[data-action="import-progress"]').click();
  await (await choosing).setFiles(file);
  await expect(message(page)).toHaveText('Backup restored: 16 of 100 done.');
  await expect(page.locator('#course-pct')).toContainText('16%');
  await expect(page.locator('.item-list .end').first()).toHaveText('Finished');
  const { lessons, exercises } = await saved(page);
  expect({ lessons, exercises }).toEqual({ lessons: PROGRESS.lessons, exercises: PROGRESS.exercises });
});

test('a cancelled reset keeps everything', async ({ page }) => {
  await seed(page, PROGRESS);
  await page.goto('/#/progress');
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.locator('[data-action="reset"]').click();
  await expect(page.locator('#course-pct')).toContainText('16%');
  expect(await saved(page)).toEqual(PROGRESS);
});

for (const [name, text] of [
  ['that is not JSON', 'hello'],
  ['that is empty', ''],
  ['with only null', 'null'],
  ['without exercises', '{"lessons":{}}'],
  ['with a list of lessons', '{"lessons":[],"exercises":[]}'],
  ['with nothing in it', '{"lessons":null,"exercises":null}'],
  ['from the curriculum folder', fs.readFileSync(require.resolve('../curriculum/modules/setup.json'), 'utf8')],
]) {
  test('importing a file ' + name + ' changes nothing', async ({ page }) => {
    await seed(page, PROGRESS);
    await page.goto('/#/progress');
    await choose(page, text);
    await expect(message(page)).toHaveText('That file doesn\'t look like a progress backup. Nothing was changed.');
    await expect(page.locator('#status')).toHaveText(/Nothing was changed/);
    expect(await saved(page)).toEqual(PROGRESS);
  });
}

test('a bad file can be followed by a good one', async ({ page }) => {
  await page.goto('/#/progress');
  await choose(page, 'hello');
  await expect(message(page)).toHaveText(/Nothing was changed/);
  await choose(page, JSON.stringify(PROGRESS));
  await expect(message(page)).toHaveText(/^Backup restored: 16 of 100/);
});

test('saved lists, which an older import let through, do not stop new progress from being saved', async ({ page }) => {
  await seed(page, '{"lessons":[],"exercises":[],"updatedAt":null}');
  await page.goto('/#/lesson/setup-repl');
  await page.locator('[data-action="toggle-lesson"]').click();
  await page.reload();
  await expect(page.locator('[data-action="toggle-lesson"]')).toHaveText('✓ Lesson complete');
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toContain('"setup-repl":true');
});

test('with full storage an import says that it was not saved', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
  });
  await page.goto('/#/progress');
  await page.locator('#import-file').setInputFiles({
    name: 'backup.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ lessons: { 'setup-install': true }, exercises: {} })),
  });
  await expect(page.locator('#import-msg')).toHaveText(/could not save it/);
  await expect(page.locator('.facts')).toContainText('1/53 lessons');
});
