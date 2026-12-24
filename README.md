# Python Learning Roadmap

A local web app that teaches Python as a guided curriculum: a roadmap of 12 modules
from first steps through a FastAPI capstone, with lessons, "coming from Java /
JavaScript" notes, and hands-on practice exercises with solutions.

Built for a programmer who can read Python but wants to write it fluently.

## Run it

```bash
python3 run.py
```

That serves the app at http://127.0.0.1:8765/ and opens it in your browser.
Press Ctrl+C to stop.

> Open it via `run.py`, not by double-clicking `index.html` — browsers block the
> curriculum file from loading over `file://`.

## The village map

The first page is a snowy village with one house per module. A house has four
windows, and one lights up for each quarter of the module you finish, so four lit
windows mean a finished module. Choose a house to see its lessons, or press
**Continue** to go to your next lesson. All modules are also listed below the map.

Throw a snowball at a house (the button, or a second click on the house) to get a
key takeaway from that module. Snowballs never change your progress. Night falls as
you scroll, unless your system asks for reduced motion.

## Progress

Progress (completed lessons and exercises) is saved in your browser's
localStorage. Close the app, reopen it later — everything is still there.
The port is fixed (8765) so the browser always finds your saved data.

To start over, use **Progress → Reset all progress** in the app. To guard
against losing progress when clearing browser site data, use
**Progress → Export progress** to download a backup JSON file, and
**Import backup** to restore it later.

## What's inside

- `index.html`, `styles.css`, `app.js` — the app: pages, navigation, saving (no dependencies, no build step)
- `map.js` — where each module's house stands on the map. A new module works without
  an entry here: it has no house, but it is in the list below the map
- `village.js` — the scenery, nightfall and snowballs
- `helpers.js` — progress counting, Markdown and code highlighting
- `fonts/` — the Newsreader font and its license (SIL Open Font License)
- `curriculum/index.json` — module list, titles, and lesson/exercise ids (loaded first)
- `curriculum/modules/<id>.json` — full lesson and exercise content, one file per module
  (kept small so each file stays well under hosting push limits)
- `content/part1.json`, `content/part2.json` — curriculum source; rebuilt into
  `curriculum/` with `python3 content/build.py`
- `run.py` — the launcher
- `test/`, `e2e/` — tests, see below
- `design/` — UI mockup used during design (not published)

## Tests

Only needed when you change the code. The app itself needs nothing from npm.

```bash
npm install
npx playwright install chromium   # once, for the browser tests
npm test                          # helpers, map and curriculum files
npm run test:e2e                  # the app in a browser
```

After changing a `.js` or `.css` file, raise the `?v=` number in `index.html` so
browsers don't keep using their saved copy.

## Curriculum

1. Setup & First Steps
2. Variables & Data Types
3. Control Flow
4. Lists, Tuples, Dicts & Sets
5. Functions
6. Error Handling
7. File I/O
8. Modules, Packages & Environments
9. Object-Oriented Python
10. Intermediate Python
11. Testing & Debugging
12. Capstone: Build a Tiny API
