// Today (or any Date) as YYYY-MM-DD in the server's own time zone, the same day MySQL's CURDATE() gives.
// toISOString() is UTC, which in India is still the previous day until 5:30 AM.
function localDate(date = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

module.exports = { localDate };
