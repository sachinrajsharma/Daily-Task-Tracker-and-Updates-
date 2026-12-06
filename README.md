<div align="center">

# Tracker and Updates

**A self-hosted, Jira-style issue tracker with boards, sprints, reports and daily team updates.**
No build step. No servers to run. Your data stays in your own free Supabase project.

[![CI](https://github.com/sachinrajsharma/Daily-Task-Tracker-and-Updates-/actions/workflows/ci.yml/badge.svg)](https://github.com/sachinrajsharma/Daily-Task-Tracker-and-Updates-/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-3949ab.svg)](LICENSE)
![Vanilla JS](https://img.shields.io/badge/frontend-vanilla%20JS-f7df1e.svg)
![Backend](https://img.shields.io/badge/backend-Supabase%20(Postgres)-3ecf8e.svg)
![Node](https://img.shields.io/badge/node-%E2%89%A520-339933.svg)

[**Live demo**](https://sachinrajsharma.github.io/Daily-Task-Tracker-and-Updates-/?demo) ·
[Quick start](#quick-start) ·
[Documentation](docs/) ·
[Contributing](CONTRIBUTING.md)

<img src="docs/img/board.png" alt="Kanban board with six status columns, assignee avatars, epics and a flagged blocked issue" width="900">

</div>

---

## Why this exists

Small teams need more than a to-do list but do not always need (or want to pay for) a full enterprise tool.
Tracker and Updates gives you the parts of Jira that teams use every day, in one static web page backed by a database you own:

- you see **who is doing what, what is blocked, and what ships this week**;
- each person posts a short **daily update**;
- stakeholders get a **dashboard and a weekly summary** without reading tickets;
- when you outgrow it, **one click exports your issues in Jira's CSV format**.

> The live demo runs entirely in your browser with sample data. Nothing you do there is saved or sent anywhere.

## Features

| Area | What you get |
| --- | --- |
| **Projects and issues** | Projects with keys (`APP-12`), epics, stories, tasks, bugs, sub-tasks and spikes. Priority, assignee, reporter, labels, components, story points, estimates, due dates. |
| **Board** | Kanban columns: To Do, In Progress, In Review, In Testing, Blocked, Done. Drag and drop. Filters by person, type, epic, blocked work. |
| **Backlog and sprints** | Drag to rank and to plan sprints. Start and complete sprints; unfinished work moves on. One active sprint per project, enforced by the database. |
| **Epics** | Progress bars built from the work inside each epic. |
| **Issue detail** | Comments, work log, linked issues (blocks, relates to, duplicates), sub-tasks, shareable links, and a complete change history written by the database. |
| **Reports** | Sprint burndown, velocity, created vs resolved, open work by status, time logged. |
| **Stakeholder dashboard** | A status for each project (on track, at risk, off track) with a note, blocked and overdue work, workload per person, and a generated **weekly summary** you can paste into an email. |
| **Daily updates** | A short "done / doing / blockers / hours" note per person per day, private to the author and the admin. |
| **Roles** | Admin, Developer, QA and Viewer. A per-project **QA gate** lets only QA or an admin move issues to Done. |
| **Search** | Press `/` to search or jump straight to an issue by key. Press `c` to create. |
| **Export** | Jira-ready CSV and a full JSON backup. See [Moving to Jira](docs/jira-migration.md). |
| **Light and dark themes**, keyboard friendly, responsive down to phone width. | |

<table>
<tr>
<td width="50%"><img src="docs/img/backlog.png" alt="Backlog with an active sprint, a planned sprint and the backlog"><br><sub>Backlog and sprint planning</sub></td>
<td width="50%"><img src="docs/img/issue.png" alt="Issue detail with comments, linked issues and fields"><br><sub>Issue detail</sub></td>
</tr>
<tr>
<td><img src="docs/img/dashboard.png" alt="Stakeholder dashboard with project status cards"><br><sub>Stakeholder dashboard</sub></td>
<td><img src="docs/img/reports.png" alt="Burndown, velocity and created versus resolved charts"><br><sub>Reports</sub></td>
</tr>
</table>

<details>
<summary>Dark theme</summary>
<img src="docs/img/board-dark.png" alt="The board in the dark theme">
</details>

## Try it in ten seconds

```bash
git clone https://github.com/sachinrajsharma/Daily-Task-Tracker-and-Updates-.git
cd Daily-Task-Tracker-and-Updates-
npm start
```

Open <http://localhost:8123/?demo>. Use the "View as" buttons to see the app as an admin, a developer, a QA person or a read-only viewer.
(No `npm install` is needed to run the app. It is only needed for the tests.)

## Quick start

You need a free [Supabase](https://supabase.com) project and any place to host static files.

1. **Create a Supabase project.** Note the project URL and the public `anon` (or "publishable") key under *Project Settings → API*.
2. **Create the database.** In the SQL editor run [`supabase/01_core.sql`](supabase/01_core.sql) (first change `admin@example.com` in it to your own email), then [`supabase/02_tracker.sql`](supabase/02_tracker.sql).
3. **Configure the app.** Copy `config.example.js` to `config.js` and paste your URL and public key.
4. **Create your admin login.** In Supabase *Authentication → Users*, add the same email with a password (or use the "email me a sign-in link" button on the login page).
5. **Host it.** Upload `index.html`, `config.js`, `assets/` and `js/` to any static host. Set the Supabase *Authentication → URL Configuration → Site URL* to where it lives.
6. **Invite your team** in the app under *Settings → Team*, and create your first project under *Settings → Projects*.

Detailed instructions, including GitHub Pages, Netlify, Cloudflare Pages and plain shared hosting, are in [docs/deployment.md](docs/deployment.md).

## Roles

| | Admin | Developer | QA | Viewer |
| --- | :-: | :-: | :-: | :-: |
| See every project, issue and report | ✅ | ✅ | ✅ | ✅ |
| Create and edit issues, comment, log time | ✅ | ✅ | ✅ | |
| Move an issue to **Done** (when the project's QA gate is on) | ✅ | | ✅ | |
| Manage sprints | ✅ | ✅ | ✅ | |
| Create projects, change project settings, invite people, delete issues | ✅ | | | |
| Read other people's daily updates | ✅ | | | |

These rules are enforced by Postgres row level security and triggers in [`supabase/02_tracker.sql`](supabase/02_tracker.sql), not only by the screen, so they hold even if someone calls the API directly. See [docs/architecture.md](docs/architecture.md).

## How it is built

```
Browser (static HTML + vanilla JS, no framework, no bundler)
   │   supabase-js (loaded from a CDN)
   ▼
Supabase: Postgres + Auth + PostgREST
   ├─ tables: projects, sprints, issues, comments, worklogs, links, history, daily_logs
   ├─ row level security: who can read and write what
   └─ triggers: issue keys, ranking, QA gate, resolved dates, audit history
```

```
index.html          page shell
assets/app.css      light and dark themes
js/core.js          state, helpers, data layer, mutations
js/ui.js            shared components, filters, charts
js/views-work.js    board, backlog, epics, issues list
js/views-insight.js dashboard, reports, daily updates, settings
js/modals.js        issue dialog, create, sprints, export
js/demo.js          sample workspace
js/main.js          routing, events, sign-in
supabase/           database setup
tests/              database and app tests
```

Design principles: **no build step** (read it, change it, reload it), **the database is the authority** (the UI never decides who is allowed to do something), and **every column maps to a Jira CSV column** so you are never locked in.

## Development

```bash
npm install     # only for the tests (one dev dependency: PGlite, an in-process Postgres)
npm start       # serve on http://localhost:8123  (add ?demo for sample data)
npm run check   # syntax check every script and scan for committed secrets
npm test        # database rules against real Postgres, and app logic
npm run ci      # both of the above (what CI runs)
```

The database tests apply the real SQL files to an in-memory Postgres and check the rules as different users: the QA gate, viewer read-only access, key numbering, history, privacy of daily updates and the upgrade script.

## Roadmap

Ideas that are not built yet and would make good contributions:

- Email or chat notifications (blocked for more than two days, assignment, mentions)
- File attachments on issues
- Saved filters and a query language
- Realtime updates instead of polling
- Subscribe to issues (watchers), @mentions
- Custom fields and per-project workflows
- Internationalisation

See [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

## Security

Row level security protects the data; the public `anon` key is designed to be public. Never put the `service_role` key in `config.js`.
To report a vulnerability privately, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE).

Jira is a trademark of Atlassian. This project is independent and is not affiliated with, endorsed by or sponsored by Atlassian.
