# Deployment

The app is static files. Any place that can serve `index.html` works.

## 1. Supabase

1. Create a project at <https://supabase.com> (the free tier is enough for a small team). Pick the region closest to your team.
2. **SQL Editor → New query.** Open [`supabase/01_core.sql`](../supabase/01_core.sql), change `admin@example.com` to your own email, paste it and run.
   Then paste and run [`supabase/02_tracker.sql`](../supabase/02_tracker.sql).
3. **Project Settings → API.** Copy the **Project URL** and the **anon / publishable** key.
4. **Authentication → Users → Add user.** Create your admin with the same email you put in step 2 (and a password), or skip this and use the
   "Email me a sign-in link" button on the login page.
5. **Authentication → URL Configuration.** Set **Site URL** to the address where the app will live. Add the same address under **Redirect URLs**.
   This makes sign-in emails open the right page.

> The `anon` key is meant to be public. Row level security decides what each person can access.
> Never copy the `service_role` key into `config.js` or any uploaded file.

## 2. Configure

```bash
cp config.example.js config.js     # then edit config.js with your URL and public key
```

`config.js` is in `.gitignore` so it is not committed by accident. (The URL and public key are not secret, but they are yours.)

## 3. Host the files

Upload these: `index.html`, `config.js`, `assets/`, `js/`. Do not upload `supabase/`, `tests/`, `docs/` or `node_modules/`.

| Host | How |
| --- | --- |
| **Shared hosting or any web server** | Upload the files to a folder or subdomain (for example `tracker.example.com`). Nothing else is required: no PHP, no Node. |
| **GitHub Pages** | Fork or copy the repo, add `config.js` to the published branch (it is not secret), enable Pages. A private fork needs a paid plan. |
| **Netlify / Cloudflare Pages / Vercel** | Create a project from the folder with no build command and the folder root as the publish directory. Add `config.js` as a file. |
| **Locally** | `npm start`, then open <http://localhost:8123>. |

Add `https://your-address` to Supabase *Redirect URLs* for whichever address you use, and serve over HTTPS.

## 4. First run

1. Open the page and sign in as the admin.
2. **Settings → Projects → New project.** Pick a short key (2 to 6 capitals). Issues will be `KEY-1`, `KEY-2` ...
3. **Settings → Team.** Invite each person with a name, email and role. They sign in with that email (password set by you in Supabase, or an emailed link).
4. Set each project's **QA gate** and, if you like, its **default assignee** and **components** in *Settings → Projects*.

## Updating

Pull the new version, replace the uploaded files, and run any new SQL files from `supabase/` in numeric order.
SQL files are written to be safe to run again. See the [changelog](../CHANGELOG.md) for what each release changes.

### Coming from the earlier "Dev Daily Tracker"

Run `02_tracker.sql`, then `supabase/upgrade_from_dev_daily_tracker.sql`. It moves every old task into a `GEN` project (status, priority, estimate, due date and owner are kept).
Your people and daily updates are untouched.

## Backups

*Settings → Export → Full backup (JSON)* downloads every project, sprint, issue, comment, work log and link.
Supabase also offers project backups and point-in-time recovery on paid plans.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| "Setup not finished" | `config.js` is missing or the URL or key is wrong. |
| "This email is not on the invite list" | The email is not in `allowed_users`. Add it with `01_core.sql` (first admin) or *Settings → Team*. |
| An error mentioning a missing table | `02_tracker.sql` has not been run on this project. |
| Sign-in link opens the wrong page | Fix **Site URL** and **Redirect URLs** in Supabase. |
| "Only QA or an admin can move an issue to Done" | That is the QA gate. Move it to In Testing, or turn the gate off for the project in *Settings → Projects*. |
