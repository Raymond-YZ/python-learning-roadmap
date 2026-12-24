'use strict';
/*
 * Shared by all browser tests. Every test that uses this `test` also fails on a console error,
 * an uncaught error or a request to another server.
 */
const { test: base, expect } = require('@playwright/test');
const { modules } = require('../curriculum/index.json');

const STORAGE_KEY = 'pyroadmap.progress.v1';

const test = base.extend({
  // For tests that break something on purpose: a pattern of the console errors that are fine.
  expectedErrors: [null, { option: true }],
  watchPage: [async ({ page, baseURL, expectedErrors }, use) => {
    const problems = [];
    page.on('pageerror', (e) => problems.push('uncaught: ' + e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !(expectedErrors && expectedErrors.test(m.text()))) problems.push('console: ' + m.text());
    });
    page.on('request', (r) => {
      if (!r.url().startsWith(baseURL) && !/^(data|blob|about):/.test(r.url())) problems.push('external: ' + r.url());
    });
    await use();
    expect(problems).toEqual([]);
  }, { auto: true }],
});

const findModule = (id) => modules.find((m) => m.id === id);
const asDone = (items) => Object.fromEntries(items.map((x) => [x.id, true]));

// Progress as the app saves it, with every lesson and exercise of the given modules done.
function finished(...ids) {
  const mods = ids.map(findModule);
  return {
    lessons: asDone(mods.flatMap((m) => m.lessons)),
    exercises: asDone(mods.flatMap((m) => m.exercises)),
    updatedAt: '2026-01-02T03:04:05.000Z',
  };
}

// The first `count` lessons and exercises of one module.
function partly(id, count) {
  const mod = findModule(id);
  return {
    lessons: asDone(mod.lessons.slice(0, count)),
    exercises: asDone(mod.exercises.slice(0, Math.max(0, count - mod.lessons.length))),
    updatedAt: null,
  };
}

// Puts progress in the browser before the app starts. Reloading the page doesn't put it back.
async function seed(page, progress) {
  await page.addInitScript(([key, value]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', 'yes');
    localStorage.setItem(key, value);
  }, [STORAGE_KEY, typeof progress === 'string' ? progress : JSON.stringify(progress)]);
}

const saved = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), STORAGE_KEY);

// Below this width the chosen module is one line at the bottom of the map.
const isNarrow = (page) => page.viewportSize().width <= 1240;

async function openPanel(page) {
  if (isNarrow(page)) await page.locator('#chosen-toggle').click();
}

module.exports = { test, expect, modules, STORAGE_KEY, findModule, finished, partly, seed, saved, isNarrow, openPanel };
