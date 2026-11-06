const cron = require('node-cron');
const { pool } = require('../db/pool');
const { serviceDeskApiDomainFor, trimTrailingSlash } = require('../utils/manageengine-domain');

const ACCEPT = 'application/vnd.manageengine.sdp.v3+json';
const CLOSED_STATUSES = new Set(['closed', 'resolved', 'cancelled', 'canceled', 'rejected', 'completed']);
const DEFAULT_ACCOUNTS_URL = 'https://accounts.zoho.com';
const DEFAULT_INTERVAL_MINUTES = 30;
const PAGE_SIZE = 100;

let accessTokenCache = null;
let cronTask = null;
let deepSyncCronTask = null;
let activeRun = null;

function envFlag(name, fallback = false) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(raw).trim().toLowerCase());
}

function getConfig() {
  const interval = Number.parseInt(process.env.MANAGEENGINE_SYNC_INTERVAL_MINUTES, 10);
  const accountsUrl = trimTrailingSlash(process.env.MANAGEENGINE_ACCOUNTS_URL || DEFAULT_ACCOUNTS_URL);
  return {
    enabled: envFlag('MANAGEENGINE_SYNC_ENABLED'),
    runOnStart: envFlag('MANAGEENGINE_SYNC_RUN_ON_START', true),
    intervalMinutes: Number.isInteger(interval) && interval > 0 && interval <= 60 && 60 % interval === 0
      ? interval
      : DEFAULT_INTERVAL_MINUTES,
    accountsUrl,
    apiDomain: trimTrailingSlash(process.env.MANAGEENGINE_API_DOMAIN || serviceDeskApiDomainFor(accountsUrl)),
    portal: String(process.env.MANAGEENGINE_PORTAL || '').trim(),
    clientId: String(process.env.MANAGEENGINE_CLIENT_ID || '').trim(),
    clientSecret: String(process.env.MANAGEENGINE_CLIENT_SECRET || '').trim(),
    refreshToken: String(process.env.MANAGEENGINE_REFRESH_TOKEN || '').trim(),
    externalTechnician: String(process.env.MANAGEENGINE_EXTERNAL_TECHNICIAN || 'Deloitte ERP Support').trim(),
    timeZone: String(process.env.MANAGEENGINE_TIME_ZONE || 'Asia/Kolkata').trim(),
    maxPages: Math.max(1, Number.parseInt(process.env.MANAGEENGINE_SYNC_MAX_PAGES, 10) || 100),
    // The regular 30-minute sync only scans the newest ~10,000 remote requests (see maxPages
    // above), which is plenty to keep recently-created/recently-touched local SRs current since
    // ManageEngine returns newest-first — but an SR raised long ago can scroll past that window
    // as the portal's total ticket count grows, and then silently stops getting updated at all.
    // The once-daily deep pass (see deepSyncEnabled below) scans much deeper to catch those
    // stragglers, without paying that cost on every 30-minute run.
    deepSyncEnabled: envFlag('MANAGEENGINE_DEEP_SYNC_ENABLED', true),
    deepSyncMaxPages: Math.max(1, Number.parseInt(process.env.MANAGEENGINE_DEEP_SYNC_MAX_PAGES, 10) || 2000),
    deepSyncCronPattern: String(process.env.MANAGEENGINE_DEEP_SYNC_CRON || '0 3 * * *').trim(),
  };
}

function missingConfig(config = getConfig()) {
  return [
    ['MANAGEENGINE_CLIENT_ID', config.clientId],
    ['MANAGEENGINE_CLIENT_SECRET', config.clientSecret],
    ['MANAGEENGINE_REFRESH_TOKEN', config.refreshToken],
  ].filter(([, value]) => !value).map(([name]) => name);
}

function normalizeStatusName(value) {
  return String(value || '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
}

function namesMatch(left, right) {
  const first = String(left || '').trim();
  const second = String(right || '').trim();
  return !!first && !!second && first.localeCompare(second, undefined, { sensitivity: 'accent' }) === 0;
}

function isClosedFamily(value) {
  return CLOSED_STATUSES.has(normalizeStatusName(value));
}

function mapStatus(value) {
  const normalized = normalizeStatusName(value);
  if (isClosedFamily(normalized)) return 'Closed';
  if (normalized === 'on hold' || normalized === 'onhold') return 'On Hold';
  if (normalized.includes('pending with user') || normalized.includes('pending on user')) return 'Pending with User';
  if (normalized.includes('pending')) return 'Pending';
  if (normalized === 'in progress' || normalized === 'inprogress' || normalized === 'work in progress') return 'In Progress';
  return 'Open';
}

function pendingPartyFor(request) {
  if (isClosedFamily(request?.status?.name)) return null;
  const status = normalizeStatusName(request?.status?.name);
  if (status.includes('pending with user') || status.includes('pending on user')) return 'User';
  if (status.includes('pending with technician') || status.includes('pending on technician')) return 'Technician';
  if (request?.unreplied_count === null || request?.unreplied_count === undefined || request?.unreplied_count === '') return null;
  return Number(request?.unreplied_count || 0) > 0 ? 'Technician' : 'User';
}

function dateTimeFromApi(value, timeZone = 'Asia/Kolkata') {
  const raw = value && typeof value === 'object' ? value.value : value;
  if (raw === null || raw === undefined || raw === '' || raw === 'null') return null;
  const milliseconds = Number(raw);
  const date = Number.isFinite(milliseconds) ? new Date(milliseconds) : new Date(raw);
  if (Number.isNaN(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const byType = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${byType.year}-${byType.month}-${byType.day} ${byType.hour}:${byType.minute}:${byType.second}`;
}

// ManageEngine's own person names (requester, technician, and conversation participants alike)
// sometimes carry a " - Department" suffix baked in at the source (e.g. "Aniket Sawant - Credit
// Control", "Mohd. Haseeb Khan - Technical") and one known typo'd full name ("Suresh Kumar S").
// This has to run on every sync for every field a person's name can end up in (created_by_name,
// assigned_to) — not just as a one-off migration — otherwise the very next sync
// overwrites a manually-cleaned name with the raw suffixed one straight from ManageEngine again.
function normalizePersonName(name) {
  if (!name) return name;
  const idx = name.indexOf(' - ');
  const stripped = idx === -1 ? name : name.slice(0, idx).trim();
  return stripped === 'Suresh Kumar S' ? 'Suresh Kumar' : stripped;
}

function normalizeRequest(request, config = getConfig()) {
  const remoteStatus = String(request?.status?.name || '').trim();
  const mappedStatus = mapStatus(remoteStatus);
  const technician = normalizePersonName(String(request?.technician?.name || '').trim() || null);
  // requester is who actually raised the ticket; created_by is often just "System" for
  // email-parsed requests (ManageEngine's own ingestion actor), so it's the fallback, not
  // the primary source — using it first was the bug that showed "System" as Created By.
  const createdBy = normalizePersonName(String(request?.requester?.name || request?.created_by?.name || '').trim() || null);
  // Technician vs User is decided purely by ManageEngine's own unreplied_count field (see
  // pendingPartyFor) — the official signal, no branching on who authored the last reply.
  const pendingParty = pendingPartyFor(request);
  const status = mappedStatus === 'Closed' || mappedStatus === 'On Hold'
    ? mappedStatus
    : pendingParty === 'User'
      ? 'Pending with User'
      : pendingParty === 'Technician'
        ? 'Pending'
        : mappedStatus;
  const createdAt = dateTimeFromApi(request?.created_time, config.timeZone);
  const closedAt = dateTimeFromApi(request?.completed_time, config.timeZone);

  return {
    remoteId: String(request?.display_id || request?.id || '').trim(),
    status,
    manageengine_status: remoteStatus || null,
    manageengine_pending_party: pendingParty,
    // pending_with and pending_since_date are deliberately NOT produced here: they are maintained
    // manually by users and the sync never writes them.
    assigned_to: technician,
    scope: namesMatch(technician, config.externalTechnician)
      ? 'External'
      : 'Internal',
    type: String(request?.category?.name || '').trim() || null,
    created_by_name: createdBy,
    manageengine_created_at: createdAt,
    creation_date: createdAt ? createdAt.slice(0, 10) : null,
    manageengine_closed_at: status === 'Closed' ? closedAt : null,
    closed_date: status === 'Closed' && closedAt ? closedAt.slice(0, 10) : null,
  };
}

async function fetchWithRetry(url, options, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30000) });
      if (response.ok) return response;
      const retryable = response.status === 429 || response.status >= 500;
      const body = await response.text();
      const error = new Error(`ManageEngine API returned HTTP ${response.status}${body ? `: ${body.slice(0, 300)}` : ''}`);
      error.status = response.status;
      if (!retryable || attempt === attempts) throw error;
      const retryAfterSeconds = Number(response.headers.get('retry-after'));
      const waitMs = Number.isFinite(retryAfterSeconds) ? retryAfterSeconds * 1000 : attempt * 1000;
      await new Promise(resolve => setTimeout(resolve, Math.min(waitMs, 10000)));
    } catch (error) {
      lastError = error;
      if (attempt === attempts || (error.status && error.status < 500 && error.status !== 429)) throw error;
      await new Promise(resolve => setTimeout(resolve, attempt * 1000));
    }
  }
  throw lastError;
}

async function refreshAccessToken(config, force = false) {
  if (!force && accessTokenCache && accessTokenCache.expiresAt > Date.now() + 60000) return accessTokenCache;

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: config.refreshToken,
  });
  const response = await fetchWithRetry(`${config.accountsUrl}/oauth/v2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const payload = await response.json();
  if (!payload.access_token) throw new Error(`Zoho did not return an access token (${payload.error || 'unknown response'})`);

  accessTokenCache = {
    accessToken: payload.access_token,
    apiDomain: config.apiDomain || trimTrailingSlash(payload.api_domain),
    expiresAt: Date.now() + (Number(payload.expires_in) || 3600) * 1000,
  };
  if (!accessTokenCache.apiDomain) {
    throw new Error('Zoho token response did not include api_domain; set MANAGEENGINE_API_DOMAIN explicitly');
  }
  return accessTokenCache;
}

function requestsUrl(apiDomain, portal) {
  const portalPath = portal ? `/app/${encodeURIComponent(portal)}` : '';
  return `${trimTrailingSlash(apiDomain)}${portalPath}/api/v3/requests`;
}

function assertApiSuccess(payload) {
  const statuses = Array.isArray(payload?.response_status)
    ? payload.response_status
    : payload?.response_status ? [payload.response_status] : [];
  const failure = statuses.find(item => item?.status && item.status !== 'success');
  if (!failure) return;
  const message = failure.messages?.[0]?.message || failure.message || failure.status_code || 'unknown API error';
  throw new Error(`ManageEngine API rejected the request: ${message}`);
}

async function fetchRequestPage(config, startIndex, forceTokenRefresh = false, searchCriteria = null) {
  const token = await refreshAccessToken(config, forceTokenRefresh);
  const inputData = {
    list_info: {
      row_count: PAGE_SIZE,
      start_index: startIndex,
      sort_field: 'id',
      sort_order: 'desc',
      fields_required: [
        'id', 'display_id', 'status', 'requester', 'created_by', 'technician', 'category',
        'created_time', 'completed_time', 'unreplied_count',
      ],
      filter_by: { name: 'All_Requests' },
    },
  };
  if (searchCriteria) inputData.list_info.search_criteria = searchCriteria;
  const url = new URL(requestsUrl(token.apiDomain, config.portal));
  url.searchParams.set('input_data', JSON.stringify(inputData));
  try {
    const response = await fetchWithRetry(url, {
      headers: {
        Accept: ACCEPT,
        Authorization: `Zoho-oauthtoken ${token.accessToken}`,
      },
    }, 3);
    const payload = await response.json();
    assertApiSuccess(payload);
    return payload;
  } catch (error) {
    if (error.status === 401 && !forceTokenRefresh) {
      return fetchRequestPage(config, startIndex, true, searchCriteria);
    }
    throw error;
  }
}

function requestLookupKeys(request) {
  return [request?.display_id, request?.id]
    .filter(value => value !== null && value !== undefined && String(value).trim())
    .map(value => String(value).trim());
}

function matchTrackedRequests(requests, wanted, matches = new Map()) {
  for (const request of requests) {
    for (const key of requestLookupKeys(request)) {
      if (wanted.has(key) && !matches.has(key)) matches.set(key, request);
    }
  }
  return matches;
}

async function fetchMatchingRequests(config, localNumbers) {
  const wanted = new Set(localNumbers.map(value => String(value).trim()));
  const matches = new Map();
  let scanned = 0;
  let startIndex = 1;
  let pages = 0;

  // There is nothing to discover: ManageEngine is deliberately update-only. A request must
  // already exist locally before this job will fetch and apply its current portal values.
  if (wanted.size === 0) return { matches, scanned, pages };

  while (pages < config.maxPages && matches.size < wanted.size) {
    const payload = await fetchRequestPage(config, startIndex);
    const rows = Array.isArray(payload.requests) ? payload.requests : [];
    scanned += rows.length;
    pages++;

    matchTrackedRequests(rows, wanted, matches);

    const hasMore = payload?.list_info?.has_more_rows === true || payload?.list_info?.has_more_rows === 'true';
    if (!hasMore || rows.length === 0) break;
    startIndex += rows.length;
  }

  return { matches, scanned, pages };
}

function comparable(value) {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

// An admin can close an SR here before the technician has closed it in ManageEngine (typically
// right before a meeting, after confirming the work is done). For MANUAL_CLOSE_HOLD_HOURS after that
// manual close the sync must not reopen it just because ManageEngine still says open. Once the hold
// lapses the sync goes back to treating ManageEngine as the truth, so an SR that was never really
// closed there reopens. `local.manual_close_hold` is computed in executeSync from sr_history (a status
// change to Closed made by a user, not by the sync, inside the window).
const MANUAL_CLOSE_HOLD_HOURS = 24;

function isManualCloseHeld(local, desired) {
  return local.status === 'Closed' && desired.status !== 'Closed' && !!Number(local.manual_close_hold);
}

// Everything about the SR still refreshes from ManageEngine except the closed state itself.
function withoutClosedState(values) {
  const { status, closed_date: _closedDate, manageengine_closed_at: _closedAt, ...rest } = values;
  return rest;
}

async function applyRequestUpdate(conn, local, remote, config) {
  const desired = normalizeRequest(remote, config);
  const changes = [];

  const values = {
    scope: desired.scope,
    assigned_to: desired.assigned_to,
    type: desired.type,
  };

  if (desired.created_by_name) values.created_by_name = desired.created_by_name;
  if (desired.manageengine_created_at) values.manageengine_created_at = desired.manageengine_created_at;
  if (desired.manageengine_status) {
    values.status = desired.status;
    values.manageengine_status = desired.manageengine_status;
  }
  // pending_with and pending_since_date are never written here — they are maintained manually.
  // Only the pending side (Technician/User) comes from ManageEngine.
  if (desired.manageengine_pending_party || desired.status === 'Closed') {
    values.manageengine_pending_party = desired.manageengine_pending_party;
  }
  if (desired.creation_date) values.creation_date = desired.creation_date;
  if (desired.manageengine_status && desired.status === 'Closed') {
    if (desired.closed_date) values.closed_date = desired.closed_date;
    if (desired.manageengine_closed_at) values.manageengine_closed_at = desired.manageengine_closed_at;
  } else if (desired.manageengine_status) {
    values.closed_date = null;
    values.manageengine_closed_at = null;
  }

  const held = isManualCloseHeld(local, desired);
  const effective = held ? withoutClosedState(values) : values;

  for (const [field, newValue] of Object.entries(effective)) {
    if (comparable(local[field]) === comparable(newValue)) continue;
    changes.push({ field, oldValue: local[field], newValue });
  }

  if (changes.length) {
    const setSql = changes.map(change => `${change.field} = ?`).join(', ');
    await conn.execute(
      `UPDATE srs SET ${setSql}, manageengine_last_synced_at = NOW() WHERE id = ?`,
      [...changes.map(change => change.newValue), local.id]
    );
    for (const change of changes) {
      await conn.execute(
        'INSERT INTO sr_history (sr_id, field_changed, old_value, new_value, changed_by) VALUES (?, ?, ?, ?, NULL)',
        [local.id, change.field, change.oldValue, change.newValue]
      );
    }
  } else {
    await conn.execute('UPDATE srs SET manageengine_last_synced_at = NOW() WHERE id = ?', [local.id]);
  }

  return { changed: changes.length, held };
}

async function beginRun(triggeredBy) {
  const [result] = await pool.execute(
    "INSERT INTO manageengine_sync_runs (status, triggered_by) VALUES ('running', ?)",
    [triggeredBy]
  );
  return result.insertId;
}

async function finishRun(runId, status, counts, message = null) {
  await pool.execute(`
    UPDATE manageengine_sync_runs
    SET status = ?, local_srs = ?, remote_requests_scanned = ?, matched = ?, updated = ?,
        created = ?, unchanged = ?, missing = ?, error_count = ?, message = ?, finished_at = NOW()
    WHERE id = ?
  `, [
    status, counts.localSrs, counts.scanned, counts.matched, counts.updated, counts.created,
    counts.unchanged, counts.missing, counts.errorCount, message, runId,
  ]);
}

// Admin switch (manageengine_sync_settings). When it is off, no sync of any kind runs: the
// schedule, the daily deep pass, the startup run and the manual buttons all stop here, before
// anything is fetched or written. Everything already synced stays exactly as it is.
async function getSyncSwitch() {
  const [rows] = await pool.query(`
    SELECT s.sync_enabled, s.updated_at, u.full_name AS updated_by_name
    FROM manageengine_sync_settings s
    LEFT JOIN users u ON u.id = s.updated_by
    WHERE s.id = 1
  `);
  const row = rows[0];
  if (!row) return { on: true, updatedAt: null, updatedByName: null };
  return { on: !!row.sync_enabled, updatedAt: row.updated_at, updatedByName: row.updated_by_name || null };
}

async function setSyncSwitch(on, userId = null) {
  await pool.execute(`
    INSERT INTO manageengine_sync_settings (id, sync_enabled, updated_by) VALUES (1, ?, ?)
    ON DUPLICATE KEY UPDATE sync_enabled = VALUES(sync_enabled), updated_by = VALUES(updated_by)
  `, [on ? 1 : 0, userId]);
  return getSyncSwitch();
}

const SWITCHED_OFF_MESSAGE = 'ManageEngine sync is switched off by an admin';

async function executeSync(triggeredBy = 'schedule', { maxPages } = {}) {
  if (!(await getSyncSwitch()).on) return { skipped: true, paused: true, message: SWITCHED_OFF_MESSAGE };
  const config = { ...getConfig(), ...(maxPages ? { maxPages } : {}) };
  const missing = missingConfig(config);
  if (!config.enabled && (triggeredBy === 'schedule' || triggeredBy === 'deep-schedule')) {
    return { skipped: true, message: 'ManageEngine automatic sync is disabled' };
  }
  if (missing.length) throw new Error(`ManageEngine sync is not configured: missing ${missing.join(', ')}`);

  const runId = await beginRun(triggeredBy);
  const counts = { localSrs: 0, scanned: 0, matched: 0, updated: 0, created: 0, unchanged: 0, missing: 0, errorCount: 0, heldClosed: 0 };
  try {
    const [localRows] = await pool.query(`
      SELECT id, sr_number, status, scope, assigned_to, type,
             creation_date, created_by_name, closed_date, manageengine_status,
             manageengine_pending_party, manageengine_created_at, manageengine_closed_at,
             EXISTS (
               SELECT 1 FROM sr_history h
               WHERE h.sr_id = srs.id AND h.field_changed = 'status' AND h.new_value = 'Closed'
                 AND h.changed_by IS NOT NULL AND h.is_deleted = 0
                 AND h.changed_at > NOW() - INTERVAL ? HOUR
             ) AS manual_close_hold
      FROM srs
      WHERE category = 'SR' AND is_deleted = 0
    `, [MANUAL_CLOSE_HOLD_HOURS]);
    counts.localSrs = localRows.length;

    const remoteResult = await fetchMatchingRequests(config, localRows.map(row => row.sr_number));
    counts.scanned = remoteResult.scanned;
    counts.matched = localRows.filter(row => remoteResult.matches.has(String(row.sr_number).trim())).length;
    counts.missing = localRows.length - counts.matched;

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      for (const local of localRows) {
        const remote = remoteResult.matches.get(String(local.sr_number).trim());
        if (!remote) continue;
        const { changed, held } = await applyRequestUpdate(conn, local, remote, config);
        if (held) counts.heldClosed++;
        if (changed) counts.updated++;
        else counts.unchanged++;
      }
      await conn.commit();
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }

    const status = counts.missing > 0 ? 'partial' : 'success';
    const notes = [];
    if (counts.missing > 0) notes.push(`${counts.missing} local SR(s) were not present in the scanned ManageEngine request list and were left unchanged`);
    if (counts.heldClosed > 0) notes.push(`${counts.heldClosed} SR(s) closed here but still open in ManageEngine were kept closed (${MANUAL_CLOSE_HOLD_HOURS}h hold)`);
    const message = notes.length ? notes.join('; ') : null;
    await finishRun(runId, status, counts, message);
    return { runId, status, ...counts, message };
  } catch (error) {
    counts.errorCount++;
    await finishRun(runId, 'failed', counts, error.message.slice(0, 2000));
    throw error;
  }
}

async function runManageEngineSync(triggeredBy = 'schedule', options = {}) {
  if (activeRun) return { alreadyRunning: true, ...(await activeRun) };
  activeRun = executeSync(triggeredBy, options);
  try {
    return await activeRun;
  } finally {
    activeRun = null;
  }
}

async function getSyncStatus() {
  const config = getConfig();
  const [rows] = await pool.query('SELECT * FROM manageengine_sync_runs ORDER BY id DESC LIMIT 1');
  const sw = await getSyncSwitch();
  return {
    switch_on: sw.on,
    switch_updated_at: sw.updatedAt,
    switch_updated_by: sw.updatedByName,
    enabled: config.enabled,
    configured: missingConfig(config).length === 0,
    missing_configuration: missingConfig(config),
    interval_minutes: config.intervalMinutes,
    running: !!activeRun,
    portal: config.portal || null,
    last_run: rows[0] || null,
  };
}

function initManageEngineScheduler() {
  const config = getConfig();
  if (cronTask) { cronTask.stop(); cronTask = null; }
  if (deepSyncCronTask) { deepSyncCronTask.stop(); deepSyncCronTask = null; }
  if (!config.enabled) {
    console.log('ManageEngine automatic sync disabled');
    return;
  }
  const missing = missingConfig(config);
  if (missing.length) {
    console.warn(`ManageEngine automatic sync not scheduled; missing ${missing.join(', ')}`);
    return;
  }

  cronTask = cron.schedule(`*/${config.intervalMinutes} * * * *`, () => {
    runManageEngineSync('schedule').catch(error => console.error('Scheduled ManageEngine sync failed:', error.message));
  });
  console.log(`ManageEngine sync scheduled every ${config.intervalMinutes} minutes`);

  // Separate once-daily deep pass (see deepSyncMaxPages/deepSyncCronPattern in getConfig) that
  // scans far deeper than the regular 30-minute sync, to pick up local SRs old enough to have
  // scrolled past the regular scan window. The activeRun guard in runManageEngineSync means this
  // simply waits its turn if a regular sync happens to be in flight at the same moment, rather
  // than running two syncs concurrently.
  if (config.deepSyncEnabled) {
    if (cron.validate(config.deepSyncCronPattern)) {
      deepSyncCronTask = cron.schedule(config.deepSyncCronPattern, () => {
        runManageEngineSync('deep-schedule', { maxPages: config.deepSyncMaxPages })
          .catch(error => console.error('Scheduled deep ManageEngine sync failed:', error.message));
      });
      console.log(`ManageEngine deep sync scheduled (cron "${config.deepSyncCronPattern}", up to ${config.deepSyncMaxPages} pages)`);
    } else {
      console.warn(`ManageEngine deep sync not scheduled; invalid MANAGEENGINE_DEEP_SYNC_CRON "${config.deepSyncCronPattern}"`);
    }
  }

  if (config.runOnStart) {
    setTimeout(() => {
      runManageEngineSync('startup').catch(error => console.error('Startup ManageEngine sync failed:', error.message));
    }, 5000);
  }
}

module.exports = {
  getConfig,
  getSyncStatus,
  getSyncSwitch,
  setSyncSwitch,
  SWITCHED_OFF_MESSAGE,
  initManageEngineScheduler,
  isClosedFamily,
  applyRequestUpdate,
  isManualCloseHeld,
  withoutClosedState,
  MANUAL_CLOSE_HOLD_HOURS,
  matchTrackedRequests,
  mapStatus,
  normalizeRequest,
  pendingPartyFor,
  runManageEngineSync,
  serviceDeskApiDomainFor,
};
