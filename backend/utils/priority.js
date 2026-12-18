// Priority of a Service Request: 1 (orange), 2 (yellow) or 3 (blue). Blank means not set.
// Entered by hand only - ManageEngine's own priority is never copied in.
const PRIORITY_VALUES = [1, 2, 3];

// `undefined` means "the caller did not send it" and is passed through so a partial update leaves it alone.
function normalizePriority(raw) {
  if (raw === undefined) return { valid: true, value: undefined };
  if (raw === null || String(raw).trim() === '') return { valid: true, value: null };
  const n = Number(String(raw).trim());
  return PRIORITY_VALUES.includes(n) ? { valid: true, value: n } : { valid: false, value: null };
}

module.exports = { PRIORITY_VALUES, normalizePriority };
