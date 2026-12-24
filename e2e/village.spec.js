'use strict';
/* village.js on a small page of its own, without the app. */
const path = require('node:path');
const { test, expect } = require('./support.js');

const HOUSES = ['cabin', 'cottage', 'lodge', 'chapel'];
const file = (name) => path.join(__dirname, '..', name);

test.beforeEach(async ({ page }) => {
  await page.setContent(
    '<div class="village" id="map"><p data-day-ends>Day</p>' +
    ['tree', 'lamp', ...HOUSES].map((kind, i) =>
      '<div data-scenery="' + kind + '" data-windows="2" style="--size:90px;left:' + (i % 3) * 110 + 'px;top:' + (60 + 160 * Math.floor(i / 3)) + 'px"></div>'
    ).join('') +
    '<div style="height:3000px"></div><div class="panel" data-night-by><button type="button">Read</button> last panel</div></div>');
  await page.addStyleTag({ path: file('styles.css') });
  await page.addScriptTag({ path: file('village.js') });
  await page.evaluate(() => {
    window.hits = [];
    window.mount = () => Village.mountVillage(document.getElementById('map'), { onHit: ({ kind }) => window.hits.push(kind) });
    window.village = window.mount();
  });
});

const hits = (page) => page.evaluate(() => window.hits);
const night = (page) => page.evaluate(() => Number(document.getElementById('map').style.getPropertyValue('--night')));
// Clicks a drawn part of a piece of scenery.
const clickOn = (page, kind) => page.locator('[data-scenery="' + kind + '"] svg > path').first().click({ force: true });

test('every kind of scenery is drawn for day and night, and hidden from screen readers', async ({ page }) => {
  for (const kind of ['tree', 'lamp', ...HOUSES]) {
    const piece = page.locator('[data-scenery="' + kind + '"]');
    await expect(piece).toHaveAttribute('aria-hidden', 'true');
    await expect(piece.locator('svg > .at-night')).toHaveCount(1);
    expect(await piece.locator('[data-falling-snow]').count()).toBeGreaterThan(1);
    expect(await piece.innerHTML()).not.toMatch(/undefined|NaN/);
  }
});

test('setWindows lights exactly that many of a house\'s four windows', async ({ page }) => {
  for (const kind of HOUSES) {
    const house = page.locator('[data-scenery="' + kind + '"]');
    await expect(house.locator('.pane')).toHaveCount(4);
    await expect(house.locator('.pane.on')).toHaveCount(2); // from data-windows
    for (const count of [0, 1, 2, 3, 4, 0]) {
      await house.evaluate((el, n) => Village.setWindows(el, n), count);
      await expect(house.locator('.pane.on')).toHaveCount(count);
      await expect(house).toHaveAttribute('data-lit', String(count === 4));
    }
  }
  await expect(page.locator('[data-scenery="tree"] .pane, [data-scenery="lamp"] .pane')).toHaveCount(0);
});

test('a click throws a snowball that reports what it hit and lights no window', async ({ page }) => {
  for (const kind of ['tree', 'chapel']) await clickOn(page, kind);
  await expect.poll(() => hits(page)).toEqual(['tree', 'chapel']);
  await expect(page.locator('.pane.on')).toHaveCount(8);
  await expect(page.locator('.snowball')).toHaveCount(0);
  await page.locator('#map').click({ position: { x: 200, y: 600 } });
  await expect.poll(() => hits(page)).toEqual(['tree', 'chapel', 'snow']);
  await expect(page.locator('.snow-splat')).toHaveCount(1);
});

test('a click in a panel throws nothing', async ({ page }) => {
  await page.getByRole('button', { name: 'Read' }).click();
  await page.locator('.panel').click({ position: { x: 5, y: 5 } });
  await expect(page.locator('.snowball')).toHaveCount(0);
  expect(await hits(page)).toEqual([]);
});

test('night falls while scrolling down, and day comes back', async ({ page }) => {
  expect(await night(page)).toBe(0);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect.poll(() => night(page)).toBe(1);
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(() => night(page)).toBe(0);
});

test('with reduced motion it stays day, and a throw lands without flying', async ({ page }) => {
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect.poll(() => night(page)).toBe(1);
  await page.emulateMedia({ reducedMotion: 'reduce' }); // it can change while the page is open
  await expect.poll(() => night(page)).toBe(0);
  const after = await page.evaluate(() => {
    window.village.throwAtItem(document.querySelector('[data-scenery="cabin"]'));
    return { hits: window.hits, balls: document.querySelectorAll('.snowball, .snow-bit').length, moving: document.getAnimations().length };
  });
  expect(after).toEqual({ hits: ['cabin'], balls: 0, moving: 0 });
});

test('destroy stops a snowball in the air and leaves nothing behind', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const [flying, left] = await page.evaluate(() => {
    window.village.throwAtItem(document.querySelector('[data-scenery="cabin"]'));
    const flying = document.getAnimations();
    window.village.destroy();
    // One that goes on after its ball has left the page would still count as a hit.
    return [flying.length, { moving: flying.filter((a) => a.playState !== 'idle').length, layers: document.querySelectorAll('.snow-layer').length }];
  });
  expect(flying).toBeGreaterThan(0);
  expect(left).toEqual({ moving: 0, layers: 0 });
  // The listeners are gone too: scrolling and clicking do nothing now.
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  expect(await night(page)).toBe(0);
  await page.evaluate(() => {
    scrollTo(0, 0);
    document.querySelector('[data-scenery="tree"] path').dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  expect(await hits(page)).toEqual([]);
});

test('after mounting many times a click still throws one snowball', async ({ page }) => {
  await page.evaluate(() => {
    for (let i = 0; i < 5; i++) { window.village.destroy(); window.village = window.mount(); }
  });
  await expect(page.locator('.snow-layer')).toHaveCount(1);
  await clickOn(page, 'tree');
  await expect.poll(() => hits(page)).toEqual(['tree']);
});
