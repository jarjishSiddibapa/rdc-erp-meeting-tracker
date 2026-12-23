## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill or instructions before doing anything else.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).

---

## Project Knowledge

Everything below is duplicated in `CLAUDE.md` at the project root (Claude Code reads that file
automatically; other agents may only load this one, hence the duplication — keep both in sync
when either changes materially).

### What this is

Internal ERP tool for RDC Concrete. Tracks two record types through one unified system:
**Service Requests (SR)** and **Digitization Projects** — plus a weekly workflow for
importing Deloitte's status-report PDF and keeping SRs synced against it. Small-to-medium
scale (tens–low hundreds of records, a handful of concurrent users), not internet-scale —
weigh any performance/architecture decision against that reality, not hypothetical scale.

This is a Git repository with focused backend unit tests. Final verification still exercises
the real production-style build (see "How changes get verified" below).

### Stack

- **Backend**: Node.js + Express 5, MySQL via `mysql2/promise` (connection pool, no ORM).
  JWT auth (`jsonwebtoken`), `bcryptjs` for passwords, `multer` for uploads, `node-cron` for
  scheduled backups, `nodemailer` for email, `pdf-parse` v2.x for the Deloitte PDF importer.
- **Frontend**: React 19 + Vite 8 + antd v6. Native `fetch` for API calls, `dayjs` for dates,
  lightweight CSS transitions plus the SVG/CSS `GreenMonster` login mascot, and `xlsx` for
  Excel import/export (dynamically imported at click-time, not bundled eagerly).
- **Hosting**: single-port. The backend (port 777) serves the built frontend
  (`frontend/dist`, via `express.static`) AND the API from the same origin. `frontend/dist`
  must be rebuilt (`npm run build` inside `frontend/`) and the backend restarted for frontend
  changes to appear at `http://localhost:777`.

### Repo layout

```
backend/
  server.js              — Express app entrypoint, mounts routes, serves frontend/dist
  db/pool.js              — mysql2 connection pool
  db/database.js          — schema (CREATE TABLE IF NOT EXISTS) + migration functions + seeding
  middleware/auth.js       — authenticate() (JWT verify) and requireRole(...roles)
  routes/
    auth.js                — login, /me, change-password, forgot/reset password
    users.js                — user CRUD (admin only), bulk user creation from Excel
    srs.js                  — SR + Digitization CRUD, list/filter/sort, comments, stats
    stats.js                — dashboard summary stats (category totals, pending-by-person)
    reports.js               — "Assigned to Deloitte" ECD-history report
    deloitte-import.js       — weekly Deloitte PDF parse + apply
    csv-import.js            — bulk Excel import/update for SR + Digitization ("Update Tasks")
    backup.js                — manual/scheduled MySQL backup management
  services/                — mailer.js, backup.js, heartbeat.js
  utils/                    — password.js, resetToken.js, validation.js
  scripts/migrate-sqlite-to-mysql.js — one-time historical migration, not part of normal ops

frontend/src/
  App.jsx                  — routes, lazy-loaded (Login/ForgotPassword/ResetPassword/Dashboard)
  context/AuthContext.jsx   — user/token in sessionStorage (NOT localStorage), login()/logout()
  pages/                    — one file per route/screen (SRPage, Dashboard, DashboardHome,
                                Reports, UpdateTasks, UserManagement, BackupSettings, etc.)
  components/               — SRDetail.jsx (view/edit modal), SRForm.jsx (add/edit form),
                                CommentCell.jsx, ClosureDateCell.jsx
  components/ui/            — small reusable UI primitives (BrandButton, Reveal, TiltCard, ...)
  services/api.js           — native Fetch wrapper, request tracking/cache, one API object per route group
  utils/pagination.js        — shared antd Table pagination config (see gotcha below)
  utils/excelIO.js, exportExcel.js — xlsx read/write helpers, dynamically imported
```

### Data model essentials

- **One table, two categories**: `srs.category` is `'SR'` or `'Digitization'` — same table,
  same routes (`routes/srs.js`), different field sets used per category. Always check
  `category` before assuming which fields are meaningful.
- **Soft delete everywhere**: `is_deleted` flag, never a real `DELETE` on `srs` or `users` in
  normal app flow. `sr_history`/`sr_comments` have FK constraints back to `users.id` and
  `srs.id` — matters when hard-deleting disposable test data.
- **`sr_history`**: every field change is logged, diffed (only when the value actually
  changes). Any code path that changes a field should follow this pattern.
- **Schema migrations**: `db/database.js` uses `CREATE TABLE IF NOT EXISTS` for fresh installs
  plus separate `migrateXxx()` functions (checked via `information_schema.columns`, run from
  `initDb()`) for columns added after the table already existed on production. Follow this
  exact pattern for any new column. Migrations run automatically on backend startup.

### Auth model

- JWT payload is `{ id, role, full_name, can_edit_digitization }` — `req.user` in route
  handlers is this payload, NOT a fresh DB row. `requireRole()` only checks `req.user.role`.
- **Staleness is accepted, not a bug**: role/permission changes require the user to re-login
  before they take effect. Deliberate simplicity choice — don't "fix" without discussing first.
- Roles: `admin`, `editor`, `viewer`. A viewer can be individually flagged
  `can_edit_digitization` to create/edit/comment on Digitization records specifically (SRs
  stay off-limits). Enforced via `canWriteCategory(user, category)` in `routes/srs.js`, not
  router-level `requireRole()`, since category isn't known until the body/row is in hand.
  Close/reopen/delete stay admin-only regardless.
- Session storage is `sessionStorage`, not `localStorage` — closing the tab logs out by design.

### Known gotchas / conventions

- **antd Table pagination — `pageSize` vs `defaultPageSize`**: `pageSize`/`current` are
  controlled props antd resyncs every render. `utils/pagination.js`'s helpers are called
  fresh inline in JSX (unmemoized), so a literal `pageSize: N` silently snaps back on any
  re-render — a real, previously-shipped bug. Always pass `defaultPageSize` unless the table
  is genuinely server-controlled with real `current`/`pageSize`/`onChange` state (only
  legitimate exception: `SRPage.jsx`'s main table).
- **Diffed-update pattern**: any code setting a field to a fixed value as a side effect
  should no-op (skip the history row) if already correct — see `ensureFieldValue()` in
  `deloitte-import.js`.
- **Deloitte PDF import semantics**: any SR in either PDF table ("Work in Progress" or
  "Pending with User") gets `assigned_to = 'Deloitte ERP Support'`. Only "Work in Progress" rows also get
  `pending_with = 'Deloitte ERP Support'` — "Pending with User" rows leave `pending_with` untouched (those
  wait on the RDC user, not Deloitte). `/parse` is read-only; `/apply` writes in one
  transaction. `/parse` returns a `pageSummary` (per-page classification) and per-row
  `needsReview` flag plus exact review reasons so the admin can verify parser coverage. The
  report period is extracted from the cover. ETA values support named-month, DMY numeric, and
  ISO forms; impossible/unrecognized dates and multiple distinct ETAs are surfaced for review and
  excluded from bulk apply; an ETA earlier than the report week is applied exactly as the PDF states it. The words "ETA's"/"ETA’s" inside a comment are prose, not an unreadable ETA (they once wrongly held back SR 234361). The entire trailing
  Expected Closure cell is removed before deriving Comments so labels such as `Dev ETA`
  cannot leak into comment history.
- **SR-number uniqueness / Deloitte duplicate defense**: MySQL's generated
  `active_sr_identity` key enforces one active row per `(category, trimmed sr_number)`; the
  startup migration consolidates legacy active duplicates before adding the unique index.
  Deloitte parsing collapses identical repeated Request IDs. When repeats differ, the row with
  the uniquely highest valid ETA wins; ties at the highest ETA and duplicates with no valid ETA
  remain blocked. `/apply` consolidates again and
  re-reads current rows with `FOR UPDATE`; never trust preview `matched`, `sr_id`, or current
  values as authoritative. ETA parsing is explicit UTC-safe day/month/year parsing and never
  silently changes a source month (for example, `03-Aug-26` remains August).
- **Bundle and interaction performance**: routes are lazy-loaded and prewarmed on idle/hover;
  `xlsx` stays dynamically imported at click time. `services/api.js` coalesces/cache safe reads,
  while live SR list requests pass `AbortSignal` and deliberately bypass coalescing. Keep heavy
  dependencies behind dynamic imports and do not reintroduce WebGL or page-exit animation for
  the data-heavy shell.
- **Every data table is searchable and sortable**: use `utils/tableTools.js` (`textSorter`, `numberSorter`,
  `dateSorter`, `matchesSearch`, `filtersFrom`) and `components/ui/TableSearch.jsx` rather than hand-rolling. Lists that
  represent events or records open newest first (`defaultSortOrder: 'descend'` on the date column — e.g. the Deloitte
  report on SR Date, User Management on Created, send/backup history on their timestamps); status/type columns get
  header filters. When the sort column changes with the table's mode (Resolution Explorer group-by) give the `Table` a
  `key` so `defaultSortOrder` re-applies.
- **Charts are interactive**: every chart/visualization shows a hover tooltip and, where a number stands for a set of
  SRs, opens them on click via `components/ResolutionDrilldown.jsx` (month bars, turnaround-bucket rows, per-type and
  per-technician rows, Explorer rows and matrix cells). Predicates for "the SRs behind this" live in `utils/drill.js`;
  they run on the records the Resolution API returns. New visualizations should follow the same pattern.
- **Table re-render cost**: antd/rc-table treats a new `columns` array reference as changed —
  memoize column builders (`useMemo`/`useCallback`) in table-heavy pages.
- **Backend query batching**: prefer `WHERE x IN (...)` + in-memory `Map` lookup over N+1
  per-row queries. Wrap multi-statement bulk writes in a real transaction.
- **"Updated" must mean something actually changed**: `csv-import.js`'s bulk-update endpoint
  only increments `updated` when a field genuinely differed and got written — a re-upload of
  an unchanged export reports `0 updated`, not one per matched row (this was a real, fixed bug;
  the same discipline applies to any result count shown to the admin).
- **Overdue is category-aware**: `status != 'Closed' AND <due date> < CURDATE()`, but the due
  date column differs — `expected_closure_date` for SR, `target_date` for Digitization. Both
  `routes/srs.js` (`GET /` via `?overdue=true`, `GET /stats/summary`) and `routes/stats.js`
  (`catStats`, SR-only) compute this server-side; never derive it client-side against the
  wrong field for Digitization.
- **Shared-host runtime budget**: the MySQL pool defaults to five connections and three idle
  connections; tune with `DB_POOL_SIZE`, `DB_POOL_IDLE`, and `DB_POOL_IDLE_TIMEOUT_MS`. The
  Deloitte `pdf-parse` module is intentionally required inside the parse action, not at server
  startup. Production static caching/log filtering depends on `NODE_ENV=production`, which
  `start-all.bat` sets explicitly.
- **Documentation screenshots are always fictional**: capture the real production build against
  a temporary/disposable database, then remove that database immediately. Never publish real SRs,
  user names, operational counts, credentials, logs, or backup contents. The current portfolio
  screenshots live in `docs/images/`; keep README, `docs/FEATURES.md`, and `docs/USER_GUIDE.md`
  aligned when a visible feature changes.

### How changes get verified

Focused backend tests exist, but verification also means exercising the real running app:

1. Start the backend (`cd backend && node server.js`), confirm port 777 is actually listening
   before assuming it's up.
2. **Disposable-test-record pattern**: create throwaway users/SRs directly via a one-off
   `mysql2` script, exercise real endpoints via `fetch` + a real JWT from `/api/auth/login`,
   verify, then hard-delete (clean up `sr_history`/`sr_comments` FK references first).
3. Frontend: after `npm run build`, verify against `http://localhost:777` (not the Vite dev
   server) to match production serving. Use a disposable admin test account, not the real
   seeded `DEFAULT_ADMIN` credentials in `db/database.js`, unless explicitly asked to.
4. Always clean up disposable test data afterward — this is the user's real working database.

### Feature history (why things are shaped this way)

- **Accessibility pass and dependency updates (Dec 2026)** - read `DESIGN.md` before changing UI. Rules: text is 4.5:1
  in both themes; the logo green `#00B51A` is decoration only, anything carrying text uses `#047d16` (`colorPrimary`);
  clickable values are real buttons (`.cell-trigger`), clickable rows use `openableRow()` (`utils/tableTools.js`);
  icon-only and placeholder-only controls have `aria-label`; one `h1` (header title), skip link, labelled `nav`,
  per-screen `document.title`. Waiting-time colours live in `utils/ageColor.js`. Ant Design's pale preset tag and
  success/warning text colours are overridden at the end of `index.css` (the doubled `[class]` is needed to outrank the
  library; antd upgrades should be checked against it). `nodemailer` is on 10.x (Node 20+, already required by
  `build.bat`). Open: `xlsx` 0.18.5 has two high advisories with no fix on npm (fixed builds are only on SheetJS's own
  CDN); exposure is an admin opening a crafted workbook. Review by March 2027.
- **Christmas theme (Dec 2026)** — Account menu → User settings is admin-only. The global switch in
  `site_appearance` (id 1, initially on) persists across restarts. Public GET and admin PUT at `/api/appearance`
  serve a single boolean. `App.jsx` sets Ant Design tokens and the root `data-christmas` attribute for
  `christmas.css`. Other tabs refresh to pick up changes. Keep both hats and seasonal art behind this switch.

Most-recent-relevant-first:

- **Reminder CC and priority hover (Dec 2026)** - every SR reminder email (pending-with and workload, manual or weekly
  automatic) is always copied to `ksbhoon@rdc.in` and `suresh.kumar@rdc.in`. The list lives in `utils/reminderCc.js`
  (`REMINDER_CC`, `reminderCc(to)`) and is applied in `services/mailer.js`; a person who is already on the To line is
  left out of the CC so they never get two copies. Backup, welcome and password-reset emails are not copied. Hovering a
  priority badge shows its rule (1 orange: same day, 2 yellow: within a week, 3 blue: within 2 weeks). In the SR popup,
  section headings are `nowrap` spans (an `<Space>` with loose text and a `{count}` splits "Comments ( 0 )" onto several
  lines); empty trails read "No date has been set yet." and a project's close button says "Close Project".

- **SR Priority and numbered projects (Dec 2026)** - `srs.priority` (TINYINT NULL, 1/2/3, `migrateSRPriority`) is a
  manual Service-Request-only field: 1 orange, 2 yellow, 3 blue (`components/PriorityBadge.jsx`, solid number circles so
  they are never mistaken for status tags). It is sortable (blanks last), filterable (list and stat tiles), in the add/edit
  forms, detail view, Excel export and the Update Tasks sheet (blank cell = leave as is, invalid value = row error); changes
  go to `sr_history`. ManageEngine sync and the Deloitte import never write it. Validation lives in `utils/priority.js`;
  clearing needs an explicit `null` (the Select gives `undefined`, so send `priority ?? null`). Digitization projects: the
  Sr No shown in the list is a running serial (1, 2, 3 ... across pages, no gaps) computed in `SRPage.jsx` from the page
  offset; the stored `sr_number` is only an internal key, auto-assigned as highest-ever + 1 when a project is added (the form
  no longer asks for it), and the record `id` is what identifies a project (shown as "ID" in the detail, exported as an ID
  column). Messages name a project by its name (`utils/srLabel.js`). The Update Tasks Digitization sheet and the list search
  still use the stored number, which can differ from the displayed serial.

- **Polish pass (Dec 2026)** - rules to keep: "today" on the server comes from `utils/localDate.js`, never
  `toISOString()` (UTC gives yesterday until 05:30 IST). An invalid or expired token is **401** (the app signs out on
  401; 403 is only for a role that may not do something). `PUT/POST /srs` validate `status`; sorting goes through
  `orderBy()` in `routes/srs.js` (blank values last, `id` tie-break so pages never overlap); search escapes `%`/`_`;
  a change and its `sr_history` rows are saved in one transaction (`saveWithHistory`). The header already names the
  page, so pages have no second heading. Motion is entry-only (`.page-enter`, `.bar-grow`). antd `Text` overrides
  `WebkitLineClamp`, so clamp a plain `span`.

- **Motion layer (`components/motion/`)** - CSS/SVG only, no new dependency. Closing an SR or project
  (hold button, Edit Details, or quick close in Update Tasks) calls `showClosed(id)` (`showClosed.js`); `ClosedShowcase`,
  mounted once in `Dashboard.jsx`, re-fetches the record and, only if it really is Closed, shows its ticket with a CLOSED
  stamp for 4 s (pointer over it holds it). The SR popup carries only a small Closed/Overdue/On hold stamp. Card and
  stamp both read `srFacts.js`, so their dates and overdue figures agree. A printable slip, a popup ticket header and a
  "Copy summary" button were tried and removed on request.
  Risky actions (Close SR, Delete SR, delete backup file) use `HoldButton` instead of a confirm popup; SR delete is
  then held back ~6 s with Undo (`undo.jsx`; nothing is sent until it expires). `MorphButton` shows "done" only when
  `onRun` returns true, so every handler passed to it must return true/false. Also: `DropZone` around the upload
  boxes, `TraceLoader` replaces the spinners, person rows with workload in the Pending With pickers (`people.jsx`,
  from `/stats/dashboard`), backup tape reels, scroll fades, header underline, pressable buttons (`motion.css`).
  Hold and undo bars deliberately keep moving under reduced motion because they show time left.

- **Admin on/off switch for ManageEngine sync** — an admin cutoff that needs no `.env` edit or restart (the `.env` API
  details stay in place). `manageengine_sync_settings` (single row `id = 1`, `sync_enabled`, default ON, created in
  `createTables()`); `getSyncSwitch`/`setSyncSwitch` in `services/manageengine-sync.js`. The gate is the first line of
  `executeSync`, so the schedule, deep pass, startup run and manual runs all stop when it is off; `/sync-now` answers 409
  `{ paused: true }`. `PUT /api/manageengine-import/sync-switch` (admin) flips it; `GET /sync-status` returns
  `switch_on`/`switch_updated_by`/`switch_updated_at`. UI: the On/Off `Switch` in Update Tasks → Update from ManageEngine's
  "Automatic API sync" card; while off, "Sync now" (there) and "Sync SRs from ManageEngine"/"Deep Sync" (`SRPage.jsx`) are
  hidden, an amber notice names who switched it off, and last-run figures and all synced data stay. A run already in
  flight finishes. Switching on does not sync immediately.

- **24-hour hold on manual closes (ManageEngine sync)** — an admin can close an SR here before the technician has
  closed it in ManageEngine (e.g. just before a meeting). For 24 hours after that manual close the sync keeps the SR
  Closed even though ManageEngine still shows it open; every other field keeps refreshing. After 24 hours, if
  ManageEngine still has it open, the sync reopens it like any other mismatch. A manual close is detected from
  `sr_history` (a status change to Closed with a non-null `changed_by`, inside the window) so no column or migration is
  needed; it is evaluated per sync in `executeSync` (`manual_close_hold`) and applied by `isManualCloseHeld` /
  `withoutClosedState` in `services/manageengine-sync.js`. If ManageEngine itself reports Closed the hold is irrelevant.
  The run message notes how many SRs were held.

- **SR Insights: Pending with Insights and the Explorer removal** — the sidebar panel is now "SR Insights" with two
  tabs (`pages/SRInsights.jsx`): "Assigned to Analytics" (the technician analytics below, `pages/ResolutionInsights.jsx`)
  and "Pending with Insights" (`components/PendingWithInsights.jsx`), which measures how long SRs sit with each person in
  Pending With. `services/pending-insights.js` rebuilds each SR's holding periods from `sr_history` (`pending_with` and
  `status` changes): a period runs from the change that gave the SR to a person until the next change or the SR being
  closed; the running period uses the SR's own Pending Since date. The tab also has a month-by-month chart (finished periods by the month they ended, average days held; `TrendChart` is shared with the Assigned tab via `countKey`/`noun`/`verb` props). Spelling variants of one person ("jarjish" /
  "Jarjish Siddibapa") are merged when a name is a whole-word prefix of exactly one longer name. Limits are shown, not
  hidden: a person's first recorded period has no known start (counted as "SRs held", excluded from durations), and an
  SR whose Pending With never changed and has no Pending Since date is timed from the day it was raised (flagged
  `estimated`, shown with "~"). Handover times are when the change was recorded here. Route
  `GET /api/resolution-insights/pending` (admin). The Resolution Explorer tab was removed from Reports
  (`components/ResolutionExplorer.jsx` is no longer mounted anywhere; the `/explore` API remains).

- **Resolution Insights, Resolution Explorer and workload reminders** — admin-only analytics on how long
  each ManageEngine technician (`srs.assigned_to`) takes to close SRs. TAT = `manageengine_closed_at` −
  `manageengine_created_at` in calendar minutes, computed in `services/resolution-insights.js` (pure
  `shapeRecord`/`summarize`/`explore` functions, unit-tested; SRs without ManageEngine timestamps fall back to
  date-only values and are flagged `exact: false`). The date range filters *closed* SRs by closed date; open SRs
  are always a live snapshot. A bare `Deloitte` assignee (PDF import) is folded into `Deloitte ERP Support`.
  Surfaces: sidebar panel "SR Insights" → "Assigned to Analytics" (`pages/ResolutionInsights.jsx`: KPIs, technician leaderboard,
  trend, distribution, per-technician drawer; originally also a "Resolution Explorer" tab in Reports, since removed). Routes
  `/api/resolution-insights/{overview,explore,records}` are admin-only. `services/workload-reminders.js` +
  Update Tasks → Send Workload Reminders email each technician their open assigned SRs (oldest first, age and
  overdue flag), same weekly-schedule/log pattern as the pending reminders (`workload_reminder_settings`,
  `workload_reminder_log`), sharing the contacts directory; Deloitte and ignored contacts are never emailed.
  `utils/exclusiveRun.js` makes every scheduled backup/reminder run at most once even if two copies of the app
  share one database (a MySQL `GET_LOCK` plus a "ran in the last 2 minutes" check) — duplicate backup emails on
  production traced to two app copies running against the same DB.
- **Weekly automatic pending reminders** — `services/pending-reminders.js` holds the reminder
  grouping/sending shared by the manual route and a node-cron weekly job (same pattern as the
  backup scheduler: `pending_reminder_settings` row, rescheduled on save). Off by default; the
  Update Tasks → Send Pending Reminders tab has the on/off switch, weekday and time. The automatic
  run emails only people with an email on file and skips (and reports) the rest; its log rows have
  `sent_by = NULL`, shown as "System". The reminder email lists SR No., Description and
  Status only (no Pending Since column).
- **SR uniqueness and deterministic Deloitte duplicate imports** — added a database-enforced active
  SR-number identity, a legacy duplicate consolidation migration, transaction-time rechecks,
  deterministic ETA parsing, highest-ETA duplicate selection, and blocking when dates cannot
  determine one winner.
- **Portfolio-quality documentation** — README now presents the product, architecture,
  integration flows, engineering outcomes, quality gates, and a sanitized product tour.
  `docs/FEATURES.md` inventories the complete feature set and `docs/API_REFERENCE.md` documents
  route groups/authorization. All current screenshots use a temporary fictional database.
- **Low-overhead responsiveness pass** — removed the Three.js/Framer/Axios runtime, kept the
  existing Ant Design visual language, made counters and page switches deterministic, warmed
  route chunks during idle time, cancelled stale SR requests, batched filter metadata, added
  conservative client read caching, deferred the PDF parser, reduced the DB pool, improved
  production asset caching/logging, and added a complete RDC favicon set.
- **Update-only ManageEngine Cloud synchronization** — `services/manageengine-sync.js` refreshes
  OAuth access tokens and updates existing SRs every 30 minutes (plus an optional startup run).
  It matches local `sr_number` against ManageEngine `display_id` and never creates local SRs;
  users explicitly add the requests that require tracking before the integration can update them.
  Untracked and soft-deleted requests are ignored, descriptions are never overwritten, and
  not-found local records stay unchanged. Pending side comes from the official `unreplied_count` field
  (>0 = Technician, 0 = User), with explicit pending statuses taking precedence. Technician-side
  work uses local status `Pending`; user-side work uses `Pending with User`. `pending_with` and
  `pending_since_date` are NEVER written by the sync — both are maintained manually (editable in the
  SR detail edit form; changing Pending With without setting a date stamps today). `Closed` and `On Hold` remain authoritative. Exact source
  timestamps and the raw source status are stored in `manageengine_*` columns; real field
  changes are written to `sr_history` with a null system actor. Credentials and the offline
  refresh token live only in `backend/.env`.
- **Proper dashboarding stat tiles + Overdue** — `SRPage.jsx`'s stat-tile row went from a
  partial 4-tile set (Total/Open/On Hold/Closed) to a full 8-tile breakdown (Total + every
  status + Overdue) — the old set silently hid whole status buckets (e.g. a "Pending with
  User" caseload had zero tile of its own). Each tile filters on click and color-matches its
  status `Tag`. `DashboardHome.jsx` gained a matching Overdue tile. Needed new backend support:
  `overdue=true` on `GET /srs`, plus `overdue` on `GET /srs/stats/summary` and
  `GET /stats/dashboard` (category-aware, see gotcha above).
- **Full application count/figure audit** — every dashboard/stat/report figure cross-verified
  against live ground-truth SQL; found and fixed one real bug (`csv-import.js`'s Updated
  counter, see gotcha above), everything else matched exactly.
- **Viewer Digitization-edit permission** — `users.can_edit_digitization` + category-aware
  backend authorization, lets an admin grant one viewer edit rights over Digitization only.
- **Deloitte PDF import trust/transparency** — page-by-page classification summary + per-row
  `needsReview` flagging in `/parse`, so the admin isn't trusting the parser blindly.
- **Pending With = Deloitte for WIP rows** — the importer set `assigned_to` but not
  `pending_with` for Work in Progress rows; fixed so both reflect reality.
- **Full-codebase optimization pass** — backend N+1/transaction fixes, frontend
  `useMemo`/`useCallback` fixes, lazy-loading + dynamic `xlsx` import (~68% bundle cut),
  dead-code removal. Also fixed here: the pagination `pageSize` bug, and a Dashboard bug
  showing "Pending With" people with zero *current* pending SRs.
- **Dashboard refinements** — SR/Digitization lists default to active-only; home screen's
  Closed tiles removed; auto-refresh after closing an SR; "(Unassigned)" made clickable.
- **Reports page / Assigned-to-Deloitte tracking** — Reports and SR Insights are both admin-only (sidebar `adminOnly`
  plus `requireRole('admin')` on `/api/reports` and `/api/resolution-insights`). `srs.assigned_to` column, ECD-history
  report, wheel-scroll fixed to only pan horizontally on Shift+wheel. The report is now only a
  "times the closure date was revised" bar chart (`components/EcdChangesChart.jsx`, from `change_count`; the detailed
  table was removed on request). SR-raised window and status narrow it, clicking a bar opens a drawer of those SRs,
  and the page offers "Download chart" (PNG) and "Download details (Excel)" (the SRs the chart covers).
- **Login-page input stutter fix** — mirror-div caret tracking was forcing synchronous
  layout every keystroke; fixed with a cached, minimal-property mirror element.
- **"Upload Deloitte PDF"** lives inside **Update Tasks** as a second tab, not a Reports
  sub-panel — deliberate placement correction from the user.
- **Excel-based bulk update ("Update Tasks")** — diffed field-by-field; comments always
  append, never dedupe/overwrite.
