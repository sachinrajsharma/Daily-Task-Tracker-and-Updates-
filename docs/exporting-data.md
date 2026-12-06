# Exporting your data

Your data is yours. You can take a complete copy at any time, to keep as a backup, analyse in a spreadsheet, or move to another tool.

## Where to export

- **Settings → Export → Export all issues (CSV)**, or
- **Issues → Export (CSV)** to export only the issues that match your current filters.
- **Settings → Export → Full backup (JSON)** for everything: projects, sprints, issues, comments, work logs and links.

## CSV columns

One row per issue. Labels and components get one column per value, and comments get one column per comment.

| Column | Contents |
| --- | --- |
| Issue key, Issue id | The key (`APP-12`) and its number |
| Project key, Project name | The project the issue belongs to |
| Issue Type | Epic, Story, Task, Bug, Sub-task (spikes export as Task) |
| Summary, Description | The title and the text |
| Status | To Do, In Progress, In Review, In Testing, Blocked, Done |
| Priority | Highest, High, Medium, Low, Lowest |
| Assignee, Reporter | Email addresses |
| Labels, Component/s | One column per label and per component |
| Sprint | Sprint name |
| Epic Link | Key of the epic the issue belongs to |
| Parent id | For sub-tasks, the number of the parent issue |
| Story point estimate | Points |
| Original Estimate (hours), Time spent (hours) | Estimate and total work logged |
| Due Date, Created, Updated, Resolved | Dates, formatted `yyyy-MM-dd HH:mm` |
| Flagged | `Impediment` when the issue is flagged |
| Comment | Each comment as `date;author-email;text` |

The file is UTF-8 with a byte-order mark so spreadsheet programs open it correctly, and values containing commas, quotes or line breaks are quoted.

## Importing into another tool

Most trackers and spreadsheets can import a CSV. When you do:

1. Create the people in the new tool first, so assignees and reporters can be matched by email.
2. Choose the project (or map the `Project key` column).
3. Set the date format to `yyyy-MM-dd HH:mm`.
4. In the column-mapping step, match each column above to the tool's field of the same meaning.
5. Check the **Status** values in the preview. Create any status the new tool does not have, for example *In Testing* or *Blocked*, or map them to the nearest one.
6. Try a small import into a test project first.

## What is only in the JSON backup

Sprint dates and goals, issue links, per-entry work-log authors and the change history are in the JSON backup. A flat CSV has no good place for them.
