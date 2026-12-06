# Security policy

## Supported versions

Security fixes are made to the latest release on the `main` branch.

| Version | Supported |
| --- | --- |
| 2.x | Yes |
| 1.x (Dev Daily Tracker) | No |

## Reporting a vulnerability

Please **do not** open a public issue for a security problem.

Report it privately with GitHub's
[**Report a vulnerability**](https://github.com/sachinrajsharma/Daily-Task-Tracker-and-Updates-/security/advisories/new) form
(*Security → Advisories → Report a vulnerability*). Include what you found, how to reproduce it, and the impact you expect.

You can expect an acknowledgement within a few days. We will keep you informed, credit you in the release notes if you wish, and ask you to give us reasonable time to
release a fix before you publish details.

## Security model

- All access control is enforced in Postgres with **row level security**, triggers and constraints in [`supabase/`](supabase). The browser is not trusted.
- The Supabase `anon` / publishable key in `config.js` is **designed to be public**. It can only do what the row level security rules allow a signed-in, invited user to do.
- The Supabase **`service_role` key bypasses every rule. It must never appear in `config.js`, in this repository, or on a web server.** `npm run check` scans committed files for keys and fails if it finds one.
- Only emails on the invite list (`allowed_users`) can obtain a profile; people without a profile see nothing.
- Daily updates are readable only by their author and an admin.
- Every issue change is recorded in an append-only history that clients cannot write to.
- All user text is escaped before it is rendered; the test suite checks that markup in issue text is shown as text.

## Hardening checklist for your own deployment

1. Serve the app over HTTPS.
2. In Supabase *Authentication*, set the Site URL and Redirect URLs to your real address only.
3. Use strong passwords, or use emailed sign-in links, and consider enabling multi-factor authentication for admins.
4. Keep the `service_role` key out of files and chat; rotate it in Supabase if it is ever exposed.
5. Review who has the **Admin** role regularly (*Settings → Team*).
6. Keep your project's Supabase and the pinned `supabase-js` version in `index.html` up to date.

## Known limitations

- The page loads `supabase-js` and web fonts from public CDNs. If you need to avoid third-party requests, vendor them and update `index.html`.
- Any signed-in team member can read all projects (viewers included). Per-project visibility is not implemented.
