'use strict';
const { test, expect, modules, findModule, finished, partly, seed, saved, isNarrow, openPanel } = require('./support.js');

const house = (page, id) => page.locator('.place[data-id="' + id + '"]');
const windows = (page, id) => house(page, id).locator('.pane.on');
const name = (page) => (isNarrow(page) ? page.locator('#chosen-toggle .name') : page.locator('#chosen h2'));
const takeaway = (page) => page.locator('#takeaway p');

test('Continue goes to the first lesson, and later to the first one not done', async ({ page }) => {
  await page.goto('/');
  await page.locator('#chosen').getByRole('link', { name: /^Continue/ }).first().click();
  await expect(page.locator('#view h1')).toHaveText(modules[0].lessons[0].title);
  await page.locator('[data-action="toggle-lesson"]').click();
  await page.locator('[data-tab="roadmap"]').click();
  await expect(page.locator('.wrap.last')).toContainText('lesson 2 of 4');
  await page.locator('.wrap.last .btn').click();
  await expect(page.locator('#view h1')).toHaveText(modules[0].lessons[1].title);
});

test('the map opens on the module to continue with', async ({ page }) => {
  await seed(page, finished('setup', 'variables'));
  await page.goto('/');
  await expect(name(page)).toHaveText('Control Flow');
  await expect(page.locator('.place[aria-pressed="true"]')).toHaveAttribute('data-id', 'control-flow');
});

test('when everything is done there is nothing to continue', async ({ page }) => {
  await seed(page, finished(...modules.map((m) => m.id)));
  await page.goto('/');
  await expect(page.locator('.wrap.last')).toContainText('Every house is lit');
  await expect(page.locator('.pane.on')).toHaveCount(48);
  await expect(page.locator('#course-pct')).toContainText('100%');
  await expect(page.getByRole('link', { name: /^Continue/ })).toHaveCount(0);
});

test('a click chooses a house and shows its module', async ({ page }) => {
  await page.goto('/');
  await house(page, 'functions').click();
  await expect(name(page)).toHaveText('Functions');
  await expect(page.locator('.place[aria-pressed="true"]')).toHaveCount(1);
  await expect(house(page, 'functions')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.snowball')).toHaveCount(0);
  await openPanel(page);
  await expect(page.locator('#chosen .item-list li')).toHaveCount(5);
  await page.getByRole('link', { name: 'Open module' }).click();
  await expect(page.locator('#view h1')).toHaveText('Functions');
});

test('houses are reached in course order and chosen with the keyboard', async ({ page }) => {
  await page.goto('/');
  await page.locator('#view h1').focus();
  for (const mod of modules.slice(0, 3)) {
    await page.keyboard.press('Tab');
    await expect(house(page, mod.id)).toBeFocused();
    const sign = await house(page, mod.id).locator('.sign').evaluate((el) => {
      const { outlineStyle, boxShadow } = getComputedStyle(el);
      return { outlineStyle, boxShadow };
    });
    expect(sign.outlineStyle).toBe('solid');
    expect(sign.boxShadow).toMatch(/^rgb\(255, 255, 255\)/); // a white rim, so the ring shows on the night ground too
  }
  await page.keyboard.press('Enter');
  await expect(name(page)).toHaveText('Control Flow');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Space');
  await expect(name(page)).toHaveText('Variables & Data Types');
  await expect(house(page, 'variables')).toBeFocused();
});

test('a house lights one window for each finished quarter of its module', async ({ page }) => {
  // Functions has 10 lessons and exercises.
  await page.goto('/');
  for (const [done, lit] of [[0, 0], [2, 0], [3, 1], [4, 1], [5, 2], [7, 2], [8, 3], [9, 3], [10, 4]]) {
    await page.evaluate((p) => localStorage.setItem('pyroadmap.progress.v1', p), JSON.stringify(partly('functions', done)));
    await page.reload();
    await expect(house(page, 'functions')).toContainText(done === 0 ? 'not started' : done === 10 ? 'finished' : done + ' of 10 done');
    await expect(windows(page, 'functions'), done + ' done').toHaveCount(lit);
    await expect(page.locator('.place .pane.on')).toHaveCount(lit);
    // The small window in the list of all modules shows the same.
    await expect(page.locator('.all-modules li').nth(4).locator('rect.on')).toHaveCount(lit);
  }
});

test('lanes are drawn once, also after the window changes size', async ({ page }) => {
  await seed(page, finished('setup'));
  await page.goto('/');
  const lane = () => page.locator('.lanes path').last().getAttribute('d');
  await expect(page.locator('.lanes')).toHaveCount(1);
  await expect(page.locator('.lanes path')).toHaveCount(6); // dotted ahead, white with an edge behind; day and night
  const before = await lane();
  await page.setViewportSize({ width: 700, height: 800 });
  await expect.poll(lane).not.toBe(before);
  await expect(page.locator('.lanes')).toHaveCount(1);
  expect(await page.locator('.lanes').innerHTML()).not.toMatch(/NaN|undefined/);
});

for (const [id, paths] of [['setup', 2], ['capstone', 4]]) {
  test('at the ' + id + ' end of the course only one kind of lane is drawn', async ({ page }) => {
    const before = modules.slice(0, modules.findIndex((m) => m.id === id));
    await seed(page, finished(...before.map((m) => m.id)));
    await page.goto('/');
    await expect(page.locator('.lanes path')).toHaveCount(paths);
  });
}

test('a new module without a house is in the list, and the map still works', async ({ page }) => {
  const extra = { ...findModule('setup'), id: 'extra', title: 'Extra <b>Module</b>', lessons: [{ id: 'extra-1', title: 'One', minutes: 5 }], exercises: [] };
  await page.route('**/curriculum/index.json', (route) => route.fulfill({ json: { version: 1, modules: [...modules, extra] } }));
  await page.route('**/modules/extra.json', (route) => route.fulfill({ json: { ...extra, lessons: [{ ...extra.lessons[0], body: 'Text' }] } }));
  await seed(page, finished(...modules.map((m) => m.id))); // so the course continues in the new module
  await page.goto('/');
  await expect(page.locator('.place')).toHaveCount(12);
  await expect(page.locator('.intro')).toContainText('13 modules, twelve houses.');
  await expect(name(page)).toHaveText('Extra <b>Module</b>');
  await openPanel(page);
  await page.locator('#throw').click(); // it has no house, so the first one is hit instead
  await expect(takeaway(page)).toHaveText(/^From Setup & First Steps: /);
  await page.locator('.all-modules a').last().click();
  await expect(page.locator('#view h1')).toHaveText('Extra <b>Module</b>');
  await page.locator('.content .item-list a').click();
  await expect(page.locator('.lesson-body').first()).toHaveText('Text');
});

/* ---------------- snowballs ---------------- */

test('a second click on the house throws a snowball and shows a real takeaway', async ({ page }) => {
  await seed(page, partly('setup', 2));
  await page.goto('/');
  const before = await saved(page);
  await house(page, 'setup').click();
  await expect(takeaway(page)).toHaveText(/^From Setup & First Steps: /);
  const points = require('../curriculum/modules/setup.json').lessons.flatMap((l) => l.keyPoints);
  const shown = (await takeaway(page).innerText()).replace('From Setup & First Steps: ', '');
  expect(points.map((p) => p.replace(/`/g, ''))).toContain(shown);
  await expect(windows(page, 'setup')).toHaveCount(1);
  expect(await saved(page)).toEqual(before);
});

test('throwing again and again never lights a window or saves progress', async ({ page }) => {
  await page.goto('/');
  for (const mod of modules) {
    await house(page, mod.id).dispatchEvent('click');
    if (mod !== modules[0]) await house(page, mod.id).dispatchEvent('click');
    await expect(takeaway(page)).toContainText('From ' + mod.title + ': ');
  }
  await expect(page.locator('.pane.on')).toHaveCount(0);
  await expect(page.locator('#course-pct')).toContainText('0%');
  expect(await saved(page)).toBeNull();
});

test('the snowball button works from the keyboard, and closing gives the focus back', async ({ page }) => {
  await page.goto('/');
  if (isNarrow(page)) {
    await page.locator('#chosen-toggle').focus();
    await page.keyboard.press('Enter');
  }
  await page.locator('#throw').focus();
  await page.keyboard.press('Enter');
  await expect(takeaway(page)).toHaveText(/^From Setup/);
  await expect(takeaway(page)).toHaveAttribute('role', 'status');
  const back = page.locator(isNarrow(page) ? '#chosen-toggle' : '#throw');
  await expect(back).toBeFocused(); // on a phone the panel closed itself so the house can be seen
  await page.getByRole('button', { name: 'Close' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#takeaway button')).toBeHidden();
  await expect(takeaway(page)).toBeEmpty();
  await expect(back).toBeFocused();
});

test('leaving the page stops a snowball in the air', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.place')).toHaveCount(12);
  const left = await page.evaluate(() => {
    const before = hitCount;
    throwAtChosen();
    const flying = document.getAnimations(); // the ball's way across, and its height
    drawPage(viewPractice());
    return {
      flying: flying.length,
      moving: flying.filter((a) => a.playState !== 'idle').length,
      balls: document.querySelectorAll('.snowball').length,
      hits: hitCount - before,
    };
  });
  expect(left).toEqual({ flying: 2, moving: 0, balls: 0, hits: 0 });
});

test('leaving by a link while a snowball flies causes no error', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.place')).toHaveCount(12);
  await page.evaluate(() => { throwAtChosen(); location.hash = '#/practice'; });
  await expect(page.locator('#view h1')).toHaveText('Practice');
  await page.locator('[data-tab="roadmap"]').click();
  await expect(page.locator('.place')).toHaveCount(12);
  await expect(page.locator('#takeaway')).not.toHaveClass(/on/);
});

test('a slow takeaway does not replace the one from a later snowball', async ({ page }) => {
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route('**/modules/setup.json', async (route) => { await held; await route.continue(); });
  await page.goto('/');
  const asked = page.waitForRequest('**/modules/setup.json');
  await house(page, 'setup').click();
  await asked;
  await house(page, 'functions').click();
  await house(page, 'functions').click();
  await expect(takeaway(page)).toHaveText(/^From Functions: /);
  const answered = page.waitForResponse('**/modules/setup.json');
  release();
  await (await answered).finished();
  await page.waitForFunction(() => state.moduleCache.setup);
  await expect(takeaway(page)).toHaveText(/^From Functions: /);
});

test('a takeaway is dropped when another house is chosen before the snowball lands', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.place')).toHaveCount(12);
  await page.evaluate(() => { throwAtChosen(); chooseHouse('oop'); });
  await expect(page.locator('.snowball')).toHaveCount(0);
  await page.waitForFunction(() => state.moduleCache.setup || !document.getAnimations().length);
  await expect(name(page)).toHaveText('Object-Oriented Python');
  await expect(page.locator('#takeaway')).not.toHaveClass(/on/);
});

test.describe('when the takeaway cannot load', () => {
  test.use({ expectedErrors: /Failed to load resource/ });

  test('it says so, and the next snowball tries again', async ({ page }) => {
    await page.route('**/modules/setup.json', (route) => route.abort());
    await page.goto('/');
    await house(page, 'setup').click();
    await expect(takeaway(page)).toHaveText(/^The key takeaway from Setup & First Steps could not load\./);
    await page.unroute('**/modules/setup.json');
    await house(page, 'setup').click();
    await expect(takeaway(page)).toHaveText(/^From Setup & First Steps: /);
  });
});

/* ---------------- night and reduced motion ---------------- */

const night = (page) => page.locator('.village').evaluate((el) => Number(getComputedStyle(el).getPropertyValue('--night')));
const toBottom = (page) => page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

for (const hash of ['#/', '#/practice']) {
  test('night falls at the end of ' + hash + ' and lifts at the top', async ({ page }) => {
    await page.goto('/' + hash);
    await expect(page.locator('#view h1')).toBeVisible();
    expect(await night(page)).toBe(0);
    await toBottom(page);
    await expect.poll(() => night(page)).toBe(1);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => night(page)).toBe(0);
  });
}

test('with reduced motion it stays day, nothing flies, and houses still show progress', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, partly('setup', 4)); // its lessons, so the course continues with its exercises
  await page.goto('/');
  await expect(windows(page, 'setup')).toHaveCount(2);
  const flying = await page.evaluate(() => {
    throwAtChosen();
    return document.querySelectorAll('.snowball, .snow-bit').length + document.getAnimations().length;
  });
  expect(flying).toBe(0);
  await expect(takeaway(page)).toHaveText(/^From Setup/);
  await toBottom(page);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  expect(await night(page)).toBe(0);
});
