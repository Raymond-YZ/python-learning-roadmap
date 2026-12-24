'use strict';
const { test, expect, isNarrow } = require('./support.js');

const PAGES = ['#/', '#/module/data-structures', '#/lesson/functions-args', '#/exercise/capstone-ex4', '#/practice', '#/progress', '#/nope'];

for (const width of [320, 390, 768, 1024, 1241, 1440]) {
  test('nothing sticks out sideways at ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const hash of PAGES) {
      await page.goto('/' + hash);
      await expect(page.locator('#view h1')).toBeVisible();
      if (hash.startsWith('#/exercise')) await page.locator('[data-action="show-solution"]').click();
      // The page cuts off what is too wide, so look at each element too. Code blocks scroll on their own,
      // and a house's button has an empty border around it that may pass the edge.
      const problems = await page.evaluate(() => {
        const tooWide = [...document.querySelectorAll('header *, #view *, footer *')].filter((el) => {
          if (el.closest('[aria-hidden], .sr-only, pre > *') || el.matches('.place') || !el.checkVisibility()) return false;
          const box = el.getBoundingClientRect();
          return box.width > 0 && (box.left < -1 || box.right > document.documentElement.clientWidth + 1);
        });
        const page = document.scrollingElement;
        return [...tooWide.map((el) => el.outerHTML.slice(0, 80)), ...(page.scrollWidth > page.clientWidth ? ['the page scrolls'] : [])];
      });
      expect(problems, hash).toEqual([]);
    }
  });

  test('every house and its sign can be seen and clicked at ' + width + ' px', async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await expect(page.locator('.place')).toHaveCount(12);
    await page.evaluate(() => document.fonts.ready);
    const covered = await page.evaluate(() => [...document.querySelectorAll('.place')].filter((place) => {
      place.scrollIntoView({ block: 'center', behavior: 'instant' });
      const sign = place.querySelector('.sign').getBoundingClientRect();
      const middle = sign.left + sign.width / 2;
      return [sign.top + 4, sign.bottom - 4].some((y) => document.elementFromPoint(middle, y)?.closest('.place') !== place);
    }).map((place) => place.dataset.id));
    expect(covered).toEqual([]);
  });
}

test('on a narrow screen the chosen module is one line that opens and closes', async ({ page }) => {
  await page.goto('/');
  const line = page.locator('#chosen-toggle');
  if (!isNarrow(page)) {
    await expect(line).toBeHidden();
    await expect(page.locator('#chosen-main')).toBeVisible();
    return;
  }
  await expect(page.locator('#chosen-main')).toBeHidden();
  const box = await page.locator('#chosen').boundingBox();
  expect(box.height).toBeLessThan(80);
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize().height);
  await line.click();
  await expect(line).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#throw')).toBeVisible();
  await page.locator('#chosen').evaluate((el) => { el.style.maxHeight = '240px'; el.scrollTo(0, el.scrollHeight); });
  await expect(line).toBeInViewport({ ratio: 1 }); // a short screen scrolls the panel, but never its first line
  await line.click();
  await expect(line).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#chosen-main')).toBeHidden();
});
