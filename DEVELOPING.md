# Developing Life of Loan

## Files

| File | What it is |
| --- | --- |
| `index.src.html` | The page: masthead, left menu, every page's layout and styles. Edit this, never `index.html`. |
| `lol.js` | Everything the page does: loading and saving through the relay, drawing diagrams and the transit map, editing, history, search, System Health. |
| `rail.js` | The left menu: narrowing, search box, dark mode (the shared MISMO pattern). |
| `build.py` | Builds `index.html` from `index.src.html` and stamps the version. Run it after every change. |
| `tests/run.js`, `tests/fixture.json` | The checks, run on a small made-up model. Never put real Life of Loan content in this public repository. |
| `.github/workflows/checks.yml` | Runs the checks on every upload and publishes only if they pass. |

## Steps

1. Change `index.src.html`, `lol.js` or `rail.js`.
2. `python3 build.py`
3. `npm install` (first time) then `npm test`. All checks must pass.
4. Add a line to `CHANGELOG.md` for anything people would notice, then upload to main.

Opened anywhere other than resources.mismo.org, or with `?preview=1`, the page runs as a preview: it uses
`window.__FIXTURE` if one is set and saves nothing.

## How the data is kept

GitMISMO/life-of-loan-data holds `data/model.json` (`{format:'mismo-lol-2', meta, procs}`) and `data/docs.json` (`{docs}`), kept apart so each stays well under the relay's save limit:

- `meta`: stages, Start Here text, the transit map (stations, lines, route), import notes.
- `procs`: one entry per diagram: `nodes` (id, type, name, position, size; `to` for a sub-process; `in` for steps
  inside an expanded group; `d` marks a step with a write-up) and `flows` (source, target, label, waypoints).
- `docs`: one write-up per step name: sections, workgroups (`wg`), MISMO products (`p`).

A save reads the newest copy of each file, lays the changed diagrams and write-ups over it and writes back only the file(s) that changed, with each copy's sha, so two
people's changes never overwrite each other (a 409 is retried once). Each save also adds what was there before to
`data/history-<year>-<month>.json` (rolling to `-2`, `-3` past 600 kB), which Changes reads for Put Back What Was There.
Unsaved changes are kept in this browser under `tools:life-of-loan:unsaved:<email>` until a save works.

The relay's save limit is 1 MB; the watch line is 70% (700 kB). On disk the diagrams file is about 320 kB and the write-ups file about 230 kB.
