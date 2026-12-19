# Feature reference

This document is the complete product capability inventory for RDC Digitization Review. For
day-to-day instructions, see the [user guide](USER_GUIDE.md). For implementation details, see
the [architecture guide](ARCHITECTURE.md).

## Site appearance

- The admin account menu includes **User settings → Christmas theme**. One saved switch controls the entire site.
- Pine and cranberry dashboard tiles, warm table headers, ornaments, snowy trees and Santa hats appear when enabled.
  Narrow screens omit the dashboard ornaments to keep controls clear. Status and priority meanings stay the same.
- Switching pages briefly lights the star and moves the snow. The ornaments react to form focus and header
  hover. The account hat responds to keyboard focus and menu opening. Seasonal motion respects reduced motion.

## Dashboard and operational visibility

- Current SR totals for all records, pending, overdue, added in seven days, and closed in seven days.
- Adjacent rolling seven-day comparison for pending workload, new SRs, and closures.
- Workload table grouped by `Pending With`, including current pending, on hold, overdue,
  seven-day additions/closures, and percentage share.
- Click-through from an owner or `(Unassigned)` workload to the matching Service Request view.
- Formula tooltips on every metric and table figure.
- Server-side date boundaries and historical status reconstruction for trustworthy comparisons.

## Service Requests

![Service Requests](images/service-requests.png)

- Status model: Open, In Progress, Pending, On Hold, Pending with User, and Closed.
- Separate visual tiles for every status plus overdue; selecting a tile filters the table.
- Server-controlled pagination, sorting, search, column filters, resizable columns, and Excel export.
- Fields for scope, assignment, pending owner, requester, creation date, expected closure,
  category/type, comments, and source-system timestamps.
- Detail view with editing, comment timeline, and field-level change history.
- Administrator controls for close, reopen, and soft delete.
- Manual **Sync SRs from ManageEngine** action that refreshes the table, totals, and filter choices.
- Manual **Priority** (1 orange, 2 yellow, 3 blue): sortable, filterable, editable, exported, and kept in the change history. Never written by the ManageEngine sync or the Deloitte import.

## Digitization Projects

![Digitization Projects](images/digitization-projects.png)

- Uses the same reliable record/history engine with category-specific project fields.
- Project name, process owner, pending owner, creation date, target date, comments, and status.
- Category-aware overdue calculation based on Target Date.
- Dedicated viewer permission that grants Digitization editing without granting SR editing.
- Export, filtering, search, status tiles, details, comments, and history.
- Projects are numbered 1, 2, 3 ... automatically in the order shown (no gaps, no typing a number); the record ID identifies a project for good and is shown in its details and in the export.

## ManageEngine ServiceDesk Plus Cloud

- OAuth refresh-token integration with configurable Zoho data-center and portal values.
- Scheduled synchronization every 30 minutes, optional startup run, and guarded manual run.
- Existing local SRs matched to ManageEngine `display_id`.
- Strict update-only behavior: an SR must already exist locally before ManageEngine can change it.
- Untracked remote requests are ignored, regardless of category or status.
- Source status, exact created/closed timestamps, requester, category, and technician mapping.
- Pending side derived from official `unreplied_count`, with explicit pending statuses taking precedence.
- Technician-side work shows Status `Pending`; user-side work shows `Pending with User`.
  Pending With and Pending Since are maintained manually and never written by the sync.
- `Deloitte ERP Support` classified as External; other technicians classified as Internal.
- Missing remote requests remain unchanged and soft-deleted records are never recreated.
- Per-run counts for scanned, matched, updated, unchanged, missing, and errors.
- Update-only CSV parse/apply fallback when API synchronization is unavailable.

## Update Tasks

![Update Tasks](images/update-tasks.png)

### Excel round trip

- Download one workbook with Service Requests and Digitization Projects on separate sheets.
- Add new rows or modify existing rows, then upload the same workbook.
- Match existing records by SR number and update only populated, changed fields.
- Blank cells do not erase local values.
- Comments append rather than overwrite or deduplicate earlier discussion.
- Batched lookups, transactional writes, and accurate imported/updated/skipped counts.

### Deloitte weekly PDF

- Memory-backed PDF upload with a review-only parse stage.
- Per-page classification summary for Work in Progress, Pending with User, and skipped pages.
- Row-level matching and explicit review reasons for missing Track delimiters, malformed or
  multiple ETA values. An ETA earlier than the report week is applied as the PDF states it.
- Suspicious rows fail closed: they remain visible in preview but are excluded from bulk apply.
- Deterministic UTC-safe parsing supports named-month, DMY numeric, and ISO dates and keeps
  `03-Aug-26` as `03-Aug-2026`—the importer never silently changes the source month.
- The complete Expected Closure cell is separated from Comments, so prefixes such as
  `Dev ETA` / `Analysis ETA` and suffixes such as `Dependent on SR` do not pollute comments.
- Identical repeated Request IDs collapse to one operation. When repeats differ, the row with
  the uniquely highest valid Expected Closure Date is kept and older variants are shown in the
  preview. Highest-date ties and duplicates without a valid ETA remain blocked.
- Apply re-reads current SRs inside its transaction, while a MySQL unique guard guarantees one
  active record for each category/SR-number pair.
- Admin confirmation before one transactional apply.
- Deloitte assignment applied consistently; WIP also sets Pending With to Deloitte.

### ManageEngine administration

- Configuration status and latest run details.
- Immediate guarded sync using the same service as the scheduler.
- Visible outcome counts without exposing OAuth credentials.

### Pending reminders

- One email per person listing everything pending with them (Deloitte and ignored contacts excluded).
- Manual send to any selected people at any time, with inline fixing of missing emails.
- Optional automatic weekly send: admin-configurable weekday and time with an on/off switch (off by
  default). Only people with an email on file are included; the last automatic run's outcome is shown.

### Workload reminders

- One email per technician listing every open SR assigned to them in ManageEngine, oldest first, with how
  long each has been open and whether it is past its expected closure date (Deloitte and ignored contacts excluded).
- Same manual send, inline email fixing and optional weekly automatic schedule as the pending reminders.
- Every pending and workload reminder, manual or automatic, is always copied (CC) to the two designated
  managers; someone who is already the recipient is not copied twice.

## SR Insights (admin)

Two tabs: **Assigned to Analytics** (below) and **Pending with Insights**.

### Assigned to Analytics

- Average, median and 90th-percentile turnaround (ManageEngine raised time to completed time) per technician,
  with fastest/slowest, share closed within 1/3/7 days, and current open workload (age, overdue, waiting on user).
- Month-by-month trend, turnaround distribution, and a by-type-of-request breakdown; per-technician drawer
  with every SR behind the numbers. Filter by closed-date range, Internal/External, type and technician.
- Excel export of the summary tables.

### Pending with Insights

- How long SRs sit with each person in Pending With, rebuilt from the SR change log: SRs with them now (and overdue),
  average and longest wait so far, finished periods with average/median/longest, and how many periods have a known start.
- A month-by-month chart of finished periods (by the month they ended) with the average days held, plus two other interactive charts (how long pending SRs have been with their current person; how long a hold lasts) and a
  per-person drawer listing every SR with when it started and how it ended (handed over, SR closed, still with them).
- Time-based limits are flagged: periods that began before tracking are not timed, and SRs with no history are
  estimated from the day they were raised (marked ~).

## Reports

![Reports](images/reports.png)

- Assigned-to-Deloitte report: an interactive bar chart of how many SRs had their closure date revised 1, 2 ... n times (SRs never revised, and counts no SR has reached, get no bar), narrowed by SR-raised window and status; hover for the open/closed split, click a bar to list those SRs.
- Download the chart as a PNG, or the detailed list (SR number, creation date, status, latest comment and the full Expected Closure Date sequence reconstructed from audit history) as Excel.
- Accurate revision count that excludes the initial first-time date assignment.
- Dynamic ECD columns, pagination, refresh, direct SR details, and Excel export.
- ManageEngine sync keeps an SR that an admin closed here Closed for 24 hours when ManageEngine still shows it open; after that, ManageEngine wins again and the SR reopens.
- An admin On/Off switch (Update Tasks → Update from ManageEngine) freezes all ManageEngine syncing: schedule, startup run and manual buttons stop and the sync buttons are hidden, while the last-sync details and all synced data stay as they are. No `.env` change or restart is needed.
- Tables across the app (Deloitte report, User Management, contacts, reminder history, backup history, Resolution views) have search, column sorting and filters, and open newest first where order matters.
- Resolution charts are interactive: hover for details, click a month, turnaround bucket, type, technician or matrix cell to list the SRs behind it.

## Users, authentication, and permissions

![User Management](images/user-management.png)

- Email/password login with bcrypt password hashes and signed JWTs.
- Session-scoped browser storage: closing the tab ends the local session by design.
- Admin, editor, and viewer roles.
- Optional `can_edit_digitization` permission for a viewer.
- Individual user creation, Excel-based bulk creation, activation/deactivation, and role editing.
- Change-password plus time-limited, single-use password reset links through SMTP.
- Authentication rate limiting and generic reset responses to avoid account discovery.

## Backup and production operations

![Backup Settings](images/backup-settings.png)

- Configurable automatic daily MySQL backup schedule.
- On-demand backup with visible completion status.
- Backup history, file size, trigger source, timestamps, controlled download, and deletion.
- Safe generated-filename allowlist for download/delete routes.
- Health endpoint, graceful shutdown, runtime heartbeat/crash logging, and startup diagnostics.
- Windows Task Scheduler runbook with restart-on-failure and production build/update scripts.

## Data integrity and audit behavior

- One category-aware `srs` table backed by comments and field-level history.
- Soft deletion for operational records and users.
- Diff-only writes: unchanged fields never create false audit events.
- Additive startup migrations for existing production databases.
- Multi-statement bulk operations use explicit transactions.
- Category-aware authorization enforced on the backend, not only hidden in the UI.

## Performance and UX

- Lazy routes, idle/hover prefetch, and click-time Excel loading.
- Native Fetch wrapper with active-request tracking, safe read coalescing, short metadata cache,
  and mutation invalidation.
- Abortable live table requests and debounced automatic search.
- Memoized table columns and batched filter metadata.
- Lazy PDF parser to reduce normal server memory.
- Conservative, configurable MySQL pool for a shared server.
- Immutable caching for hashed assets and low-noise production request logging.
- Responsive navigation, mobile modal safety, reduced-motion support, and consistent loading feedback.
