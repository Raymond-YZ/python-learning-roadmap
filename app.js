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
        lessons: p && p.lessons ? p.lessons : {},
        exercises: p && p.exercises ? p.exercises : {},
        updatedAt: (p && p.updatedAt) || null,
      };
    }
  } catch (e) {
    state.progress = { lessons: {}, exercises: {}, updatedAt: null };
  }
}

function saveProgress() {
  state.progress.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
  } catch (e) {
    /* storage unavailable — progress just won't persist */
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

/* ---------------- shared chrome ---------------- */

function renderChrome() {
  const s = overallStats(state.curriculum.modules, state.progress);
  document.getElementById('side-pct').textContent = s.pct + '%';
  document.getElementById('side-bar').style.width = s.pct + '%';
  document.getElementById('ring-pct').textContent = s.pct + '%';
  const C = 119.4;
  document.getElementById('ring-fg').style.strokeDashoffset = String(C - (C * s.pct) / 100);

  // sidebar module nav
  const mods = state.curriculum.modules;
  let firstOpen = -1;
  const doneFlags = mods.map((m) => {
    const st = moduleStats(m, state.progress);
    return st.total > 0 && st.done === st.total;
  });
  for (let i = 0; i < mods.length; i++) {
    if (!doneFlags[i]) { firstOpen = i; break; }
  }
  document.getElementById('module-nav').innerHTML = mods.map((m, i) => {
    const cls = doneFlags[i] ? 'done' : (i === firstOpen ? 'current' : '');
    const mark = doneFlags[i] ? '<span class="st">✓</span>' : (i === firstOpen ? '<span class="st">▸</span>' : '<span class="st"></span>');
    return (
      '<a class="mod-link ' + cls + '" href="#/module/' + m.id + '">' +
      '<span class="num">' + (i + 1) + '</span>' +
      '<span class="ttl">' + escapeHtml(m.title) + '</span>' + mark + '</a>'
    );
  }).join('');

  // active tab
  const h = location.hash || '#/';
  document.querySelectorAll('.tabs a').forEach((a) => {
    const tab = a.getAttribute('data-tab');
    const active =
      (tab === 'roadmap' && (h === '#/' || h === '' || h.startsWith('#/module') || h.startsWith('#/lesson'))) ||
      (tab === 'practice' && (h.startsWith('#/practice') || h.startsWith('#/exercise'))) ||
      (tab === 'progress' && h.startsWith('#/progress'));
    a.classList.toggle('active', !!active);
  });
}

function statusChipFor(mod) {
  const st = moduleStats(mod, state.progress);
  if (st.total > 0 && st.done === st.total) return '<span class="chip status-done">Completed</span>';
  if (st.done > 0) return '<span class="chip status-current">In progress</span>';
  return '<span class="chip">Not started</span>';
}

function toggleLabel(kind, done) {
  if (kind === 'module') return done ? '✓ Module complete' : 'I already know this — mark module complete';
  return done ? '✓ ' + kind + ' complete' : 'Mark ' + kind + ' complete';
}

function toggleBtn(kind, id, done) {
  const plain = kind === 'module' ? 'ghost' : '';
  return '<button type="button" class="btn ' + (done ? 'done-state' : plain) + '" data-action="toggle-' +
    kind + '" data-id="' + id + '">' + toggleLabel(kind, done) + '</button>';
}

function itemDone(kind, id) {
  if (kind === 'lesson') return lessonDone(state.progress, id);
  if (kind === 'exercise') return exerciseDone(state.progress, id);
  const st = moduleStats(findModule(id), state.progress);
  return st.total > 0 && st.done === st.total;
}

// After a change on the open page, update only what shows progress. Drawing the whole page again
// would lose the scroll position, the keyboard focus and an open solution.
function showProgressInPlace() {
  for (const kind of ['lesson', 'exercise', 'module']) {
    document.querySelectorAll('[data-action="toggle-' + kind + '"]').forEach((btn) => {
      const done = itemDone(kind, btn.dataset.id);
      btn.classList.toggle('done-state', done);
      if (kind === 'module') btn.classList.toggle('ghost', !done);
      btn.textContent = toggleLabel(kind, done);
    });
    document.querySelectorAll('[data-mark="' + kind + '"]').forEach((mark) => {
      const done = itemDone(kind, mark.dataset.id);
      mark.classList.toggle('on', done);
      mark.textContent = done ? '✓' : '';
    });
  }
  renderChrome();
}

/* ---------------- views ---------------- */

function viewRoadmap() {
  const s = overallStats(state.curriculum.modules, state.progress);
  const next = firstIncomplete(state.curriculum.modules, state.progress);
  const continueHtml = next
    ? '<a class="btn" href="#/' + next.kind + '/' + next.id + '">Continue: ' + escapeHtml(nextTitle(next)) + ' →</a>'
    : '<a class="btn" href="#/progress">Review your progress →</a>';
  const cards = state.curriculum.modules.map((m, i) => {
    const st = moduleStats(m, state.progress);
    const pct = st.total === 0 ? 0 : Math.round((st.done / st.total) * 100);
    const cls = st.total > 0 && st.done === st.total ? 'done' : '';
    return (
      '<a class="card mod-card ' + cls + '" href="#/module/' + m.id + '">' +
      '<div class="mod-card-top"><span class="mod-num">' + (i + 1) + '</span>' +
      '<div><h3>' + escapeHtml(m.title) + '</h3><p class="tagline">' + escapeHtml(m.tagline || '') + '</p></div></div>' +
      '<div class="mod-card-meta"><div class="bar"><div class="bar-fill" style="width:' + pct + '%"></div></div>' +
      '<span class="counts">' + st.done + '/' + st.total + ' complete · ~' + m.estimatedMinutes + ' min</span>' +
      statusChipFor(m) + '</div></a>'
    );
  }).join('');
  return (
    '<div class="card hero"><h2>Your Python roadmap</h2>' +
    '<p>Twelve modules, basics to a working API. Lessons teach, exercises make it stick — ' +
    'with Java and JavaScript comparisons throughout since that\'s where you\'re coming from.</p>' +
    '<div class="stats-row">' +
    '<span class="stat"><b>' + s.lessonsDone + '/' + s.lessonsTotal + '</b>lessons</span>' +
    '<span class="stat"><b>' + s.exDone + '/' + s.exTotal + '</b>exercises</span>' +
    '<span class="stat"><b>' + s.pct + '%</b>complete</span>' +
    '</div>' + continueHtml + '</div>' + cards
  );
}

function nextTitle(next) {
  for (const m of state.curriculum.modules) {
    if (next.kind === 'lesson') {
      const l = m.lessons.find((x) => x.id === next.id);
      if (l) return l.title;
    } else {
      const e = m.exercises.find((x) => x.id === next.id);
      if (e) return e.title;
    }
  }
  return '';
}

function viewModule(mod) {
  if (!mod) return notFound('Module not found.');
  const idx = state.curriculum.modules.findIndex((m) => m.id === mod.id);
  const prev = state.curriculum.modules[idx - 1];
  const next = state.curriculum.modules[idx + 1];
  const modToggleBtn = toggleBtn('module', mod.id, itemDone('module', mod.id));
  const lessons = mod.lessons.map((l) =>
    '<a class="lesson-row" href="#/lesson/' + l.id + '">' +
    '<span data-mark="lesson" data-id="' + l.id + '" class="checkbox ' + (lessonDone(state.progress, l.id) ? 'on' : '') + '">' + (lessonDone(state.progress, l.id) ? '✓' : '') + '</span>' +
    '<span class="t">' + escapeHtml(l.title) + '</span>' +
    '<span class="mins">' + (l.minutes || '') + (l.minutes ? ' min' : '') + '</span></a>'
  ).join('');
  const exercises = mod.exercises.map((e) =>
    '<a class="exercise-row" href="#/exercise/' + e.id + '">' +
    '<span data-mark="exercise" data-id="' + e.id + '" class="done-mark">' + (exerciseDone(state.progress, e.id) ? '✓' : '') + '</span>' +
    '<span class="t">' + escapeHtml(e.title) + '</span>' +
    '<span class="chip ' + e.difficulty + '">' + escapeHtml(e.difficulty || '') + '</span></a>'
  ).join('');
  return (
    '<div class="crumb"><a href="#/">Roadmap</a> · Module ' + (idx + 1) + ' of ' + state.curriculum.modules.length + '</div>' +
    '<div class="card"><h2 style="margin:0 0 6px">' + escapeHtml(mod.title) + '</h2>' +
    '<p style="margin:0 0 4px;color:var(--muted)">' + escapeHtml(mod.tagline || '') + '</p>' +
    '<p class="note-small">~' + mod.estimatedMinutes + ' min · ' + mod.lessons.length + ' lessons · ' + mod.exercises.length + ' exercises</p>' +
    '<div style="margin-top:14px">' + modToggleBtn + '</div></div>' +
    '<div class="section-head">Lessons</div><div class="card" style="padding:6px 18px">' + lessons + '</div>' +
    '<div class="section-head">Practice</div><div class="exercise-list">' + exercises + '</div>' +
    '<div class="pager">' +
    (prev ? '<a href="#/module/' + prev.id + '"><span>← Previous module</span>' + escapeHtml(prev.title) + '</a>' : '<span></span>') +
    (next ? '<a href="#/module/' + next.id + '" style="text-align:right"><span>Next module →</span>' + escapeHtml(next.title) + '</a>' : '<span></span>') +
    '</div>'
  );
}

function viewLesson(mod, id) {
  const l = mod.lessons.find((x) => x.id === id);
  if (!l) return notFound('Lesson not found.');
  const flat = allLessons(state.curriculum.modules);
  const i = flat.findIndex((x) => x.lesson.id === id);
  const prev = flat[i - 1], next = flat[i + 1];
  const done = lessonDone(state.progress, id);
  let html =
    '<div class="crumb"><a href="#/">Roadmap</a> · <a href="#/module/' + mod.id + '">' + escapeHtml(mod.title) + '</a></div>' +
    '<div class="card"><h2 style="margin:0 0 4px">' + escapeHtml(l.title) + '</h2>' +
    '<p class="lesson-meta">' + (l.minutes ? 'About ' + l.minutes + ' minutes · ' : '') + 'Module: ' + escapeHtml(mod.title) + '</p>' +
    '<div class="lesson-body">' + renderMarkdown(withoutTitle(l.body, l.title)) + '</div>';
  if (l.jsNote) {
    html += '<div class="callout"><h4>Coming from Java / JavaScript</h4><div class="lesson-body">' + renderMarkdown(l.jsNote) + '</div></div>';
  }
  if (l.keyPoints && l.keyPoints.length) {
    html += '<div class="keypoints"><h4>Key takeaways</h4><ul>' +
      l.keyPoints.map((k) => '<li>' + renderInline(k) + '</li>').join('') + '</ul></div>';
  }
  html += '<div class="complete-row">' + toggleBtn('lesson', id, done) + '</div></div>';
  html += '<div class="pager">' +
    (prev ? '<a href="#/lesson/' + prev.lesson.id + '"><span>← Previous lesson</span>' + escapeHtml(prev.lesson.title) + '</a>' : '<span></span>') +
    (next ? '<a href="#/lesson/' + next.lesson.id + '" style="text-align:right"><span>Next lesson →</span>' + escapeHtml(next.lesson.title) + '</a>' : '<span></span>') +
    '</div>';
  return html;
}

function viewExercise(mod, id) {
  const e = mod.exercises.find((x) => x.id === id);
  if (!e) return notFound('Exercise not found.');
  const flat = allExercises(state.curriculum.modules);
  const i = flat.findIndex((x) => x.exercise.id === id);
  const prev = flat[i - 1], next = flat[i + 1];
  const done = exerciseDone(state.progress, id);
  let html =
    '<div class="crumb"><a href="#/">Roadmap</a> · <a href="#/module/' + mod.id + '">' + escapeHtml(mod.title) + '</a> · Practice</div>' +
    '<div class="card"><h2 style="margin:0 0 8px">' + escapeHtml(e.title) + '</h2>' +
    '<p><span class="chip ' + (e.difficulty || '') + '">' + escapeHtml(e.difficulty || 'exercise') + '</span></p>' +
    '<div class="lesson-body">' + renderMarkdown(withoutTitle(e.prompt, e.title)) + '</div>';
  if (e.starterCode) {
    html += '<div class="section-head">Starter code</div>' + codeHtml(e.starterCode, 'python');
  }
  if (e.hints && e.hints.length) {
    html += '<div class="toggle-block"><button type="button" data-action="show-hints">Show hints (' + e.hints.length + ')</button>' +
      '<ul class="hints-list hidden" id="hints-block">' + e.hints.map((h) => '<li>' + renderInline(h) + '</li>').join('') + '</ul></div>';
  }
  html += '<div class="toggle-block"><button type="button" data-action="show-solution">Show solution</button>' +
    '<div id="solution-block" class="hidden">' + codeHtml(e.solution, 'python') + '</div></div>';
  html += '<div class="complete-row">' + toggleBtn('exercise', id, done) +
    '<span class="note-small">Try it in your own editor first — the solution is there when you need it.</span></div></div>';
  html += '<div class="pager">' +
    (prev ? '<a href="#/exercise/' + prev.exercise.id + '"><span>← Previous exercise</span>' + escapeHtml(prev.exercise.title) + '</a>' : '<span></span>') +
    (next ? '<a href="#/exercise/' + next.exercise.id + '" style="text-align:right"><span>Next exercise →</span>' + escapeHtml(next.exercise.title) + '</a>' : '<span></span>') +
    '</div>';
  return html;
}

function viewPractice() {
  const groups = state.curriculum.modules.map((m) => {
    const rows = m.exercises.map((e) =>
      '<a class="exercise-row" href="#/exercise/' + e.id + '">' +
      '<span class="done-mark">' + (exerciseDone(state.progress, e.id) ? '✓' : '') + '</span>' +
      '<span class="t">' + escapeHtml(e.title) + '</span>' +
      '<span class="chip ' + (e.difficulty || '') + '">' + escapeHtml(e.difficulty || '') + '</span></a>'
    ).join('');
    return '<div class="section-head">' + escapeHtml(m.title) + '</div><div class="exercise-list">' + rows + '</div>';
  }).join('');
  const s = overallStats(state.curriculum.modules, state.progress);
  return '<div class="card hero"><h2>Practice</h2><p>' + s.exDone + ' of ' + s.exTotal +
    ' exercises done. Work them in order, or jump around — they\'re yours.</p></div>' + groups;
}

function viewProgress() {
  const s = overallStats(state.curriculum.modules, state.progress);
  const rows = state.curriculum.modules.map((m, i) => {
    const st = moduleStats(m, state.progress);
    const pct = st.total === 0 ? 0 : Math.round((st.done / st.total) * 100);
    return '<a class="lesson-row" href="#/module/' + m.id + '">' +
      '<span class="checkbox ' + (st.total > 0 && st.done === st.total ? 'on' : '') + '">' + (st.total > 0 && st.done === st.total ? '✓' : '') + '</span>' +
      '<span class="t">' + (i + 1) + '. ' + escapeHtml(m.title) + '</span>' +
      '<span class="mins">' + st.done + '/' + st.total + '</span></a>';
  }).join('');
  return (
    '<div class="card hero"><h2>Your progress</h2>' +
    '<div class="stats-row">' +
    '<span class="stat"><b>' + s.pct + '%</b>complete</span>' +
    '<span class="stat"><b>' + s.lessonsDone + '/' + s.lessonsTotal + '</b>lessons</span>' +
    '<span class="stat"><b>' + s.exDone + '/' + s.exTotal + '</b>exercises</span>' +
    '</div>' +
    '<p class="note-small">Progress is saved in this browser on this machine — close the app and reopen it, everything is still here.</p></div>' +
    '<div class="card" style="padding:6px 18px">' + rows + '</div>' +
    '<div class="card"><h3 style="margin-top:0">Backup</h3>' +
    '<p class="note-small">Download your progress as a file, or restore it from a backup — ' +
    'handy if you ever clear your browser\'s site data.</p>' +
    '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
    '<button type="button" class="btn ghost" data-action="export-progress">Export progress</button>' +
    '<button type="button" class="btn ghost" data-action="import-progress">Import backup</button>' +
    '<input type="file" id="import-file" accept=".json,application/json" class="hidden">' +
    '</div><p class="note-small" id="import-msg"></p></div>' +
    '<div class="card"><h3 style="margin-top:0">Start over</h3>' +
    '<p class="note-small">Clears all lesson and exercise progress on this machine. This can\'t be undone.</p>' +
    '<button type="button" class="btn danger" data-action="reset">Reset all progress</button></div>'
  );
}

function notFound(msg) {
  return '<div class="card error-card"><h2>Not found</h2><p class="note-small">' +
    escapeHtml(msg) + '</p><a class="btn ghost" href="#/">Back to roadmap</a></div>';
}

/* ---------------- router ---------------- */

let routeToken = 0;
async function route() {
  const myToken = ++routeToken;
  const view = document.getElementById('view');
  const render = (html) => {
    if (myToken !== routeToken) return; // a newer navigation already won
    view.innerHTML = html;
    renderChrome();
    window.scrollTo(0, 0);
  };
  if (state.loadError) {
    render('<div class="card error-card"><h2>Couldn\'t load the curriculum</h2>' +
      '<p class="note-small">' + escapeHtml(state.loadError) + '</p>' +
      '<p class="note-small">Run the app with <code>python3 run.py</code> so the curriculum files can load.</p></div>');
    return;
  }
  const h = location.hash || '#/';
  try {
    let html;
    if (h === '#/' || h === '') html = viewRoadmap();
    else if (h === '#/practice') html = viewPractice();
    else if (h === '#/progress') html = viewProgress();
    else if (h.startsWith('#/module/')) {
      const mod = await ensureModule(decodeURIComponent(h.slice(9)));
      html = viewModule(mod);
    } else if (h.startsWith('#/lesson/')) {
      const id = decodeURIComponent(h.slice(9));
      const mid = moduleOfLesson(id);
      html = mid ? viewLesson(await ensureModule(mid), id) : notFound('Lesson not found.');
    } else if (h.startsWith('#/exercise/')) {
      const id = decodeURIComponent(h.slice(11));
      const mid = moduleOfExercise(id);
      html = mid ? viewExercise(await ensureModule(mid), id) : notFound('Exercise not found.');
    } else html = notFound('That page doesn\'t exist.');
    render(html);
  } catch (err) {
    render('<div class="card error-card"><h2>Couldn\'t load this page</h2>' +
      '<p class="note-small">' + escapeHtml((err && err.message) || String(err)) + '</p>' +
      '<p class="note-small">Run the app with <code>python3 run.py</code> so the curriculum files can load.</p></div>');
  }
}

/* ---------------- events ---------------- */

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-action]');
  if (!el) return;
  const action = el.getAttribute('data-action');
  if (action === 'toggle-lesson') {
    const id = el.getAttribute('data-id');
    if (lessonDone(state.progress, id)) delete state.progress.lessons[id];
    else state.progress.lessons[id] = true;
    saveProgress();
    showProgressInPlace();
  } else if (action === 'toggle-exercise') {
    const id = el.getAttribute('data-id');
    if (exerciseDone(state.progress, id)) delete state.progress.exercises[id];
    else state.progress.exercises[id] = true;
    saveProgress();
    showProgressInPlace();
  } else if (action === 'copy') {
    const target = document.getElementById(el.getAttribute('data-target'));
    const done = () => {
      const orig = el.textContent;
      el.textContent = 'Copied!';
      setTimeout(() => { el.textContent = orig; }, 1200);
    };
    if (target && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(target.innerText).then(done, done);
    } else if (target) {
      const r = document.createRange();
      r.selectNodeContents(target);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      try { document.execCommand('copy'); } catch (e) {}
      sel.removeAllRanges();
      done();
    }
  } else if (action === 'show-solution') {
    const b = document.getElementById('solution-block');
    if (b) {
      b.classList.toggle('hidden');
      el.textContent = b.classList.contains('hidden') ? 'Show solution' : 'Hide solution';
    }
  } else if (action === 'show-hints') {
    const b = document.getElementById('hints-block');
    if (b) {
      b.classList.toggle('hidden');
      el.textContent = b.classList.contains('hidden')
        ? el.textContent.replace('Hide', 'Show')
        : el.textContent.replace('Show', 'Hide');
    }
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
    const mod = findModule(el.getAttribute('data-id'));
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
      showProgressInPlace();
    }
  } else if (action === 'reset') {
    if (window.confirm('Reset all progress? This clears every lesson and exercise on this machine.')) {
      resetProgress();
      route();
    }
  }
});

window.addEventListener('hashchange', route);

document.addEventListener('change', (ev) => {
  if (ev.target && ev.target.id === 'import-file') {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const p = JSON.parse(rd.result);
        if (!p || typeof p !== 'object' || typeof p.lessons !== 'object' || typeof p.exercises !== 'object') {
          throw new Error('bad shape');
        }
        state.progress = {
          lessons: p.lessons || {},
          exercises: p.exercises || {},
          updatedAt: p.updatedAt || null,
        };
        saveProgress();
        route();
      } catch (e) {
        const msg = document.getElementById('import-msg');
        if (msg) msg.textContent = 'That file doesn\'t look like a progress backup — nothing was changed.';
      }
    };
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
