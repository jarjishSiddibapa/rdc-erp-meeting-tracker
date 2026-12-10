// Shared by every Excel export so each workbook is built the same way: every column is as wide as its content
// (up to a cap) so nothing looks cut off on opening, a sheet with no rows still shows its headers, and a text
// longer than Excel allows in one cell is trimmed rather than corrupting the file.
import dayjs from 'dayjs';

const MAX_CELL_CHARS = 32000;
const MAX_COLUMN_WIDTH = 70;

const clampText = v => (typeof v === 'string' && v.length > MAX_CELL_CHARS ? `${v.slice(0, MAX_CELL_CHARS)}...` : v);

// Dates are written as real Excel dates (a serial number with a date format), not text, so they sort, filter and
// work in formulas. The serial is built from the same wall-clock day and time the app shows (dayjs in local time),
// so the cell reads exactly what the screen does. Day-first formats avoid the dd/mm vs mm/dd mix-up.
const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);
const DATE_FORMAT = 'dd-mmm-yyyy';
const DATE_TIME_FORMAT = 'dd-mmm-yyyy hh:mm AM/PM';
const MONTH_FORMAT = 'mmm yyyy';

class ExcelDate {
  constructor(serial, format, text) { this.serial = serial; this.format = format; this.text = text; }
  toString() { return this.text; }
}

function toExcelDate(value, withTime, format, textFormat) {
  if (value === null || value === undefined || value === '') return '';
  const d = dayjs(value);
  if (!d.isValid()) return String(value);
  const ms = Date.UTC(d.year(), d.month(), d.date(), withTime ? d.hour() : 0, withTime ? d.minute() : 0, withTime ? d.second() : 0);
  return new ExcelDate((ms - EXCEL_EPOCH_UTC) / 86400000, format, d.format(textFormat));
}

// A calendar date (time of day dropped).
export const excelDate = v => toExcelDate(v, false, DATE_FORMAT, 'DD-MMM-YYYY');
// A date and time.
export const excelDateTime = v => toExcelDate(v, true, DATE_TIME_FORMAT, 'DD-MMM-YYYY hh:mm A');
// A month key such as "2026-11", shown as "Nov 2026".
export const excelMonth = v => (v ? toExcelDate(`${v}-01`, false, MONTH_FORMAT, 'MMM YYYY') : '');
// A value that is a date only some of the time (e.g. a change-history old/new value): bare YYYY-MM-DD becomes a date.
export const excelDateIfDate = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? excelDate(v) : v);

export function columnWidths(headers, rows) {
  return headers.map(h => {
    let longest = String(h).length + 2;
    for (const r of rows) {
      const v = r[h];
      if (v === null || v === undefined) continue;
      const widest = Math.max(...String(v).split('\n').map(line => line.length));
      if (widest + 1 > longest) longest = widest + 1;
    }
    return { wch: Math.min(MAX_COLUMN_WIDTH, Math.max(10, longest)) };
  });
}

// `rows` are plain objects; `headers` fixes the column order (and keeps an empty sheet's header row).
export function rowsToSheet(XLSX, rows, headers = Object.keys(rows[0] || {})) {
  const clean = rows.map(r => {
    const out = {};
    for (const h of headers) out[h] = clampText(r[h] ?? '');
    return out;
  });
  const sheet = XLSX.utils.json_to_sheet(
    clean.map(r => Object.fromEntries(headers.map(h => [h, r[h] instanceof ExcelDate ? '' : r[h]]))),
    { header: headers },
  );
  clean.forEach((r, i) => headers.forEach((h, c) => {
    const v = r[h];
    if (v instanceof ExcelDate) sheet[XLSX.utils.encode_cell({ r: i + 1, c })] = { t: 'n', v: v.serial, z: v.format, w: v.text };
  }));
  sheet['!cols'] = columnWidths(headers, clean);
  return sheet;
}

// Excel sheet names: at most 31 characters and none of  \ / ? * [ ] :
export const sheetName = name => name.replace(/[\/?*[\]:]/g, ' ').slice(0, 31);
