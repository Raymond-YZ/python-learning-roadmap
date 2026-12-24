'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  lessonDone, exerciseDone, isIdMap, courseSteps, allExercises, moduleStats, overallStats, firstIncomplete,
  windowsLit, stateText, inWords, capitalize,
  escapeHtml, withoutTitle, renderMarkdown, renderInline, highlightPython, codeHtml,
} = require('../helpers.js');

const MODULES = [
  { id: 'a', lessons: [{ id: 'a1' }, { id: 'a2' }], exercises: [{ id: 'ax1' }] },
  { id: 'b', lessons: [{ id: 'b1' }], exercises: [{ id: 'bx1' }, { id: 'bx2' }] },
];
const progress = (lessons = [], exercises = []) => ({
  lessons: Object.fromEntries(lessons.map((id) => [id, true])),
  exercises: Object.fromEntries(exercises.map((id) => [id, true])),
  updatedAt: null,
});
// Code ids come from a counter, so tests compare without the number.
const withoutIds = (html) => html.replace(/code-\d+/g, 'code-N');

/* ---------------- progress ---------------- */

test('lessonDone and exerciseDone look only at their own list', () => {
  const p = progress(['a1'], ['ax1']);
  assert.equal(lessonDone(p, 'a1'), true);
  assert.equal(lessonDone(p, 'ax1'), false);
  assert.equal(exerciseDone(p, 'ax1'), true);
  assert.equal(exerciseDone(p, 'a1'), false);
});

test('isIdMap accepts only plain objects', () => {
  assert.deepEqual([{}, { a: true }].map(isIdMap), [true, true]);
  assert.deepEqual([[], null, undefined, 'a', 1].map(isIdMap), [false, false, false, false, false]);
});

test('courseSteps gives each module\'s lessons, then its exercises, before the next module', () => {
  assert.deepEqual(courseSteps(MODULES).map((s) => s.module.id + ':' + s.kind + ':' + s.id),
    ['a:lesson:a1', 'a:lesson:a2', 'a:exercise:ax1', 'b:lesson:b1', 'b:exercise:bx1', 'b:exercise:bx2']);
});

test('allExercises keeps course order', () => {
  assert.deepEqual(allExercises(MODULES).map((x) => x.module.id + ':' + x.exercise.id), ['a:ax1', 'b:bx1', 'b:bx2']);
});

test('moduleStats counts lessons and exercises', () => {
  assert.deepEqual(moduleStats(MODULES[0], progress(['a1', 'b1'], ['ax1'])), {
    total: 3, done: 2, lessonsTotal: 2, lessonsDone: 1, exTotal: 1, exDone: 1,
  });
});

test('overallStats adds up all modules and rounds the percentage', () => {
  assert.deepEqual(overallStats(MODULES, progress(['a1'], ['bx1'])), {
    total: 6, done: 2, pct: 33, lessonsTotal: 3, lessonsDone: 1, exTotal: 3, exDone: 1,
  });
  assert.equal(overallStats([], progress()).pct, 0);
});

test('firstIncomplete finishes a module, lessons then exercises, before the next one', () => {
  const next = (lessons, exercises) => firstIncomplete(MODULES, progress(lessons, exercises));
  assert.equal(next().id, 'a1');
  const practice = next(['a1', 'a2']);
  assert.deepEqual([practice.kind, practice.module.id, practice.id], ['exercise', 'a', 'ax1']);
  assert.equal(next(['a1', 'a2'], ['ax1']).id, 'b1');
  assert.equal(next(['a2', 'b1'], ['ax1']).id, 'a1');
  assert.equal(next(['a1', 'a2', 'b1'], ['ax1', 'bx1', 'bx2']), null);
});

test('windowsLit lights one window per finished quarter, and four only when all is done', () => {
  const lit = (done, total) => windowsLit({ done, total });
  assert.deepEqual([0, 1, 2, 3, 4, 5, 7, 8, 9, 10].map((done) => lit(done, 10)), [0, 0, 0, 1, 1, 2, 2, 3, 3, 4]);
  for (let total = 1; total <= 40; total++) {
    assert.equal(lit(total, total), 4);
    assert.ok(lit(total - 1, total) < 4);
  }
  assert.equal(lit(0, 0), 0);
});

test('stateText and inWords read as plain words', () => {
  assert.deepEqual([[0, 7], [3, 7], [7, 7], [0, 0]].map(([done, total]) => stateText({ done, total })),
    ['Not started', '3 of 7 done', 'Finished', 'Not started']);
  assert.deepEqual([0, 12, 13].map(inWords), ['no', 'twelve', '13']);
  assert.deepEqual(['python', 'JSON', ''].map(capitalize), ['Python', 'JSON', '']);
});

/* ---------------- markdown ---------------- */

test('escapeHtml escapes markup characters', () => {
  assert.equal(escapeHtml('<b a="1">&</b>'), '&lt;b a=&quot;1&quot;&gt;&amp;&lt;/b&gt;');
});

test('renderMarkdown handles headings, paragraphs and lists', () => {
  assert.equal(renderMarkdown(''), '');
  assert.equal(renderMarkdown(undefined), '');
  assert.equal(renderMarkdown('# One\n## Two\n### Three'), '<h2>One</h2><h2>Two</h2><h3>Three</h3>');
  assert.equal(renderMarkdown('one\ntwo\n\nthree'), '<p>one two</p><p>three</p>');
  assert.equal(renderMarkdown('- a\n- b'), '<ul><li>a</li><li>b</li></ul>');
  assert.equal(renderMarkdown('1. a\n2. b'), '<ol><li>a</li><li>b</li></ol>');
});

test('renderMarkdown handles bold and inline code', () => {
  assert.equal(renderMarkdown('**bold** and `x < 1`'), '<p><strong>bold</strong> and <code>x &lt; 1</code></p>');
  assert.equal(renderMarkdown('`**kwargs`'), '<p><code>**kwargs</code></p>');
});

test('renderMarkdown escapes HTML from the curriculum', () => {
  assert.equal(renderMarkdown('<img src=x onerror=alert(1)>'), '<p>&lt;img src=x onerror=alert(1)&gt;</p>');
});

test('renderMarkdown highlights Python fences and leaves other languages plain', () => {
  assert.equal(withoutIds(renderMarkdown('Before\n```python\nx = 1\n```\nAfter')), withoutIds(
    '<p>Before</p>' + codeHtml('x = 1', 'python') + '<p>After</p>'));
  assert.match(renderMarkdown('```\nx = 1\n```'), /tok-num/); // no language means Python
  assert.match(renderMarkdown('```bash\npip install x\n```'), /<code id="code-\d+">pip install x<\/code>/);
});

test('renderMarkdown shows *italic* as emphasis', () => {
  assert.equal(renderMarkdown('it is a *logic* bug'), '<p>it is a <em>logic</em> bug</p>');
  assert.equal(renderMarkdown('*most recent call\nfirst* (crash at top)'), '<p><em>most recent call first</em> (crash at top)</p>');
  assert.equal(renderMarkdown('- **what:** it is *worse*'), '<ul><li><strong>what:</strong> it is <em>worse</em></li></ul>');
  assert.equal(renderMarkdown('the key *must* exist, *always*.'), '<p>the key <em>must</em> exist, <em>always</em>.</p>');
});

test('renderMarkdown leaves Python stars and multiplication alone', () => {
  for (const text of [
    '*args', '**kwargs', '*args and **kwargs', '*args/**kwargs', '(*args, **kwargs)', '**kwargs and **options',
    '*args and *rest', 'f(*a,*b)', '2 * 3', '2 * 3 * 4', '2*3*4', '2 ** 3 ** 4', '2 * pi * r',
  ]) assert.equal(renderMarkdown(text), '<p>' + text + '</p>');
  assert.equal(renderMarkdown('`*args*`'), '<p><code>*args*</code></p>');
  assert.match(renderMarkdown('```text\na *b* c\n```'), />a \*b\* c<\/code>/);
});

test('renderMarkdown keeps unfinished markup as text', () => {
  for (const text of ['**bold', 'a ` b', '#hashtag', '-5 degrees'])
    assert.equal(renderMarkdown(text), '<p>' + text + '</p>');
  assert.equal(renderMarkdown('```python\nx = 1'), '<p>```python x = 1</p>');
});

test('renderMarkdown keeps several code blocks and code spans in order', () => {
  const html = renderMarkdown('`a` and `b`\n```text\nfirst $& $1\n```\n```text\nsecond\n```');
  assert.match(html, /<code>a<\/code> and <code>b<\/code>.*first \$&amp; \$1.*second/s);
});

test('a list ends a paragraph, and a blank line ends a list', () => {
  assert.equal(renderMarkdown('one\n- a\n\ntwo'), '<p>one</p><ul><li>a</li></ul><p>two</p>');
});

test('renderInline has no paragraph around it', () => {
  assert.equal(renderInline('`sep` goes *between* <them>'), '<code>sep</code> goes <em>between</em> &lt;them&gt;');
});

test('withoutTitle drops a first heading that repeats the title', () => {
  assert.equal(withoutTitle('# Hello\n\nText', 'Hello'), 'Text');
  assert.equal(withoutTitle('# *args and **kwargs\nText', '*args and **kwargs'), 'Text');
});

test('withoutTitle keeps everything else', () => {
  for (const body of ['# Other\n\nText', '## Hello\n\nText', 'Hello\n\nText', 'Text\n\n# Hello', ''])
    assert.equal(withoutTitle(body, 'Hello'), body);
  assert.equal(withoutTitle(undefined, 'Hello'), '');
});

test('no lesson or exercise in the curriculum shows its title twice', () => {
  const folder = path.join(__dirname, '../curriculum/modules');
  for (const file of fs.readdirSync(folder)) {
    const mod = JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8'));
    for (const item of [...mod.lessons, ...mod.exercises]) {
      const firstLine = withoutTitle(item.body || item.prompt, item.title).split('\n')[0];
      assert.notEqual(firstLine.replace(/^#+ /, ''), item.title, item.id);
    }
  }
});

/* ---------------- highlighting ---------------- */

test('highlightPython marks each kind of token', () => {
  assert.equal(
    highlightPython('@wraps\ndef hi(n):  # note\n    print("a", 1)'),
    '<span class="tok-deco">@wraps</span>\n' +
    '<span class="tok-kw">def</span> <span class="tok-fn">hi</span>(n):  <span class="tok-com"># note</span>\n' +
    '    <span class="tok-bi">print</span>(<span class="tok-str">&quot;a&quot;</span>, <span class="tok-num">1</span>)'
  );
});

test('highlightPython escapes code and never changes its text', () => {
  const code = 'if a < b and "<i>":\n    x = """two\nlines"""';
  const text = highlightPython(code).replace(/<\/?span[^>]*>/g, '');
  assert.equal(text, escapeHtml(code));
});

test('highlightPython does not look for tokens inside strings and comments', () => {
  assert.equal(highlightPython('"# for 1"'), '<span class="tok-str">&quot;# for 1&quot;</span>');
  assert.equal(highlightPython('# "def" 1'), '<span class="tok-com"># &quot;def&quot; 1</span>');
  assert.equal(highlightPython('format_1'), 'format_1');
});

test('codeHtml escapes the code and gives each block its own id', () => {
  assert.match(codeHtml('<b>', 'html'), /<span>Html<\/span>.*&lt;b&gt;/);
  assert.notEqual(codeHtml('x', 'text'), codeHtml('x', 'text'));
});

test('codeHtml wires the copy button to its own code', () => {
  const html = codeHtml('x', 'python');
  const id = html.match(/data-target="(code-\d+)"/)[1];
  assert.ok(html.includes('<code id="' + id + '">'));
});
