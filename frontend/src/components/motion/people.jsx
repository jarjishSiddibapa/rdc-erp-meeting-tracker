import { useCallback, useEffect, useState } from 'react';
import { statsAPI } from '../../services/api';

// Rich rows for the "Pending With" pickers: who the person is and how much is already on them,
// taken from the same figures as the Dashboard's workload table.
export function usePersonOptionRender(open) {
  const [load, setLoad] = useState(null);

  useEffect(() => {
    if (!open) return undefined;
    let current = true;
    statsAPI.dashboard()
      .then(res => {
        if (!current) return;
        const people = res.data?.sr?.by_pending_with || [];
        setLoad({
          byName: new Map(people.map(p => [p.name.toLowerCase(), p])),
          max: Math.max(1, ...people.filter(p => p.name !== '(Unassigned)').map(p => p.pending_now)),
        });
      })
      .catch(() => {});
    return () => { current = false; };
  }, [open]);

  return useCallback((option) => {
    const name = String(option.value ?? option.data?.value ?? '');
    if (!load) return name;
    const person = load.byName.get(name.toLowerCase());
    const pending = person?.pending_now || 0;
    const overdue = person?.overdue || 0;
    const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
    return (
      <div className="person-option">
        <b aria-hidden="true">{initials || '?'}</b>
        <div className="who">
          <span>{name}</span>
          <small>
            {pending === 0 ? 'No pending SRs' : `${pending} pending SR${pending === 1 ? '' : 's'}`}
            {overdue > 0 && <> · <em>{overdue} overdue</em></>}
          </small>
        </div>
        <div className="load" aria-hidden="true"><i style={{ width: `${Math.round((pending / load.max) * 100)}%` }} /></div>
      </div>
    );
  }, [load]);
}
