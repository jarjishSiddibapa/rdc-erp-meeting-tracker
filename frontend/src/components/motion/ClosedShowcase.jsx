import { useEffect, useRef, useState } from 'react';
import { Modal, Button, Space } from 'antd';
import dayjs from 'dayjs';
import { useAuth } from '../../context/AuthContext';
import { srAPI } from '../../services/api';
import { DecodeText, InkStamp } from './basics';
import { srFacts } from './srFacts';
import { showClosedListener } from './showClosed';
import { srLabel } from '../../utils/srLabel';

const SHOW_MS = 4000;

// The moment an SR or project is closed: its ticket comes up and a CLOSED stamp lands on it.
// Mounted once in the shell, so it shows whichever screen the close was done from.
export default function ClosedShowcase() {
  const { user } = useAuth();
  const [sr, setSR] = useState(null);
  const [open, setOpen] = useState(false);
  const timer = useRef(null);

  const hold = () => clearTimeout(timer.current);
  const countDown = () => { hold(); timer.current = setTimeout(() => setOpen(false), SHOW_MS); };

  useEffect(() => showClosedListener(async id => {
    try {
      const res = await srAPI.get(id);
      if (res.data.status !== 'Closed') return; // the close did not go through
      setSR(res.data);
      setOpen(true);
      countDown();
    } catch { /* the close itself already reported success or failure */ }
  }), []);

  useEffect(() => hold, []);

  function moveFoil(e) {
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--foil', `${Math.round(((e.clientX - box.left) / box.width) * 100)}%`);
  }

  if (!sr) return null;
  const facts = srFacts(sr);
  const rows = [
    ['Raised', facts.raised ? dayjs(facts.raised).format('DD-MMM-YYYY') : '-'],
    ['Closed on', facts.closed ? dayjs(facts.closed).format('DD-MMM-YYYY') : '-'],
    ['Took', facts.ageDays === null ? '-' : `${facts.ageDays} day${facts.ageDays === 1 ? '' : 's'}`],
    ['Closed by', user?.full_name || '-'],
  ];

  return (
    <Modal
      open={open}
      onCancel={() => { hold(); setOpen(false); }}
      title={`${srLabel(sr)} is closed`}
      footer={null}
      width={580}
      centered
      destroyOnHidden
    >
      <div onPointerEnter={hold} onPointerLeave={countDown} onFocus={hold}>
        <div className="sr-ticket closed-card" onPointerMove={moveFoil}>
          <div className="sr-ticket-stub">
            <span className="foil" aria-hidden="true" />
            <small>{facts.digitization ? 'Project' : 'Service request'}</small>
            <strong><DecodeText text={facts.digitization ? `#${sr.id}` : sr.sr_number} /></strong>
            <small>RDC ERP</small>
          </div>
          <div className="sr-ticket-body">
            <InkStamp label="Closed" color="#067a18" />
            <p className="sr-ticket-title">{facts.title || '-'}</p>
            <dl className="sr-ticket-facts">
              {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
          </div>
        </div>
        <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
          <Button type="primary" onClick={() => { hold(); setOpen(false); }}>Done</Button>
        </Space>
      </div>
    </Modal>
  );
}
