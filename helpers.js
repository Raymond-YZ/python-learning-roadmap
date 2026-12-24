'use strict';
/*
 * Pure helpers for the app: progress counting, Markdown and Python highlighting.
 * Nothing here touches the page, storage or the network, so Node's test runner can load it alone.
 */

/* ---------------- progress ---------------- */

const lessonDone = (progress, id) => !!progress.lessons[id];
const exerciseDone = (progress, id) => !!progress.exercises[id];

// Finished ids are the keys of a plain object. A list looks alike but loses its keys when it is saved.
const isIdMap = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

// The order of the course: a module's lessons, then its exercises, then the next module.
// Continue, Next and Previous all follow it, so each house is fully lit before the next one starts.
function courseSteps(modules) {
  return modules.flatMap((module) => [
    ...module.lessons.map((l) => ({ kind: 'lesson', module, id: l.id, title: l.title })),
    ...module.exercises.map((e) => ({ kind: 'exercise', module, id: e.id, title: e.title })),
  ]);
}

function allExercises(modules) {
  const out = [];
  for (const mod of modules)
    for (const ex of mod.exercises) out.push({ module: mod, exercise: ex });
  return out;
}

function moduleStats(mod, progress) {
  const lt = mod.lessons.length, et = mod.exercises.length;
  const ld = mod.lessons.filter((l) => lessonDone(progress, l.id)).length;
  const ed = mod.exercises.filter((e) => exerciseDone(progress, e.id)).length;
  return { total: lt + et, done: ld + ed, lessonsTotal: lt, lessonsDone: ld, exTotal: et, exDone: ed };
}

function overallStats(modules, progress) {
  let total = 0, done = 0, lt = 0, ld = 0, et = 0, ed = 0;
  for (const mod of modules) {
    const s = moduleStats(mod, progress);
    total += s.total; done += s.done;
    lt += s.lessonsTotal; ld += s.lessonsDone; et += s.exTotal; ed += s.exDone;
  }
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return { total, done, pct, lessonsTotal: lt, lessonsDone: ld, exTotal: et, exDone: ed };
}

function firstIncomplete(modules, progress) {
  const isDone = (step) => (step.kind === 'lesson' ? lessonDone : exerciseDone)(progress, step.id);
  return courseSteps(modules).find((step) => !isDone(step)) || null;
}

// One of a house's four windows per finished quarter of its module.
function windowsLit(stats) {
  return stats.total === 0 ? 0 : Math.floor((stats.done * 4) / stats.total);
}

function stateText(stats) {
  if (stats.total > 0 && stats.done === stats.total) return 'Finished';
  return stats.done > 0 ? stats.done + ' of ' + stats.total + ' done' : 'Not started';
}

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const inWords = (n) => NUMBER_WORDS[n] || String(n);
const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/* ---------------- markdown (supported subset) ---------------- */

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Lessons begin with their title as a heading. The page already shows the title above the text.
function withoutTitle(src, title) {
  const text = String(src || '');
  const heading = text.match(/^# (.*)\n*/);
  return heading && heading[1].trim() === title ? text.slice(heading[0].length) : text;
}

// Emphasis hugs its words and stands apart from other text, so *args, **kwargs and 2 * 3 stay as they are.
function inline(text) {
  return text
    .replace(/\*\*([^*\s](?:[^*]*[^*\s])?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w*])\*([^*\s](?:[^*]*[^*\s])?)\*(?![\w*])/g, '$1<em>$2</em>');
}

function renderMarkdown(src) {
  if (!src) return '';
  // 1. extract fenced code blocks
  const codeBlocks = [];
  let text = String(src).replace(/```(\w*)\n([\s\S]*?)```/g, (m, lang, code) => {
    codeBlocks.push({ lang: (lang || 'python').toLowerCase(), code: code.replace(/\n$/, '') });
    return '\uE000CODE' + (codeBlocks.length - 1) + '\uE000';
  });
  // 2. escape everything else
  text = escapeHtml(text);
  // 3. extract inline code spans
  const inlineCodes = [];
  text = text.replace(/`([^`\n]+)`/g, (m, c) => {
    inlineCodes.push(c);
    return '\uE000INLINE' + (inlineCodes.length - 1) + '\uE000';
  });
  // 4. block parse
  const lines = text.split('\n');
  let html = '';
  let i = 0;
  const isCode = (l) => /^\uE000CODE\d+\uE000$/.test(l);
  const isList = (l) => /^(- |\d+\. )/.test(l);
  const isHead = (l) => /^#{1,3} /.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (isCode(line)) {
      const b = codeBlocks[+line.match(/\d+/)[0]];
      html += codeHtml(b.code, b.lang);
      i++;
    } else if (isHead(line)) {
      const level = Math.max(2, line.match(/^#+/)[0].length); // h1 is the page's own title
      html += '<h' + level + '>' + inline(line.replace(/^#{1,3} /, '')) + '</h' + level + '>';
      i++;
    } else if (isList(line)) {
      const ordered = /^\d+\. /.test(line);
      const items = [];
      while (i < lines.length && isList(lines[i])) {
        items.push(inline(lines[i].replace(/^(- |\d+\. )/, '')));
        i++;
      }
      const tag = ordered ? 'ol' : 'ul';
      html += '<' + tag + '><li>' + items.join('</li><li>') + '</li></' + tag + '>';
    } else if (line.trim() === '') {
      i++;
    } else {
      const parts = [];
      while (i < lines.length && lines[i].trim() !== '' && !isHead(lines[i]) && !isList(lines[i]) && !isCode(lines[i])) {
        parts.push(lines[i]);
        i++;
      }
      html += '<p>' + inline(parts.join(' ')) + '</p>';
    }
  }
  // 5. restore inline code
  html = html.replace(/\uE000INLINE(\d+)\uE000/g, (m, n) => '<code>' + inlineCodes[+n] + '</code>');
  return html;
}

// For one-line texts that sit inside a list item.
function renderInline(src) {
  return renderMarkdown(src).replace(/^<p>|<\/p>$/g, '');
}

/* ---------------- python syntax highlighting ---------------- */

const PY_TOKEN = new RegExp(
  '(#[^\\n]*)' +
  '|(f?(?:"""[\\s\\S]*?"""|' + "'''[\\s\\S]*?'''" + '|"(?:[^"\\\\\\n]|\\\\.)*"|' + "'(?:[^'\\\\\\n]|\\\\.)*'))" +
  '|\\b(def|class|return|if|elif|else|for|while|import|from|as|try|except|finally|raise|with|lambda|pass|break|continue|in|is|not|and|or|None|True|False|yield|assert|del|global|nonlocal|match|case)\\b' +
  '|(\\b\\d[\\d_]*(?:\\.\\d+)?\\b)' +
  '|(@[A-Za-z_]\\w*)' +
  '|\\b(print|len|range|str|int|float|bool|list|dict|set|tuple|type|isinstance|issubclass|open|enumerate|zip|map|filter|sorted|reversed|sum|min|max|abs|input|repr|super|Exception|ValueError|TypeError|KeyError|IndexError|AttributeError|RuntimeError|StopIteration|NotImplementedError|property|staticmethod|classmethod)\\b' +
  '|([A-Za-z_]\\w*)',
  'g'
);

function highlightPython(code) {
  let out = '';
  let last = 0;
  let expectDefName = false;
  PY_TOKEN.lastIndex = 0;
  let m;
  while ((m = PY_TOKEN.exec(code)) !== null) {
    out += escapeHtml(code.slice(last, m.index));
    const tok = m[0];
    if (m[1]) out += '<span class="tok-com">' + escapeHtml(tok) + '</span>';
    else if (m[2]) out += '<span class="tok-str">' + escapeHtml(tok) + '</span>';
    else if (m[3]) {
      out += '<span class="tok-kw">' + escapeHtml(tok) + '</span>';
      if (tok === 'def' || tok === 'class') expectDefName = true;
    }
    else if (m[4]) out += '<span class="tok-num">' + escapeHtml(tok) + '</span>';
    else if (m[5]) out += '<span class="tok-deco">' + escapeHtml(tok) + '</span>';
    else if (m[6]) out += '<span class="tok-bi">' + escapeHtml(tok) + '</span>';
    else if (m[7]) {
      if (expectDefName) {
        out += '<span class="tok-fn">' + escapeHtml(tok) + '</span>';
        expectDefName = false;
      } else {
        out += escapeHtml(tok);
      }
    }
    last = m.index + tok.length;
    if (tok.length === 0) PY_TOKEN.lastIndex++;
  }
  out += escapeHtml(code.slice(last));
  return out;
}

let codeCounter = 0;
function codeHtml(code, lang) {
  const id = 'code-' + (++codeCounter);
  const body = lang === 'python' ? highlightPython(code) : escapeHtml(code);
  // tabindex: a long line can be scrolled from the keyboard too.
  return (
    '<div class="codeblock"><div class="codeblock-bar"><span>' + escapeHtml(capitalize(lang)) +
    '</span><button type="button" data-action="copy" data-target="' + id + '">Copy</button></div>' +
    '<pre tabindex="0"><code id="' + id + '">' + body + '</code></pre></div>'
  );
}

// The browser loads this as a plain script, so everything above is global there.
if (typeof module !== 'undefined') {
  module.exports = {
    lessonDone, exerciseDone, isIdMap, courseSteps, allExercises, moduleStats, overallStats, firstIncomplete,
    windowsLit, stateText, inWords, capitalize,
    escapeHtml, withoutTitle, renderMarkdown, renderInline, highlightPython, codeHtml,
  };
}
