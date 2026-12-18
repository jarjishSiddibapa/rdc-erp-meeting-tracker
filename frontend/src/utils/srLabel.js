// How a record is named in messages and titles. A project is known by its name (the number shown in the list is
// only a running serial that shifts as projects come and go); an SR by its ManageEngine number.
export function srLabel(sr) {
  if (!sr) return '';
  return sr.category === 'Digitization' ? (sr.project_name || `Project ${sr.id}`) : sr.sr_number;
}
