# Architecture

Tracker and Updates is a static web page that talks directly to a Supabase project. There is no application server.

```
Browser ── supabase-js ──► Supabase (PostgREST + Auth) ──► Postgres
   ▲                                                         │
   └──────────── rows the person is allowed to see ◄─────────┘   (row level security)
```

## Principles

1. **The database is the authority.** The browser asks for things; Postgres decides. Roles, the QA gate, one-active-sprint, key
   numbering and the audit trail are all enforced in SQL, so they hold for every client, including someone calling the REST API by hand.
2. **No build step.** Plain scripts loaded in order from `index.html`. You can read, change and reload without tooling.
3. **Jira-shaped data.** Every column has a counterpart in Jira's CSV import, so leaving is an export, not a migration project.
4. **Optimistic UI.** Changes appear immediately and are rolled back with a message if the database refuses them.

## Data model

| Table | Purpose |
| --- | --- |
| `allowed_users` | The invite list: email, name, role. Only these emails get a profile. |
| `profiles` | One row per signed-in person: `manager` (admin), `developer`, `qa` or `viewer`. |
| `projects` | Key (`APP`), name, lead, default assignee, components, status (`green`/`amber`/`red`) and note, `qa_gate`, next issue number. |
| `sprints` | Per project; state `future`, `active` or `closed`. A partial unique index allows one active sprint per project. |
| `issues` | Type, summary, description, status, priority, assignee, reporter, parent (epic or parent issue), sprint, points, estimate, labels, components, due date, flag, rank. |
| `issue_comments`, `worklogs`, `issue_links` | Comments, time logged, and links (blocks, relates to, duplicates). |
| `issue_history` | Append-only audit trail written by a trigger; clients cannot write to it. |
| `daily_logs` | The daily update: done, plan, blockers, hours. One per person per day. |

## What the database enforces

| Rule | Mechanism |
| --- | --- |
| Everyone on the team can read every project; viewers cannot write | Row level security using `is_member()` and `can_write()` |
| Only admins create or edit projects, delete issues, invite people | Policies and the `invite_user` function (checks `is_manager()`) |
| Issue keys (`APP-1`, `APP-2`) | `BEFORE INSERT` trigger on `issues` takes the next number from the project |
| Keys cannot be rewritten | `BEFORE UPDATE` trigger restores `key`, `number` and `project_id` |
| Only QA or an admin can move an issue to Done (per project) | `BEFORE UPDATE` trigger checks `projects.qa_gate` and the caller's role |
| `resolved_at` is set when an issue becomes Done and cleared if reopened | Same trigger |
| Every change to status, assignee, priority, sprint, estimate, due date and more is recorded | `AFTER INSERT OR UPDATE` trigger writes `issue_history` |
| One active sprint per project | Partial unique index `one_active_sprint` |
| Comments and work logs belong to the person writing them | Policies check `author = auth.uid()` |
| Daily updates are private to the author and the admin | Policies on `daily_logs` |

The SQL is in [`supabase/`](../supabase). `01_core.sql` creates people and access control; `02_tracker.sql` adds the tracker.
Both can be run repeatedly.

## Front end

Scripts are loaded in this order and share one global scope:

| File | Responsibility |
| --- | --- |
| `js/core.js` | Constants, the `S` state object, helpers, loading from Supabase, and every mutation (`updateIssue`, `createIssue`, sprint operations ...). |
| `js/ui.js` | Small components (avatar, status chip, issue card), filtering, and the SVG charts. |
| `js/views-work.js` | Board, backlog, epics, issue list. |
| `js/views-insight.js` | Dashboard, reports, daily updates, settings. |
| `js/modals.js` | Issue dialog, create dialog, sprint dialogs, weekly summary, CSV and JSON export. |
| `js/demo.js` | Builds the in-memory sample workspace used by `?demo`. |
| `js/main.js` | Hash routing, page shell, event delegation, drag and drop, sign-in. |

Routing is hash based (`#/board/APP`, `#/backlog/APP`, `#/issues`, and `?i=APP-12` opens an issue), so links can be shared and no server rewrite rules are needed.

Rendering is "build an HTML string, assign `innerHTML`". Every piece of user text goes through `esc()`; the test suite checks that
script and image tags typed into an issue are shown as text.

Data is loaded in full for the team (projects, sprints, issues, work logs, links) and refreshed every 45 seconds and when the tab regains focus.
Comments and history are fetched when an issue is opened. This is a good fit for teams up to a few thousand issues; see the roadmap for realtime and paging.

## Demo mode

`?demo` (or the "Explore the sample workspace" button) fills the same state object from `js/demo.js` and skips the network. All mutations check `S.demo`
and apply in memory only, so every screen and every role can be tried safely.

## Tests

`tests/db.test.mjs` applies the SQL files to an in-process Postgres (PGlite) with a small stand-in for Supabase's `auth` schema and checks the rules as different users.
`tests/app.test.mjs` loads the browser scripts into a Node `vm` with a stub `document` and exercises permissions, sprints, filters, export and escaping.
