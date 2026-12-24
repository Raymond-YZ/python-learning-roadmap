'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { modules } = require('../curriculum/index.json');

const files = modules.map((mod) => require('../curriculum/modules/' + mod.id + '.json'));

test('the index says the same as each module\'s own file', () => {
  const inIndex = ({ id, title, tagline, estimatedMinutes, lessons, exercises }) => ({
    id, title, tagline, estimatedMinutes,
    lessons: lessons.map((l) => ({ id: l.id, title: l.title, minutes: l.minutes })),
    exercises: exercises.map((e) => ({ id: e.id, title: e.title, difficulty: e.difficulty })),
  });
  assert.deepEqual(files.map(inIndex), modules);
});

// Progress is saved by id, so two items with one id would be marked together.
test('no two lessons and no two exercises share an id', () => {
  for (const list of ['lessons', 'exercises']) {
    const ids = modules.flatMap((mod) => mod[list].map((item) => item.id));
    assert.equal(new Set(ids).size, ids.length);
  }
});

test('every lesson has text and takeaways, and every exercise a prompt and a solution', () => {
  for (const mod of files) {
    for (const l of mod.lessons) assert.ok(l.body && l.keyPoints.length, l.id);
    for (const e of mod.exercises) assert.ok(e.prompt && e.solution, e.id);
  }
});
