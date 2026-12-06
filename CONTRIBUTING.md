# Contributing

Thank you for helping. Bug reports, documentation fixes, new features and translations are all welcome.
Please read the [Code of Conduct](CODE_OF_CONDUCT.md) first.

## Ways to help

- **Report a bug** or **suggest a feature** using the issue templates.
- **Improve the docs.** Anything that confused you is worth fixing.
- **Pick something from the [roadmap](README.md#roadmap)** and say you are working on it in an issue so work is not duplicated.

## Set up

```bash
git clone https://github.com/<you>/Daily-Task-Tracker-and-Updates-.git
cd Daily-Task-Tracker-and-Updates-
npm install        # one dev dependency, used by the tests
npm start          # http://localhost:8123/?demo  (sample data, no Supabase needed)
npm run ci         # what the CI runs: syntax and secret scan, then all tests
```

To work against a real database, follow [docs/deployment.md](docs/deployment.md) with a throw-away Supabase project and a local `config.js`
(it is git-ignored).

## Ground rules for code

The project is deliberately **dependency-free in the browser and has no build step**. Please keep it that way.

- Plain JavaScript in `'use strict'` scripts, no framework, no bundler, no TypeScript.
- **Escape all user text** with `esc()` before it goes into an HTML string. A test checks this; do not weaken it.
- **Rules belong in SQL.** If a change affects who may do something or what a valid state is, enforce it in `supabase/` (policy, trigger or constraint)
  and add a test in `tests/db.test.mjs`. The UI may *also* check, to give a friendly message, but it is never the only check.
- **SQL must be safe to run twice** (`create ... if not exists`, `drop policy if exists` then `create policy`, and so on), and new schema changes go in a **new numbered file**
  (`03_...sql`), not into an old one that people have already run.
- Keep every column mappable to Jira's CSV import. If you add a field, consider the export in `js/modals.js` and `docs/jira-migration.md`.
- Keep screens usable by keyboard, with visible focus, labels on inputs, and sensible behaviour at 375 px wide and in the dark theme.
- Prefer small, readable functions and short comments that say **why**, not what.

## Tests

- `tests/db.test.mjs`: database behaviour as different users, against real Postgres (PGlite).
- `tests/app.test.mjs`: browser scripts loaded into Node with a stub `document`, using the sample workspace.

Add or update a test with every behaviour change. `npm run ci` must pass.

## Pull requests

1. Fork, then create a branch from `main` (`feat/saved-filters`, `fix/burndown-weekend`).
2. Make focused commits with clear messages. Imperative mood: "Add saved filters", not "Added" or "Adding".
3. Update docs and the [changelog](CHANGELOG.md) (under **Unreleased**).
4. Run `npm run ci`.
5. Open the pull request and fill in the template. Screenshots help for visual changes.

A maintainer will review it. Small PRs are reviewed fastest.

## Reporting security problems

Please do **not** open a public issue. See [SECURITY.md](SECURITY.md).
