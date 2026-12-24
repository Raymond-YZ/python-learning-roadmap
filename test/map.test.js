'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
Object.assign(globalThis, require('../helpers.js')); // in the browser, helpers.js is loaded first
const { PLACES, SURROUNDINGS, hasPlace, mapHtml, smoothPath } = require('../map.js');
const { modules } = require('../curriculum/index.json');

const NOTHING_DONE = { lessons: {}, exercises: {}, updatedAt: null };
const HOUSE_KINDS = ['cabin', 'cottage', 'lodge', 'chapel'];
const houses = (html) => html.match(/<button.*?<\/button>/gs) || [];

test('every module in the curriculum has a house, and every house a module', () => {
  assert.equal(modules.length, 12);
  assert.deepEqual(Object.keys(PLACES).sort(), modules.map((m) => m.id).sort());
  assert.equal(houses(mapHtml(modules, NOTHING_DONE, 'setup')).length, 12);
});

test('houses have a known kind and stand on the field, each on its own spot', () => {
  for (const [x, y] of [['x', 'y'], ['mx', 'my']]) {
    const spots = Object.values(PLACES).map((place) => {
      assert.ok(HOUSE_KINDS.includes(place.kind));
      assert.ok(place[x] > 0 && place[x] < 100 && place[y] > 0 && place[y] < 105, JSON.stringify(place));
      return place[x] + ' ' + place[y];
    });
    assert.equal(new Set(spots).size, 12);
  }
});

test('a module without a place has no house and does not change the others', () => {
  const extra = { ...modules[0], id: 'extra' };
  const odd = { ...modules[0], id: 'constructor' }; // a name that every object knows
  assert.deepEqual([modules[0], extra, odd].map(hasPlace), [true, false, false]);
  const html = mapHtml([extra, odd, ...modules], NOTHING_DONE, 'extra');
  assert.equal(houses(html).length, 12);
  assert.doesNotMatch(html, /undefined|NaN|data-id="extra"/);
  assert.match(html, /3\. Setup/); // it keeps its number in the course
});

test('a house shows its number, its progress and whether it is chosen', () => {
  const [setup] = modules;
  const progress = { ...NOTHING_DONE, lessons: Object.fromEntries(setup.lessons.map((l) => [l.id, true])) };
  const [first, second] = houses(mapHtml(modules, progress, 'variables'));
  assert.match(first, /data-windows="2"/); // 4 of 7
  assert.match(first, /1\. Setup &amp; First Steps<span class="sr-only">, 4 of 7 done</);
  assert.match(first, /aria-pressed="false"/);
  assert.match(second, /data-windows="0"/);
  assert.match(second, /aria-pressed="true"/);
});

test('titles from the curriculum are escaped', () => {
  const html = mapHtml([{ ...modules[0], title: '<img src=x onerror="alert(1)">' }], NOTHING_DONE, null);
  assert.ok(html.includes('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;'));
  assert.ok(!html.includes('<img'));
});

test('surroundings without a spot on the narrow map are left off it', () => {
  const html = mapHtml([], NOTHING_DONE, null);
  assert.equal((html.match(/wide-only/g) || []).length, SURROUNDINGS.filter((piece) => !('mx' in piece)).length);
  assert.doesNotMatch(html, /undefined|NaN/);
});

test('smoothPath starts at the first point and has one curve to each next point', () => {
  assert.deepEqual(smoothPath([[0, 0]]), ['M0.0 0.0']);
  const pieces = smoothPath([[0, 0], [60, 30], [120, 0]]);
  assert.equal(pieces.length, 3);
  assert.equal(pieces[0], 'M0.0 0.0');
  assert.match(pieces[1], /^C.* 60\.0 30\.0$/);
  assert.match(pieces[2], /^C.* 120\.0 0\.0$/);
});
