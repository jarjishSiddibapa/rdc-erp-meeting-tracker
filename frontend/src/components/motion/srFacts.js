import dayjs from 'dayjs';

// One reading of a record for the closing card and the popup stamp, so they agree.
// Service Requests and Digitization Projects keep the title and due date in different columns.
export function srFacts(sr) {
  const digitization = sr.category === 'Digitization';
  const raised = sr.manageengine_created_at || sr.creation_date || sr.created_at || null;
  const closed = sr.status === 'Closed' ? (sr.manageengine_closed_at || sr.closed_date || null) : null;
  const due = (digitization ? sr.target_date : sr.expected_closure_date) || null;
  const end = closed ? dayjs(closed) : dayjs();
  const today = dayjs().startOf('day');
  return {
    digitization,
    title: digitization ? sr.project_name : sr.description,
    raised,
    closed,
    due,
    dueLabel: digitization ? 'Target date' : 'Expected closure',
    ageDays: raised && (sr.status !== 'Closed' || closed)
      ? Math.max(0, end.startOf('day').diff(dayjs(raised).startOf('day'), 'day'))
      : null,
    overdueDays: sr.status !== 'Closed' && due ? Math.max(0, today.diff(dayjs(due).startOf('day'), 'day')) : 0,
    pendingWith: String(sr.pending_with || '').split(',').map(s => s.trim()).filter(Boolean).join(', '),
  };
}
