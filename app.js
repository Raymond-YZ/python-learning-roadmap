'use strict';
/*
 * Python Learning Roadmap — app logic. No dependencies.
 * Progress is stored in localStorage under a fixed key, so closing and
 * reopening the app (served from the same origin by run.py) keeps it.
 */

const INDEX_URL = 'curriculum/index.json';
const STORAGE_KEY = 'pyroadmap.progress.v1';

const moduleUrl = (id) => 'curriculum/modules/' + id + '.json';

const state = {
  curriculum: null, // { version, modules: [...] } — light index entries until a module is opened
  moduleCache: {}, // id -> full module object
  progress: { lessons: {}, exercises: {}, updatedAt: null },
  loadError: null,
};

// Full module objects replace their light index entries once loaded,
// so moduleStats() and friends work on either form.
async function ensureModule(id) {
  if (state.moduleCache[id]) return state.moduleCache[id];
  const r = await fetch(moduleUrl(id));
  if (!r.ok) throw new Error('HTTP ' + r.status + ' loading ' + moduleUrl(id));
  const mod = await r.json();
  state.moduleCache[id] = mod;
  const i = state.curriculum.modules.findIndex((m) => m.id === id);
  if (i >= 0) state.curriculum.modules[i] = mod;
  return mod;
}

function moduleOfLesson(lessonId) {
  for (const m of state.curriculum.modules)
    if (m.lessons.some((l) => l.id === lessonId)) return m.id;
  return null;
}

function moduleOfExercise(exerciseId) {
  for (const m of state.curriculum.modules)
    if (m.exercises.some((e) => e.id === exerciseId)) return m.id;
  return null;
}

/* ---------------- progress store ---------------- */

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      state.progress = {
        lessons: p && isIdMap(p.lessons) ? p.lessons : {},
        exercises: p && isIdMap(p.exercises) ? p.exercises : {},
        updatedAt: (p && p.updatedAt) || null,
      };
    }
  } catch (e) {
    state.progress = { lessons: {}, exercises: {}, updatedAt: null };
  }
}

// False when the browser refused, so progress lasts only until the page closes.
function saveProgress() {
  state.progress.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
    return true;
  } catch (e) {
    return false;
  }
}

function resetProgress() {
  state.progress = { lessons: {}, exercises: {}, updatedAt: null };
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) {}
}

function findModule(id) {
  return state.curriculum.modules.find((m) => m.id === id) || null;
}

/* ---------------- shared pieces ---------------- */

const APP_NAME = 'Python Learning Roadmap';
const linkTo = (kind, id) => '#/' + kind + '/' + encodeURIComponent(id);
const isCurrent = (yes) => (yes ? ' aria-current="page"' : '');

function announce(text) {
  document.getElementById('status').textContent = text;
}

function renderChrome() {
  const course = document.getElementById('course-pct');
  course.hidden = !state.curriculum;
  if (state.curriculum)
    course.querySelector('b').textContent = overallStats(state.curriculum.modules, state.progress).pct + '%';

  const h = location.hash || '#/';
  document.querySelectorAll('.tabs a').forEach((a) => {
    const tab = a.getAttribute('data-tab');
    const active =
      (tab === 'roadmap' && (h === '#/' || h.startsWith('#/module/') || h.startsWith('#/lesson/'))) ||
      (tab === 'practice' && (h === '#/practice' || h.startsWith('#/exercise/'))) ||
      (tab === 'progress' && h === '#/progress');
    // "true" on the pages under a tab, "page" on the tab's own page.
    if (active) a.setAttribute('aria-current', a.getAttribute('href') === h ? 'page' : 'true');
    else a.removeAttribute('aria-current');
  });
}

// One piece of scenery. `style` is plain CSS, and --size in it sets the width.
function piece(kind, style, attributes = '') {
  return '<div data-scenery="' + kind + '" style="' + style + '" ' + attributes + '></div>';
}

const WIDE_ONLY = 'class="wide-only"';

function endGrove() {
  return (
    '<div class="grove">' +
    piece('tree', '--size:clamp(58px,6vw,84px);left:6%;bottom:16%') +
    piece('tree', '--size:clamp(46px,5vw,62px);left:15%;bottom:42%') +
    piece('tree', '--size:72px;left:24%;bottom:10%', WIDE_ONLY) +
    piece('lamp', '--size:32px;left:36%;bottom:26%') +
    piece('lamp', '--size:32px;right:31%;bottom:40%') +
    piece('tree', '--size:66px;right:21%;bottom:14%', WIDE_ONLY) +
    piece('tree', '--size:clamp(56px,6vw,82px);right:11%;bottom:36%') +
    piece('tree', '--size:60px;right:3%;bottom:12%') +
    '</div>'
  );
}

function smallGrove() {
  return (
    '<div class="grove small">' +
    piece('tree', '--size:clamp(54px,6vw,80px);left:10%;bottom:14%') +
    piece('tree', '--size:60px;left:19%;bottom:38%', WIDE_ONLY) +
    piece('tree', '--size:clamp(56px,6vw,82px);right:12%;bottom:20%') +
    '</div>'
  );
}

// The title of Practice and Progress, straight on the snow with a few firs beside it.
function pageTop(title, rest) {
  return (
    '<div class="page-top"><h1 tabindex="-1">' + title + '</h1>' + rest +
    piece('tree', '--size:74px;right:16%;bottom:12%', WIDE_ONLY) +
    piece('lamp', '--size:32px;right:12%;bottom:6%', WIDE_ONLY) +
    piece('tree', '--size:clamp(52px,6vw,86px);right:2%;bottom:18%') +
    '</div>'
  );
}

// A small window with four panes, lit like the module's house. Always beside words that say the same.
function windowPanes(lit) {
  const spots = [[2, 13], [12, 13], [2, 2], [12, 2]]; // bottom row first, as on the houses
  return (
    '<svg class="panes" viewBox="0 0 22 24" aria-hidden="true"><rect class="frame" width="22" height="24"/>' +
    spots.map(([x, y], i) => '<rect' + (i < lit ? ' class="on"' : '') + ' x="' + x + '" y="' + y + '" width="8" height="9"/>').join('') +
    '</svg>'
  );
}

function moduleFacts(mod) {
  return mod.estimatedMinutes + ' min · ' + mod.lessons.length + ' lessons · ' + mod.exercises.length + ' exercises';
}

function windowsText(st) {
  const lit = windowsLit(st);
  if (lit === 4) return 'All four windows are lit.';
  return capitalize(inWords(lit)) + (lit === 1 ? ' window' : ' windows') + ' lit so far.';
}

function markHtml(done) {
  return done ? '<span aria-hidden="true">✓</span><span class="sr-only">Done:</span>' : '';
}

function itemRow(kind, item, end, current) {
  const id = escapeHtml(item.id);
  return (
    '<li><a href="' + linkTo(kind, item.id) + '"' + isCurrent(item.id === current) + '>' +
    '<span class="tick" data-mark="' + kind + '" data-id="' + id + '">' + markHtml(itemDone(kind, item.id)) + '</span>' +
    '<span class="t">' + escapeHtml(item.title) + '</span><span class="end">' + end + '</span></a></li>'
  );
}

function lessonList(mod, current) {
  return '<ol class="item-list">' +
    mod.lessons.map((l) => itemRow('lesson', l, l.minutes ? l.minutes + ' min' : '', current)).join('') + '</ol>';
}

function exerciseList(mod, current) {
  return '<ol class="item-list">' +
    mod.exercises.map((e) => itemRow('exercise', e, escapeHtml(capitalize(e.difficulty || '')), current)).join('') + '</ol>';
}

function toggleLabel(kind, done) {
  if (kind === 'module') return done ? '✓ Module complete' : 'I already know this: mark module complete';
  return done ? '✓ ' + capitalize(kind) + ' complete' : 'Mark ' + kind + ' complete';
}

function toggleRow(kind, id, note) {
  const done = itemDone(kind, id);
  return (
    '<div class="complete-row"><button type="button" class="btn' + (kind === 'module' ? ' quiet' : '') + (done ? ' done-state' : '') +
    '" data-action="toggle-' + kind + '" data-id="' + escapeHtml(id) + '">' + toggleLabel(kind, done) + '</button>' +
    '<p id="complete-note">' + note + '</p></div>'
  );
}

function itemDone(kind, id) {
  if (kind === 'lesson') return lessonDone(state.progress, id);
  if (kind === 'exercise') return exerciseDone(state.progress, id);
  const st = moduleStats(findModule(id), state.progress);
  return st.total > 0 && st.done === st.total;
}

// After a change on the open page, update only what shows progress. Drawing the whole page again
// would lose the scroll position, the keyboard focus and an open solution.
function showProgressInPlace(kind, id) {
  for (const k of ['lesson', 'exercise', 'module']) {
    document.querySelectorAll('[data-action="toggle-' + k + '"]').forEach((btn) => {
      const done = itemDone(k, btn.dataset.id);
      btn.classList.toggle('done-state', done);
      btn.textContent = toggleLabel(k, done);
    });
    document.querySelectorAll('[data-mark="' + k + '"]').forEach((mark) => {
      mark.innerHTML = markHtml(itemDone(k, mark.dataset.id));
    });
  }
  const mod = kind === 'module' ? findModule(id) : findModule(kind === 'lesson' ? moduleOfLesson(id) : moduleOfExercise(id));
  const st = moduleStats(mod, state.progress);
  document.querySelectorAll('[data-scenery][data-module]').forEach((house) => Village.setWindows(house, windowsLit(st)));
  document.querySelectorAll('[data-state]').forEach((el) => { el.textContent = stateText(st); });
  renderChrome();

  const where = mod.title + ': ' + stateText(st).toLowerCase() + '. Course: ' +
    overallStats(state.curriculum.modules, state.progress).pct + '%.';
  document.getElementById('complete-note').textContent = where;
  announce(capitalize(kind) + (itemDone(kind, id) ? ' marked complete. ' : ' marked not done. ') + where);
}

/* ---------------- roadmap ---------------- */

let chosenId = null; // the module whose panel is open beside the map

// Where "Continue" goes. It also decides which house is chosen first.
function nextStep() {
  const next = firstIncomplete(state.curriculum.modules, state.progress);
  if (!next) return null;
  const list = next.kind === 'lesson' ? next.module.lessons : next.module.exercises;
  const i = list.findIndex((x) => x.id === next.id);
  return { ...next, title: list[i].title, position: next.kind + ' ' + (i + 1) + ' of ' + list.length, href: linkTo(next.kind, next.id) };
}

// The part of the chosen module's panel above the lesson list.
function chosenMain(mod) {
  const st = moduleStats(mod, state.progress);
  const next = nextStep();
  const isNext = next && next.module.id === mod.id;
  return (
    '<h2>' + escapeHtml(mod.title) + '</h2>' +
    '<p class="tagline">' + escapeHtml(mod.tagline || '') + '</p>' +
    '<p class="meta">' + moduleFacts(mod) + '<br>' + stateText(st) + '. ' + windowsText(st) + '</p>' +
    '<div class="buttons">' +
    (isNext ? '<a class="btn" href="' + next.href + '">Continue: ' + escapeHtml(next.title) + '</a>' : '') +
    '<a class="btn' + (isNext ? ' quiet' : '') + '" href="' + linkTo('module', mod.id) + '">Open module</a>' +
    '<button type="button" class="btn quiet" id="throw" data-action="throw">Throw a snowball</button></div>' +
    (next && !isNext ? '<p class="elsewhere"><a href="' + next.href + '">Continue: ' + escapeHtml(next.title) + '</a></p>' : '')
  );
}

function chosenLine(mod) {
  const st = moduleStats(mod, state.progress);
  return windowPanes(windowsLit(st)) + '<span class="name">' + escapeHtml(mod.title) + '</span>' +
    '<span class="line-state">' + stateText(st) + '</span>';
}

function chosenLessons(mod) {
  return '<details open><summary>' + mod.lessons.length + ' lessons</summary>' + lessonList(mod) + '</details>';
}

// Beside the map on wide screens. On narrow ones it is one line at the bottom, and .open shows the rest.
function chosenPanel(mod) {
  const next = nextStep();
  return (
    '<section class="panel chosen" id="chosen" aria-label="Chosen module">' +
    '<div class="chosen-bar"><button type="button" id="chosen-toggle" data-action="toggle-chosen" aria-expanded="false" ' +
    'aria-controls="chosen-main chosen-lessons">' + chosenLine(mod) + '</button>' +
    (next
      ? '<a class="btn" href="' + next.href + '">Continue<span class="sr-only">: ' + escapeHtml(next.title) + '</span></a>'
      : '<a class="btn" href="#/progress">Progress</a>') +
    '</div>' +
    '<div class="chosen-more" id="chosen-main">' + chosenMain(mod) + '</div>' +
    '<div class="takeaway" id="takeaway"><p role="status"></p>' +
    '<button type="button" data-action="close-takeaway">Close</button></div>' +
    '<div class="chosen-more" id="chosen-lessons">' + chosenLessons(mod) + '</div></section>'
  );
}

function openChosen(open) {
  document.getElementById('chosen').classList.toggle('open', open);
  document.getElementById('chosen-toggle').setAttribute('aria-expanded', String(open));
}

function chooseHouse(id) {
  const mod = findModule(id);
  if (!mod) return;
  chosenId = id;
  document.querySelectorAll('.place').forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.id === id)));
  document.getElementById('chosen-toggle').innerHTML = chosenLine(mod);
  document.getElementById('chosen-main').innerHTML = chosenMain(mod);
  document.getElementById('chosen-lessons').innerHTML = chosenLessons(mod);
  showTakeaway('');
}

// A click on the chosen house and the "Throw a snowball" button both end here.
function throwAtChosen() {
  const place = [...document.querySelectorAll('.place')].find((el) => el.dataset.id === chosenId) ||
    document.querySelector('.place'); // a module without a house: throw at the first one instead
  if (!place) return;
  if (document.getElementById('chosen').classList.contains('open')) {
    // The open panel covers the map on a phone. Keep the focus on the part of it that stays.
    openChosen(false);
    document.getElementById('chosen-toggle').focus({ preventScroll: true });
  }
  const r = place.getBoundingClientRect();
  if (r.top < 100 || r.bottom > window.innerHeight - 90) place.scrollIntoView({ block: 'center', behavior: 'instant' });
  thrownFor = chosenId;
  village.throwAtItem(place.querySelector('.scenery'));
}

function showTakeaway(html) {
  const box = document.getElementById('takeaway');
  box.classList.toggle('on', html !== '');
  box.querySelector('p').innerHTML = html;
}

const HIT_TEXT = { tree: 'The fir dropped its snow.', lamp: 'Snow off the lamp.', snow: 'That one landed in open snow.' };
let hitCount = 0;
let thrownFor = null; // the module that was chosen when the last snowball left

// A snowball landed. A house answers with a key takeaway from its module; progress never changes.
async function showHit({ item, kind }) {
  const hit = ++hitCount;
  const box = document.getElementById('takeaway');
  let html = HIT_TEXT[kind];
  if (item && item.dataset.module) {
    const { id, title } = findModule(item.dataset.module);
    try {
      const mod = await ensureModule(id); // the index has no takeaways, so the module's own file is needed
      const points = mod.lessons.flatMap((l) => l.keyPoints || []);
      html = points.length
        ? 'From ' + escapeHtml(title) + ': ' + renderInline(points[hit % points.length])
        : escapeHtml(title) + ' has no key takeaways yet.';
    } catch (e) {
      html = 'The key takeaway from ' + escapeHtml(title) + ' could not load. Check that the app is still running, then try again.';
    }
  }
  // Flying and loading take a moment: the person may have thrown again, chosen another house or left the page.
  const isStale = hit !== hitCount || (item && item.dataset.module && thrownFor !== chosenId);
  if (!isStale && box && box.isConnected) showTakeaway(html);
}

function viewRoadmap() {
  const mods = state.curriculum.modules;
  const s = overallStats(mods, state.progress);
  const next = nextStep();
  const chosen = next ? next.module : mods[mods.length - 1];
  chosenId = chosen.id;
  const rows = mods.map((m, i) => {
    const st = moduleStats(m, state.progress);
    return (
      '<li>' + windowPanes(windowsLit(st)) + '<div><h3><a href="' + linkTo('module', m.id) + '">' + (i + 1) + '. ' + escapeHtml(m.title) + '</a></h3>' +
      '<p>' + escapeHtml(m.tagline || '') + '</p>' +
      '<p class="meta">' + moduleFacts(m) + ' · <span class="state">' + stateText(st) + '</span></p></div></li>'
    );
  }).join('');
  const last = next
    ? '<h2>' + (s.done ? 'Pick up where you left off' : 'Start here') + '</h2>' +
      '<p>' + escapeHtml(next.module.title) + ', ' + next.position + ': ' + escapeHtml(next.title) + '.</p>' +
      '<a class="btn" href="' + next.href + '">' + (s.done ? 'Continue' : 'Start') + ' the ' + next.kind + '</a>'
    : '<h2>Every house is lit</h2><p>All ' + s.lessonsTotal + ' lessons and ' + s.exTotal + ' exercises are done.</p>' +
      '<a class="btn" href="#/progress">See your progress</a>';
  return (
    '<section class="map-first"><div class="field" id="field"><div class="intro"><h1 tabindex="-1">Your Python roadmap</h1>' +
    '<p data-day-ends>' + capitalize(inWords(mods.length)) + ' modules, ' + inWords(mods.filter(hasPlace).length) + ' houses. ' +
    s.lessonsDone + ' of ' + s.lessonsTotal + ' lessons and ' + s.exDone + ' of ' + s.exTotal +
    ' exercises are done. Four lit windows mean a finished module.</p></div>' +
    mapHtml(mods, state.progress, chosenId) + '</div>' + chosenPanel(chosen) + '</section>' +
    '<section class="wrap"><div class="panel"><h2>All modules</h2>' +
    '<ol class="all-modules" style="--rows:' + Math.ceil(mods.length / 2) + '">' + rows + '</ol></div></section>' +
    endGrove() +
    '<section class="wrap last" data-night-by><div class="panel warm">' + last + '</div></section>'
  );
}

/* ---------------- other views ---------------- */

// Module, lesson and exercise pages: the module's house at the side, the content next to it.
function withHouse(mod, card, content) {
  const st = moduleStats(mod, state.progress);
  const kind = hasPlace(mod) ? PLACES[mod.id].kind : 'cabin';
  return (
    '<div class="with-house"><aside class="house-card" aria-label="' + escapeHtml(mod.title) + ' module"><div class="plot">' +
    piece(kind, '--size:' + (kind === 'chapel' ? 104 : 126) + 'px;left:24%;bottom:20px',
      'data-module="' + escapeHtml(mod.id) + '" data-windows="' + windowsLit(st) + '"') +
    piece('tree', '--size:62px;left:0;bottom:34px') + piece('tree', '--size:58px;right:0;bottom:10px') +
    '</div><div class="panel"><p class="card-title">' + escapeHtml(mod.title) + '</p>' +
    '<p class="meta" data-state>' + stateText(st) + '</p>' + card +
    '<p class="back"><a href="#/">Back to the map</a></p></div></aside>' +
    '<div class="content">' + content + '</div></div>' + smallGrove()
  );
}

function crumb(...parts) {
  return '<p class="crumb">' + ['<a href="#/">Roadmap</a>', ...parts].join(' / ') + '</p>';
}

const moduleLink = (mod) => '<a href="' + linkTo('module', mod.id) + '">' + escapeHtml(mod.title) + '</a>';

// prev and next are { kind, id, title }, or undefined at either end.
function pager(prev, next) {
  const link = (step, cls, label) => step
    ? '<a class="' + cls + '" href="' + linkTo(step.kind, step.id) + '"><span>' + label + ' ' + step.kind + '</span><span class="t">' + escapeHtml(step.title) + '</span></a>'
    : '';
  return '<nav class="pager" aria-label="Previous and next">' + link(prev, 'prev', 'Previous') + link(next, 'next', 'Next') + '</nav>';
}

function stepPager(kind, id) {
  const steps = courseSteps(state.curriculum.modules);
  const i = steps.findIndex((s) => s.kind === kind && s.id === id);
  return pager(steps[i - 1], steps[i + 1]);
}

function viewModule(mod) {
  const mods = state.curriculum.modules;
  const idx = mods.findIndex((m) => m.id === mod.id);
  const step = (m) => m && { kind: 'module', id: m.id, title: m.title };
  return withHouse(mod, '',
    '<article class="panel">' + crumb('Module ' + (idx + 1) + ' of ' + mods.length) +
    '<h1 tabindex="-1">' + escapeHtml(mod.title) + '</h1>' +
    '<p class="lead">' + escapeHtml(mod.tagline || '') + '</p>' +
    '<p class="meta">' + moduleFacts(mod) + ' · <span class="state" data-state>' + stateText(moduleStats(mod, state.progress)) + '</span></p>' +
    '<h2>Lessons</h2>' + lessonList(mod) + '</article>' +
    '<section class="panel warm"><h2>Practice</h2>' + exerciseList(mod) + toggleRow('module', mod.id, '') + '</section>' +
    pager(step(mods[idx - 1]), step(mods[idx + 1]))
  );
}

function viewLesson(mod, id) {
  const l = mod.lessons.find((x) => x.id === id);
  if (!l) return notFound('Lesson not found.');
  let html =
    '<article class="panel">' + crumb(moduleLink(mod)) + '<h1 tabindex="-1">' + escapeHtml(l.title) + '</h1>' +
    '<p class="meta">Lesson ' + (mod.lessons.indexOf(l) + 1) + ' of ' + mod.lessons.length +
    (l.minutes ? ', about ' + l.minutes + ' minutes' : '') + '</p>' +
    '<div class="lesson-body">' + renderMarkdown(withoutTitle(l.body, l.title)) + '</div>';
  if (l.jsNote) {
    html += '<section class="callout lesson-body"><h2>Coming from Java / JavaScript</h2>' + renderMarkdown(l.jsNote) + '</section>';
  }
  if (l.keyPoints && l.keyPoints.length) {
    html += '<section class="callout warm lesson-body"><h2>Key takeaways</h2><ul>' +
      l.keyPoints.map((k) => '<li>' + renderInline(k) + '</li>').join('') + '</ul></section>';
  }
  html += toggleRow('lesson', id, '') + '</article>' + stepPager('lesson', id);
  return withHouse(mod, lessonList(mod, id), html);
}

function viewExercise(mod, id) {
  const e = mod.exercises.find((x) => x.id === id);
  if (!e) return notFound('Exercise not found.');
  let html =
    '<article class="panel">' + crumb(moduleLink(mod), '<a href="#/practice">Practice</a>') +
    '<h1 tabindex="-1">' + escapeHtml(e.title) + '</h1>' +
    '<p class="meta">Exercise ' + (mod.exercises.indexOf(e) + 1) + ' of ' + mod.exercises.length +
    (e.difficulty ? ', ' + escapeHtml(e.difficulty) : '') + '</p>' +
    '<div class="lesson-body">' + renderMarkdown(withoutTitle(e.prompt, e.title)) + '</div>';
  if (e.starterCode) {
    html += '<h2>Starter code</h2>' + codeHtml(e.starterCode, 'python');
  }
  if (e.hints && e.hints.length) {
    html += '<div class="toggle-block"><button type="button" class="btn quiet" data-action="show-hints" aria-expanded="false" aria-controls="hints-block">' +
      'Show hints (' + e.hints.length + ')</button>' +
      '<ul class="hidden lesson-body" id="hints-block">' + e.hints.map((h) => '<li>' + renderInline(h) + '</li>').join('') + '</ul></div>';
  }
  html += '<div class="toggle-block"><button type="button" class="btn quiet" data-action="show-solution" aria-expanded="false" aria-controls="solution-block">' +
    'Show solution</button><div id="solution-block" class="hidden">' + codeHtml(e.solution, 'python') + '</div></div>' +
    toggleRow('exercise', id, 'Try it in your own editor first. The solution is there when you need it.') + '</article>' +
    stepPager('exercise', id);
  return withHouse(mod, exerciseList(mod, id), html);
}

function viewPractice() {
  const mods = state.curriculum.modules;
  const s = overallStats(mods, state.progress);
  const groups = mods.map((m, i) =>
    '<section><h2>' + (i + 1) + '. ' + escapeHtml(m.title) + '</h2>' + exerciseList(m) + '</section>'
  ).join('');
  const next = allExercises(mods).find((x) => !exerciseDone(state.progress, x.exercise.id));
  const last = next
    ? '<h2>Next exercise</h2><p>' + escapeHtml(next.module.title) + ': ' + escapeHtml(next.exercise.title) + '.</p>' +
      '<a class="btn" href="' + linkTo('exercise', next.exercise.id) + '">Open the exercise</a>'
    : '<h2>Every exercise is done</h2><p>They are still here if you want to try one again.</p><a class="btn" href="#/">Back to the map</a>';
  return (
    pageTop('Practice', '<p data-day-ends>' + s.exDone + ' of ' + s.exTotal +
      ' exercises done. Work them in order, or jump around. They are yours.</p>') +
    '<div class="wrap"><div class="panel practice-groups">' + groups + '</div></div>' + endGrove() +
    '<section class="wrap last" data-night-by><div class="panel warm">' + last + '</div></section>'
  );
}

function viewProgress() {
  const mods = state.curriculum.modules;
  const s = overallStats(mods, state.progress);
  const rows = mods.map((m, i) => {
    const st = moduleStats(m, state.progress);
    return '<li><a href="' + linkTo('module', m.id) + '">' + windowPanes(windowsLit(st)) +
      '<span class="t">' + (i + 1) + '. ' + escapeHtml(m.title) + '</span><span class="end">' + stateText(st) + '</span></a></li>';
  }).join('');
  return (
    pageTop('Your progress',
      '<ul class="facts"><li><b>' + s.pct + '%</b> complete</li>' +
      '<li><b>' + s.lessonsDone + '/' + s.lessonsTotal + '</b> lessons</li>' +
      '<li><b>' + s.exDone + '/' + s.exTotal + '</b> exercises</li></ul>') +
    '<div class="wrap"><section class="panel"><h2>Modules</h2><ol class="item-list two-columns" style="--rows:' + Math.ceil(mods.length / 2) + '">' + rows + '</ol></section>' +
    '<div class="panel warm keep"><section><h2>Backup</h2>' +
    '<p>Progress is saved in this browser on this machine, so it is still here when you reopen the app. ' +
    'A backup file keeps it safe if you clear the browser\'s site data.</p>' +
    '<div class="buttons"><button type="button" class="btn" data-action="export-progress">Export progress</button>' +
    '<button type="button" class="btn quiet" data-action="import-progress">Import backup</button>' +
    '<input type="file" id="import-file" accept=".json,application/json" class="hidden" aria-label="Backup file"></div>' +
    '<p id="import-msg"></p></section>' +
    '<section><h2>Start over</h2><p>Clears all lesson and exercise progress on this machine. This can\'t be undone.</p>' +
    '<button type="button" class="btn danger" data-action="reset">Reset all progress</button></section></div></div>' +
    smallGrove()
  );
}

function messagePage(title, body) {
  return '<div class="wrap message"><div class="plot">' +
    piece('tree', '--size:74px;left:8%;bottom:12px') + piece('lamp', '--size:32px;left:36%;bottom:4px') +
    piece('tree', '--size:62px;right:14%;bottom:30px') +
    '</div><div class="panel"><h1 tabindex="-1">' + title + '</h1>' + body + '</div></div>' + smallGrove();
}

function notFound(msg) {
  return messagePage('Not found', '<p>' + escapeHtml(msg) + '</p><a class="btn" href="#/">Back to the map</a>');
}

function loadFailed(title, detail) {
  return messagePage(title, '<p>' + escapeHtml(detail) + '</p>' +
    '<p>Run the app with <code>python3 run.py</code> so the curriculum files can load.</p>' +
    '<button type="button" class="btn" data-action="reload">Try again</button>');
}

/* ---------------- router ---------------- */

let village = null; // the scenery of the page on screen
let laneWatcher = null;

function drawPage(html) {
  if (village) village.destroy();
  if (laneWatcher) laneWatcher.disconnect();
  laneWatcher = null;

  const view = document.getElementById('view');
  view.innerHTML = '<div class="village">' + html + '</div>';
  const field = document.getElementById('field');
  village = Village.mountVillage(view.firstElementChild, { onHit: field ? showHit : undefined });
  if (field) {
    // Lanes start at the doors, which move when the window or a sign's text changes size.
    const mods = state.curriculum.modules;
    const here = mods.findIndex((m) => m.id === chosenId);
    const reached = mods.slice(0, here + 1).filter(hasPlace).length - 1;
    laneWatcher = new ResizeObserver(() => drawLanes(field, reached));
    laneWatcher.observe(field);
    field.querySelectorAll('.place').forEach((place) => laneWatcher.observe(place));
  }
  renderChrome();
  document.title = view.querySelector('h1').textContent + ' · ' + APP_NAME;
}

async function pageHtml() {
  if (state.loadError) return loadFailed('Couldn\'t load the curriculum', state.loadError);
  const h = location.hash || '#/';
  try {
    if (h === '#/') return viewRoadmap();
    if (h === '#/practice') return viewPractice();
    if (h === '#/progress') return viewProgress();
    if (h.startsWith('#/module/')) {
      const id = decodeURIComponent(h.slice(9));
      return findModule(id) ? viewModule(await ensureModule(id)) : notFound('Module not found.');
    }
    if (h.startsWith('#/lesson/')) {
      const id = decodeURIComponent(h.slice(9));
      const mid = moduleOfLesson(id);
      return mid ? viewLesson(await ensureModule(mid), id) : notFound('Lesson not found.');
    }
    if (h.startsWith('#/exercise/')) {
      const id = decodeURIComponent(h.slice(11));
      const mid = moduleOfExercise(id);
      return mid ? viewExercise(await ensureModule(mid), id) : notFound('Exercise not found.');
    }
    return notFound('That page doesn\'t exist.');
  } catch (err) {
    if (err instanceof URIError) return notFound('That page doesn\'t exist.'); // a broken % in the address
    return loadFailed('Couldn\'t load this page', (err && err.message) || String(err));
  }
}

let routeToken = 0;
let isFirstPage = true;

// Real navigation: the new page starts at the top, and focus goes to its title so that
// screen readers and the keyboard continue from there.
async function route() {
  const myToken = ++routeToken;
  const html = await pageHtml();
  if (myToken !== routeToken) return; // a newer navigation already won
  drawPage(html);
  window.scrollTo(0, 0);
  announce('');
  if (!isFirstPage) document.querySelector('#view h1').focus({ preventScroll: true });
  isFirstPage = false;
}

// All progress changed at once (import or reset): draw the page again, but stay in the same place.
async function redraw(message) {
  const myToken = ++routeToken;
  const html = await pageHtml();
  if (myToken !== routeToken) return;
  const top = window.scrollY;
  const action = document.activeElement && document.activeElement.getAttribute('data-action');
  drawPage(html);
  window.scrollTo(0, top);
  const again = action && document.querySelector('#view [data-action="' + action + '"]');
  if (again) again.focus({ preventScroll: true });
  announce(message);
}

/* ---------------- events ---------------- */

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const action = el.getAttribute('data-action');
  const id = el.getAttribute('data-id');
  if (action === 'toggle-lesson') {
    if (lessonDone(state.progress, id)) delete state.progress.lessons[id];
    else state.progress.lessons[id] = true;
    saveProgress();
    showProgressInPlace('lesson', id);
  } else if (action === 'toggle-exercise') {
    if (exerciseDone(state.progress, id)) delete state.progress.exercises[id];
    else state.progress.exercises[id] = true;
    saveProgress();
    showProgressInPlace('exercise', id);
  } else if (action === 'choose-house') {
    // The first click chooses a house. A click on the chosen one throws a snowball at it.
    if (id === chosenId) throwAtChosen();
    else chooseHouse(id);
  } else if (action === 'throw') {
    throwAtChosen();
  } else if (action === 'toggle-chosen') {
    openChosen(el.getAttribute('aria-expanded') !== 'true');
  } else if (action === 'close-takeaway') {
    hitCount++; // one still loading must not open it again
    showTakeaway('');
    // The Close button is gone now, so hand the focus to whichever control of the panel is visible.
    [document.getElementById('chosen-toggle'), document.getElementById('throw')]
      .find((control) => control.offsetParent).focus({ preventScroll: true });
  } else if (action === 'reload') {
    location.reload();
  } else if (action === 'copy') {
    const target = document.getElementById(el.getAttribute('data-target'));
    const say = (text) => {
      el.textContent = text;
      announce(text);
      setTimeout(() => { el.textContent = 'Copy'; }, 1200);
    };
    const done = () => say('Copied!');
    const failed = () => say('Couldn\'t copy');
    if (target && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(target.innerText).then(done, failed);
    } else if (target) {
      const r = document.createRange();
      r.selectNodeContents(target);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      let copied = false;
      try { copied = document.execCommand('copy'); } catch (e) {}
      sel.removeAllRanges();
      (copied ? done : failed)();
    }
  } else if (action === 'show-solution' || action === 'show-hints') {
    const b = document.getElementById(el.getAttribute('aria-controls'));
    const isHidden = b.classList.toggle('hidden');
    el.setAttribute('aria-expanded', String(!isHidden));
    el.textContent = isHidden ? el.textContent.replace('Hide', 'Show') : el.textContent.replace('Show', 'Hide');
  } else if (action === 'export-progress') {
    const stamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(state.progress, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'python-roadmap-progress-' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  } else if (action === 'import-progress') {
    const inp = document.getElementById('import-file');
    if (inp) inp.click();
  } else if (action === 'toggle-module') {
    const mod = findModule(id);
    if (mod) {
      const allDone = itemDone('module', mod.id);
      for (const l of mod.lessons) {
        if (allDone) delete state.progress.lessons[l.id];
        else state.progress.lessons[l.id] = true;
      }
      for (const e of mod.exercises) {
        if (allDone) delete state.progress.exercises[e.id];
        else state.progress.exercises[e.id] = true;
      }
      saveProgress();
      showProgressInPlace('module', id);
    }
  } else if (action === 'reset') {
    if (window.confirm('Reset all progress? This clears every lesson and exercise on this machine.')) {
      resetProgress();
      redraw('All progress was reset.');
    }
  }
});

window.addEventListener('hashchange', route);

function showImportMessage(text) {
  const msg = document.getElementById('import-msg');
  if (msg) msg.textContent = text;
  announce(text);
}

const NOT_A_BACKUP = 'That file doesn\'t look like a progress backup. Nothing was changed.';

document.addEventListener('change', (ev) => {
  if (ev.target && ev.target.id === 'import-file') {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const p = JSON.parse(rd.result);
        if (!p || !isIdMap(p.lessons) || !isIdMap(p.exercises)) {
          throw new Error('bad shape');
        }
        state.progress = {
          lessons: p.lessons,
          exercises: p.exercises,
          updatedAt: p.updatedAt || null,
        };
        const isSaved = saveProgress();
        const s = overallStats(state.curriculum.modules, state.progress);
        const text = isSaved
          ? 'Backup restored: ' + s.done + ' of ' + s.total + ' done.'
          : 'Backup loaded, but this browser could not save it. Keep the file: progress will be lost when you close the page.';
        redraw(text).then(() => showImportMessage(text));
      } catch (e) {
        showImportMessage(NOT_A_BACKUP);
      }
    };
    rd.onerror = () => showImportMessage('That file could not be read. Nothing was changed.');
    rd.readAsText(f);
  }
});

/* ---------------- boot ---------------- */

loadProgress();
fetch(INDEX_URL)
  .then((r) => {
    if (!r.ok) throw new Error('HTTP ' + r.status + ' loading ' + INDEX_URL);
    return r.json();
  })
  .then((data) => {
    state.curriculum = data;
    route();
  })
  .catch((err) => {
    state.loadError = err && err.message ? err.message : String(err);
    route();
  });
