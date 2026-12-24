'use strict';
const { test, expect, modules, STORAGE_KEY, findModule, finished, seed, saved } = require('./support.js');

const toggle = (page, kind) => page.locator('[data-action="toggle-' + kind + '"]');
const percent = (page) => page.locator('#course-pct');

test('a lesson marked complete shows everywhere, stays after a reload and can be undone', async ({ page }) => {
  await page.goto('/#/lesson/setup-install');
  await toggle(page, 'lesson').click();
  await expect(toggle(page, 'lesson')).toHaveText('✓ Lesson complete');
  await expect(page.locator('#complete-note')).toHaveText('Setup & First Steps: 1 of 7 done. Course: 1%.');
  await expect(page.locator('#status')).toHaveText(/^Lesson marked complete\./);
  await expect(percent(page)).toContainText('1%');
  await expect(page.locator('.house-card [data-id="setup-install"]')).toContainText('Done:');
  expect(await saved(page)).toEqual({ lessons: { 'setup-install': true }, exercises: {}, updatedAt: expect.any(String) });

  await page.reload();
  await expect(toggle(page, 'lesson')).toHaveText('✓ Lesson complete');
  await toggle(page, 'lesson').click();
  await expect(toggle(page, 'lesson')).toHaveText('Mark lesson complete');
  await expect(page.locator('#status')).toHaveText(/^Lesson marked not done\./);
  await expect(percent(page)).toContainText('0%');
  await page.reload();
  await expect(toggle(page, 'lesson')).toHaveText('Mark lesson complete');
});

test('an exercise can be marked complete and undone', async ({ page }) => {
  await page.goto('/#/exercise/setup-ex1');
  await toggle(page, 'exercise').click();
  expect((await saved(page)).exercises).toEqual({ 'setup-ex1': true });
  await page.locator('[data-tab="practice"]').click();
  await expect(page.locator('.item-list a').first()).toContainText('Done:');
  await page.goBack();
  await toggle(page, 'exercise').click();
  await expect(toggle(page, 'exercise')).toHaveText('Mark exercise complete');
  expect((await saved(page)).exercises).toEqual({});
});

test('a module marked complete lights its whole house, and undo touches no other module', async ({ page }) => {
  await seed(page, finished('variables'));
  await page.goto('/#/module/setup');
  const lit = page.locator('.house-card .pane.on');
  await expect(lit).toHaveCount(0);
  await toggle(page, 'module').click();
  await expect(toggle(page, 'module')).toHaveText('✓ Module complete');
  await expect(lit).toHaveCount(4);
  await expect(page.locator('.content .tick:not(:empty)')).toHaveCount(7);
  await toggle(page, 'module').click();
  await expect(lit).toHaveCount(0);
  const { lessons, exercises } = await saved(page);
  expect({ lessons, exercises }).toEqual({ lessons: finished('variables').lessons, exercises: finished('variables').exercises });
});

test('the house on a lesson page lights up as the module is finished', async ({ page }) => {
  await page.goto('/');
  const setup = findModule('setup'); // 7 lessons and exercises
  const steps = [...setup.lessons.map((l) => ['lesson', l.id]), ...setup.exercises.map((e) => ['exercise', e.id])];
  for (const [i, [kind, id]] of steps.entries()) {
    await page.goto('/#/' + kind + '/' + id);
    await expect(toggle(page, kind)).toHaveAttribute('data-id', id);
    await toggle(page, kind).click();
    await expect(page.locator('.house-card .pane.on')).toHaveCount([0, 1, 1, 2, 2, 3, 4][i]);
  }
});

/* ---------------- what is already in the browser ---------------- */

test('progress saved by the earlier version of the app is still there', async ({ page }) => {
  // Written as that version wrote it, with an id that no longer exists.
  await seed(page, '{"lessons":{"setup-install":true,"setup-repl":true,"gone":true},"exercises":{"setup-ex1":true},"updatedAt":"2025-11-02T10:00:00.000Z"}');
  await page.goto('/#/progress');
  await expect(page.locator('.facts')).toHaveText('3% complete2/53 lessons1/47 exercises');
  await page.goto('/#/lesson/setup-io');
  await toggle(page, 'lesson').click();
  expect(await saved(page)).toEqual({
    lessons: { 'setup-install': true, 'setup-repl': true, gone: true, 'setup-io': true },
    exercises: { 'setup-ex1': true },
    updatedAt: expect.any(String),
  });
});

for (const [name, text] of [
  ['broken text', '{"lessons":'], ['null', 'null'], ['only a number', '7'], ['no lists', '{}'], ['words instead of lists', '{"lessons":"a","exercises":5}'],
]) {
  test('saved progress with ' + name + ' starts empty and works', async ({ page }) => {
    await seed(page, text);
    await page.goto('/#/lesson/setup-install');
    await expect(percent(page)).toContainText('0%');
    await toggle(page, 'lesson').click();
    await expect(percent(page)).toContainText('1%');
    expect((await saved(page)).lessons).toEqual({ 'setup-install': true });
  });
}

test('with blocked storage the app still works until it is closed', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Access is denied', 'SecurityError'); } });
  });
  await page.goto('/#/lesson/setup-install');
  await toggle(page, 'lesson').click();
  await expect(percent(page)).toContainText('1%');
  await page.locator('[data-tab="progress"]').click();
  await expect(page.locator('.facts')).toContainText('1/53 lessons');
  page.once('dialog', (dialog) => dialog.accept());
  await page.locator('[data-action="reset"]').click();
  await expect(page.locator('.facts')).toContainText('0/53 lessons');
});

test('with full storage marking complete still works', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
  });
  await page.goto('/#/lesson/setup-install');
  await toggle(page, 'lesson').click();
  await expect(toggle(page, 'lesson')).toHaveText('✓ Lesson complete');
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toBeNull();
});

test('the whole course can be finished', async ({ page }) => {
  await page.goto('/');
  for (const mod of modules) {
    await page.goto('/#/module/' + mod.id);
    await expect(page.locator('#view h1')).toHaveText(mod.title);
    await toggle(page, 'module').click();
  }
  await expect(percent(page)).toContainText('100%');
  await page.locator('[data-tab="progress"]').click();
  await expect(page.locator('.end', { hasText: 'Finished' })).toHaveCount(12);
});
