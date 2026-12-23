// Colour for "how long has this been waiting", shared by the SR list and the SR popup.
// Every shade reads at 4.5:1 or better on white; the number itself carries the meaning.
export const CLOSED_AGE_COLOR = '#6b7280';

export function ageColor(days) {
  if (days > 60) return '#cf1322'; // red
  if (days > 30) return '#ad4e00'; // orange
  if (days > 14) return '#874d00'; // amber
  return '#237804';                // green
}
