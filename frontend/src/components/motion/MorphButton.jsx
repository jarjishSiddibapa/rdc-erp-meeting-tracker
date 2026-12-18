import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from 'antd';
import { CheckOutlined } from '@ant-design/icons';
import BrandButton from '../ui/BrandButton';

// A button that grows or shrinks with its label: idle -> working -> done. `onRun` returns false
// (or throws) when the action did not succeed, so "done" is only ever shown after a real success.
export default function MorphButton({
  onRun, label, busyLabel = 'Working…', doneLabel = 'Done', icon, brand = false, disabled, ...props
}) {
  const [phase, setPhase] = useState('idle');
  const [width, setWidth] = useState();
  const [used, setUsed] = useState(false); // labels only slide in after the first press, not on page load
  const labelRef = useRef(null);
  const resetTimer = useRef(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; clearTimeout(resetTimer.current); };
  }, []);

  useLayoutEffect(() => {
    if (labelRef.current) setWidth(labelRef.current.offsetWidth);
  }, [phase, label, busyLabel, doneLabel]);

  async function handleClick() {
    if (phase === 'busy') return;
    clearTimeout(resetTimer.current);
    setPhase('busy');
    setUsed(true);
    let ok = false;
    try { ok = (await onRun?.()) !== false; } catch { ok = false; }
    if (!alive.current) return;
    setPhase(ok ? 'done' : 'idle');
    if (ok) resetTimer.current = setTimeout(() => setPhase('idle'), 1800);
  }

  const content = phase === 'busy'
    ? <><span className="morph-dots" aria-hidden="true"><i /><i /><i /></span>{busyLabel}</>
    : phase === 'done'
      ? <><CheckOutlined />{doneLabel}</>
      : <>{icon}{label}</>;

  const Component = brand ? BrandButton : Button;
  return (
    <Component
      {...props}
      className={`morph-btn ${props.className || ''}`}
      disabled={disabled}
      aria-busy={phase === 'busy'}
      onClick={handleClick}
    >
      <span className="morph-track" style={{ width }} aria-live="polite">
        <span ref={labelRef} key={phase} className={`morph-label ${used ? 'is-entering' : ''}`}>{content}</span>
      </span>
    </Component>
  );
}
