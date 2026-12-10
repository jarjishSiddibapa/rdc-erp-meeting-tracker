import dayjs from 'dayjs';
import { rowsToSheet, sheetName } from './sheetTools';

// xlsx is large, so it is only fetched when someone actually clicks Export.
// `sheets` is [{ name, rows, headers? }] where rows are plain objects (keys become the header row).
export async function exportWorkbook(filenameBase, sheets) {
  const XLSX = await import('xlsx');
  const workbook = XLSX.utils.book_new();
  for (const { name, rows, headers } of sheets) {
    XLSX.utils.book_append_sheet(workbook, rowsToSheet(XLSX, rows, headers), sheetName(name));
  }
  XLSX.writeFile(workbook, `${filenameBase}_${dayjs().format('YYYY-MM-DD')}.xlsx`);
}
