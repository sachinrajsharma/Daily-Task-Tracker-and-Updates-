# Moving to Jira

Tracker and Updates is designed so you can start here and move to Jira later without retyping anything.

## Export

- **Settings → Export → Export all issues (CSV)**, or
- **Issues → Export for Jira (CSV)** to export only the issues matching your current filters.

For a complete copy including comments, links and sprints, also download **Full backup (JSON)**.

## Columns

| CSV column | Jira field |
| --- | --- |
| Issue key, Issue id | Used to rebuild parent links |
| Project key, Project name | Project |
| Issue Type | Issue type (`Epic`, `Story`, `Task`, `Bug`, `Sub-task`; spikes export as `Task`) |
| Summary, Description | Summary, Description |
| Status | `To Do`, `In Progress`, `In Review`, `In Testing`, `Blocked`, `Done` |
| Priority | `Highest`, `High`, `Medium`, `Low`, `Lowest` |
| Assignee, Reporter | Matched by email address |
| Labels (one column per label) | Labels |
| Component/s (one column per component) | Components |
| Sprint | Sprint |
| Epic Link | Epic Link (the epic's issue key) |
| Parent id | Parent (for sub-tasks, the parent issue's number) |
| Story point estimate | Story points |
| Original Estimate (hours), Time spent (hours) | Time tracking |
| Due Date, Created, Updated, Resolved | Dates, formatted `yyyy-MM-dd HH:mm` |
| Flagged | `Impediment` when flagged |
| Comment (one column per comment) | Comments, formatted `date;author-email;text` |

## Import into Jira

1. In Jira: **Settings → System → External system import → CSV** (Jira Cloud) or **System → Import & Export → External System Import → CSV** (Data Center).
2. Choose the exported file. Pick the **project** to import into, or map the `Project key` column.
3. Set the **date format** to `yyyy-MM-dd HH:mm`.
4. In the mapping step, check that each column above maps to the Jira field of the same name. Map **Epic Link** to Epic Link and **Parent id** to Parent.
5. In the value-mapping step, confirm the **Status** values map to your workflow's statuses. Create `In Review`, `In Testing` and `Blocked` in your Jira workflow first if you want to keep them.
6. Create the users in Jira before importing, so assignees and reporters are matched by email.
7. Import epics before the issues that point at them if Jira asks you to split the import.

> Jira's importer differs between Cloud and Data Center and changes over time. Always check the preview screen before you confirm the import,
> and try it on a test project first.

## What does not carry over

Sprint dates and goals, work-log authors per entry, issue links and history are in the JSON backup but not in the CSV, because Jira's CSV importer has no column for them.
