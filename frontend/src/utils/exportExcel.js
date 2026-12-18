import * as XLSX from 'xlsx';
import dayjs from 'dayjs';
import { rowsToSheet, excelDate as fmtDate, excelDateTime as fmtDateTime, excelDateIfDate } from './sheetTools';

// Everything the record holds, not only what the table shows: dates the SR closed and pending-since, the
// ManageEngine copies of its status and timestamps, and who added / last changed it.
const AUDIT_COLUMNS = [
  { header: 'Added By', get: r => r.added_by_name || '' },
  { header: 'Added At', get: r => fmtDateTime(r.created_at) },
  { header: 'Last Updated By', get: r => r.updated_by_name || '' },
  { header: 'Last Updated At', get: r => fmtDateTime(r.updated_at) },
];

const COMMENT_COLUMNS = [
  { header: 'Last Comment', get: r => r.last_comment || '' },
  { header: 'Last Comment By', get: r => r.last_comment_by || '' },
  { header: 'Last Comment At', get: r => fmtDateTime(r.last_comment_at) },
];

const DIGITIZATION_COLUMNS = [
  // Numbered 1, 2, 3 ... in the order exported, like the list on screen; the ID is what identifies a project.
  { header: 'Sr No', get: (r, i) => i + 1 },
  { header: 'ID', get: r => r.id },
  { header: 'Project Name', get: r => r.project_name || '' },
  { header: 'Process Owner', get: r => r.process_owner || '' },
  { header: 'Pending With', get: r => r.pending_with || '' },
  { header: 'Status', get: r => r.status },
  { header: 'Creation Date', get: r => fmtDate(r.creation_date) },
  { header: 'Target Date', get: r => fmtDate(r.target_date) },
  { header: 'Closed Date', get: r => fmtDate(r.closed_date) },
  { header: 'Pending Since (Date)', get: r => fmtDate(r.pending_since_date) },
  { header: 'Pending Since (Days)', get: r => r.pending_since_days ?? '' },
  { header: 'Days Since Raised', get: r => r.days_since_raised ?? '' },
  ...COMMENT_COLUMNS,
  ...AUDIT_COLUMNS,
];

const SR_COLUMNS = [
  { header: 'Sr No', get: r => r.sr_number },
  { header: 'Description', get: r => r.description || '' },
  { header: 'Internal/External', get: r => r.scope || '' },
  { header: 'Type', get: r => r.type || '' },
  { header: 'Creation Date', get: r => fmtDate(r.creation_date) },
  { header: 'Status', get: r => r.status },
  { header: 'Priority', get: r => r.priority ?? '' },
  { header: 'Created By', get: r => r.created_by_name || '' },
  { header: 'Pending With', get: r => r.pending_with || '' },
  { header: 'Assigned To', get: r => r.assigned_to || '' },
  { header: 'Exp. Closure', get: r => fmtDate(r.expected_closure_date) },
  { header: 'Closed Date', get: r => fmtDate(r.closed_date) },
  { header: 'Pending Since (Date)', get: r => fmtDate(r.pending_since_date) },
  { header: 'Pending Since (Days)', get: r => r.pending_since_days ?? '' },
  { header: 'Days Since Raised', get: r => r.days_since_raised ?? '' },
  { header: 'ManageEngine Status', get: r => r.manageengine_status || '' },
  { header: 'ManageEngine Raised', get: r => fmtDateTime(r.manageengine_created_at) },
  { header: 'ManageEngine Closed', get: r => fmtDateTime(r.manageengine_closed_at) },
  { header: 'ManageEngine Last Synced', get: r => fmtDateTime(r.manageengine_last_synced_at) },
  ...COMMENT_COLUMNS,
  ...AUDIT_COLUMNS,
];

const label = field => field.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());

// `related` is { comments, history } for the whole category (see GET /srs/export/related); only the rows of the
// exported SRs are written, so the extra sheets always agree with the main one.
export function exportSRsToExcel(category, rows, related = { comments: [], history: [] }) {
  const columns = category === 'Digitization' ? DIGITIZATION_COLUMNS : SR_COLUMNS;
  const headers = columns.map(c => c.header);
  const data = rows.map((row, index) => {
    const out = {};
    columns.forEach(col => { out[col.header] = col.get(row, index); });
    return out;
  });

  const workbook = XLSX.utils.book_new();
  const sheetTitle = category === 'Digitization' ? 'Digitization Projects' : 'Service Requests';
  XLSX.utils.book_append_sheet(workbook, rowsToSheet(XLSX, data, headers), sheetTitle);

  const numberById = new Map(rows.map((r, i) => [r.id, category === 'Digitization' ? i + 1 : r.sr_number]));
  const comments = (related.comments || []).filter(c => numberById.has(c.sr_id)).map(c => ({
    'Sr No': numberById.get(c.sr_id), Comment: c.comment, 'Commented By': c.commented_by_name || '', 'Commented At': fmtDateTime(c.commented_at),
  }));
  XLSX.utils.book_append_sheet(workbook, rowsToSheet(XLSX, comments, ['Sr No', 'Comment', 'Commented By', 'Commented At']), 'All Comments');

  const history = (related.history || []).filter(h => numberById.has(h.sr_id)).map(h => ({
    'Sr No': numberById.get(h.sr_id), Field: label(h.field_changed), 'Old Value': excelDateIfDate(h.old_value ?? ''), 'New Value': excelDateIfDate(h.new_value ?? ''),
    'Changed By': h.changed_by_name || 'System', 'Changed At': fmtDateTime(h.changed_at),
  }));
  XLSX.utils.book_append_sheet(workbook, rowsToSheet(XLSX, history, ['Sr No', 'Field', 'Old Value', 'New Value', 'Changed By', 'Changed At']), 'Change History');

  const fileLabel = category === 'Digitization' ? 'Digitization_Projects' : 'Service_Requests';
  XLSX.writeFile(workbook, `${fileLabel}_${dayjs().format('YYYY-MM-DD')}.xlsx`);
}
