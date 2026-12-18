import { Tooltip } from 'antd';

// Priority of a Service Request: 1 orange, 2 yellow, 3 blue. Blank means not set.
// `rule` is how soon an SR of that priority must be closed; `short` is the same in a few words.
export const PRIORITIES = [
  { value: 1, color: '#fa8c16', ink: '#fff', name: 'Orange', rule: 'must be closed within the same day', short: 'same day' },
  { value: 2, color: '#fadb14', ink: '#262626', name: 'Yellow', rule: 'must be closed within a week', short: '1 week' },
  { value: 3, color: '#1677ff', ink: '#fff', name: 'Blue', rule: 'must be closed within 2 weeks', short: '2 weeks' },
];

function circle(p, size) {
  return {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    width: size, height: size, borderRadius: '50%', background: p.color, color: p.ink,
    fontSize: size * 0.58, fontWeight: 700, lineHeight: 1,
  };
}

// Hovering the number says what the priority means.
export function PriorityBadge({ value, size = 22 }) {
  const p = PRIORITIES.find(x => x.value === Number(value));
  if (!p) return <span style={{ color: '#bfbfbf' }}>—</span>;
  const text = `${p.value} - ${p.name.toLowerCase()} (${p.rule})`;
  return (
    <Tooltip title={text}>
      <span aria-label={`Priority ${text}`} style={{ ...circle(p, size), cursor: 'help' }}>{p.value}</span>
    </Tooltip>
  );
}

// Options for an antd <Select>: the coloured number, its colour and how soon it must be closed.
export const PRIORITY_SELECT_OPTIONS = PRIORITIES.map(p => ({
  value: p.value,
  label: (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span style={circle(p, 18)}>{p.value}</span>
      {p.name} <span style={{ color: '#8c8c8c', fontSize: 12 }}>· {p.short}</span>
    </span>
  ),
}));
