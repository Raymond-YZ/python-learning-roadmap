'use strict';
/*
 * The village map on the roadmap: where each module's house stands, and the lanes between them.
 * Loaded before app.js, which puts the map on the page.
 */

// Each module's house: its kind, its width in px, and the spot of its door in % of the field,
// on the wide map (x, y) and on the narrow one (mx, my).
// A module that is not listed here has no house, and is still in the list below the map.
const PLACES = {
  'setup': { kind: 'cabin', size: 98, x: 11, y: 45, mx: 27, my: 30 },
  'variables': { kind: 'lodge', size: 92, x: 35, y: 41, mx: 73, my: 26 },
  'control-flow': { kind: 'cottage', size: 98, x: 60, y: 48, mx: 74, my: 40 },
  'data-structures': { kind: 'cabin', size: 104, x: 85, y: 41, mx: 26, my: 45 },
  'functions': { kind: 'cottage', size: 104, x: 87, y: 68, mx: 30, my: 59 },
  'errors': { kind: 'lodge', size: 94, x: 62, y: 73, mx: 74, my: 55 },
  'files': { kind: 'cabin', size: 96, x: 37, y: 66, mx: 72, my: 70 },
  'modules': { kind: 'cottage', size: 98, x: 12, y: 72, mx: 26, my: 74 },
  'oop': { kind: 'lodge', size: 94, x: 15, y: 94, mx: 27, my: 87 },
  'intermediate': { kind: 'cabin', size: 100, x: 39, y: 91, mx: 73, my: 85 },
  'testing': { kind: 'cottage', size: 96, x: 63, y: 97, mx: 74, my: 98.5 },
  'capstone': { kind: 'chapel', size: 108, x: 87, y: 94, mx: 26, my: 103.5 },
};
const hasPlace = (mod) => Object.hasOwn(PLACES, mod.id);

// Firs and lamps between the houses. A piece without mx and my is left off the narrow map.
const SURROUNDINGS = [
  { kind: 'tree', size: 74, x: 76, y: 26, mx: 50, my: 25 },
  { kind: 'tree', size: 60, x: 81, y: 20 },
  { kind: 'tree', size: 82, x: 95, y: 28 },
  { kind: 'tree', size: 64, x: 89, y: 16 },
  { kind: 'tree', size: 78, x: 23, y: 54, mx: 10, my: 40 },
  { kind: 'tree', size: 58, x: 28, y: 57 },
  { kind: 'tree', size: 74, x: 73, y: 58, mx: 91, my: 50 },
  { kind: 'tree', size: 80, x: 24.5, y: 79, mx: 50, my: 66 },
  { kind: 'tree', size: 60, x: 20, y: 82.5 },
  { kind: 'tree', size: 62, x: 74.5, y: 84, mx: 91, my: 79 },
  { kind: 'tree', size: 74, x: 52, y: 100, mx: 50, my: 81 },
  { kind: 'tree', size: 60, x: 27.5, y: 100, mx: 10, my: 80 },
  { kind: 'lamp', size: 30, x: 48, y: 68, mx: 52, my: 50 },
  { kind: 'lamp', size: 30, x: 74.5, y: 72 },
  { kind: 'lamp', size: 30, x: 27, y: 91, mx: 52, my: 95 },
];

const spotStyle = ({ size, x, y, mx = x, my = y }) =>
  '--size:' + size + 'px;--x:' + x + ';--y:' + y + ';--mx:' + mx + ';--my:' + my;

function mapHtml(modules, progress, chosenId) {
  const houses = modules.map((mod, i) => {
    if (!hasPlace(mod)) return '';
    const place = PLACES[mod.id];
    const st = moduleStats(mod, progress);
    const id = escapeHtml(mod.id);
    return (
      '<button type="button" class="place" data-action="choose-house" data-id="' + id + '" aria-pressed="' + (mod.id === chosenId) +
      '" style="' + spotStyle(place) + '">' +
      '<span data-scenery="' + place.kind + '" data-module="' + id + '" data-windows="' + windowsLit(st) + '"></span>' +
      '<span class="sign">' + (i + 1) + '. ' + escapeHtml(mod.title) +
      '<span class="sr-only">, ' + stateText(st).toLowerCase() + '</span></span></button>'
    );
  }).join('');
  const surroundings = SURROUNDINGS.map((piece) =>
    '<div data-scenery="' + piece.kind + '" class="surrounding' + (piece.mx === undefined ? ' wide-only' : '') +
    '" style="' + spotStyle(piece) + '"></div>'
  ).join('');
  return houses + surroundings;
}

// A smooth SVG path through [[x, y], ...]: the starting point, then one curve for each gap.
function smoothPath(points) {
  const at = (x, y) => x.toFixed(1) + ' ' + y.toFixed(1);
  const pieces = ['M' + at(...points[0])];
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i], to = points[i + 1];
    const before = points[i - 1] || from, after = points[i + 2] || to;
    pieces.push(
      'C' + at(from[0] + (to[0] - before[0]) / 6, from[1] + (to[1] - before[1]) / 6) +
      ' ' + at(to[0] - (after[0] - from[0]) / 6, to[1] - (after[1] - from[1]) / 6) +
      ' ' + at(...to)
    );
  }
  return pieces;
}

// Lanes from door to door, in course order. They are wide and white up to house number `reached`
// (counted from 0), and dotted after it.
function drawLanes(field, reached) {
  const old = field.querySelector('.lanes');
  if (old) old.remove();
  const box = field.getBoundingClientRect();
  const doors = [...field.querySelectorAll('.place > .scenery')].map((house) => {
    const r = house.getBoundingClientRect();
    return [r.left - box.left + r.width / 2, r.bottom - box.top + 8];
  });
  if (doors.length < 2) return;
  const pieces = smoothPath(doors);
  const last = Math.min(Math.max(reached, 0), doors.length - 1);
  const walked = pieces.slice(0, last + 1).join('');
  const ahead = 'M' + doors[last].join(' ') + pieces.slice(last + 1).join('');
  const line = (d, width, day, night, more = '') =>
    '<path d="' + d + '" stroke="' + day + '" stroke-width="' + width + '"' + more + '/>' +
    '<path class="at-night" d="' + d + '" stroke="' + night + '" stroke-width="' + width + '"' + more + '/>';
  field.insertAdjacentHTML('afterbegin',
    '<svg class="lanes" aria-hidden="true"><g fill="none" stroke-linecap="round">' +
    (last < doors.length - 1 ? line(ahead, 3, '#8ea5a6', '#5d8d8a', ' stroke-dasharray="1 11"') : '') +
    (last > 0 ? line(walked, 32, '#b3c2c2', '#0f2b2d') + line(walked, 27, '#ffffff', '#2d6061') : '') +
    '</g></svg>');
}

// For Node's test runner, which provides the functions of helpers.js as globals.
if (typeof module !== 'undefined') module.exports = { PLACES, SURROUNDINGS, hasPlace, mapHtml, smoothPath };
