# Changelog

All notable changes are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [2.0.0] - 2026-12-06

A rebuild from a single-table daily task list into a Jira-style tracker.

### Added
- Projects with keys, and issues of type epic, story, task, bug, sub-task and spike, with automatic keys such as `APP-12`.
- Kanban board with drag and drop across six statuses, and filters by person, type, epic and blocked work.
- Backlog with sprint planning, drag-to-rank, start and complete sprint, and one active sprint per project.
- Epic progress view.
- Issue dialog with comments, work log, linked issues, sub-tasks, labels, components, story points, estimates, due dates, flags and a full change history.
- Reports: burndown, velocity, created vs resolved, open work by status and time logged.
- Stakeholder dashboard with project status, blocked and overdue work, workload per person, and a generated weekly summary.
- Roles: admin, developer, QA and viewer, with a per-project QA gate that lets only QA or an admin move issues to Done.
- Team management in the app (`invite_user`), without using the SQL editor.
- Export: Jira-ready CSV and a full JSON backup.
- Sample workspace (`?demo`) with a role switcher, and a light and dark theme.
- Automated tests: 13 database tests against real Postgres (PGlite) and 11 application tests, plus a secret scan; GitHub Actions CI.
- `supabase/upgrade_from_dev_daily_tracker.sql` to carry tasks over from version 1.

### Changed
- The database setup is now `01_core.sql` and `02_tracker.sql`. Every team member can read every project (version 1 showed developers only their own tasks).
- The daily update ("standup") moved to its own tab and keeps its privacy rules.

### Security
- All rules are enforced by row level security, triggers and constraints rather than by the interface.
- `config.js` is no longer committed; `config.example.js` shows the format.

## [1.0.0]

- Dev Daily Tracker: per-developer task list and daily update on GitHub Pages and Supabase.
