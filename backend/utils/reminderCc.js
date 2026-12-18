// Every SR reminder email (pending and workload, manual or scheduled) is copied to these two people.
const REMINDER_CC = ['ksbhoon@rdc.in', 'suresh.kumar@rdc.in'];

const emailsIn = value => String(value || '').toLowerCase().match(/[^\s,;<>"']+@[^\s,;<>"']+/g) || [];

// The CC list for one email: the fixed addresses, minus anyone already on the To line (so a person
// is never sent the same mail twice). Case-insensitive.
function reminderCc(to) {
  const already = new Set(emailsIn(to));
  return REMINDER_CC.filter(address => !already.has(address.toLowerCase()));
}

module.exports = { REMINDER_CC, reminderCc };
