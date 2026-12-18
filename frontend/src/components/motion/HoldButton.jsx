import { useEffect, useRef, useState } from 'react';
import { Button, Tooltip } from 'antd';

// Press and hold to run a risky action: a stray click does nothing. Works with mouse, touch and
// keyboard (hold Space or Enter). `tone="safe"` fills green for reversible actions.
export default function HoldButton({
  onConfirm, holdMs = 1100, label, holdingLabel = 'Keep holding…', icon, hint, danger = true,
  tone = 'danger', disabled, className = '', ...props
}) {
  const [holding, setHolding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [nudged, setNudged] = useState(false);
  const timer = useRef(null);
  const nudgeTimer = useRef(null);
  const pressedAt = useRef(0);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
      clearTimeout(nudgeTimer.current);
    };
  }, []);

  function start() {
    if (disabled || busy || timer.current) return;
    pressedAt.current = Date.now();
    setHolding(true);
    timer.current = setTimeout(async () => {
      timer.current = null;
      setHolding(false);
      setBusy(true);
      try { await onConfirm?.(); } finally { if (alive.current) setBusy(false); }
    }, holdMs);
  }

  function stop() {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
    // A quick tap means the person expected a normal button: shake to say "hold it".
    if (Date.now() - pressedAt.current < 280) {
      setNudged(true);
      clearTimeout(nudgeTimer.current);
      nudgeTimer.current = setTimeout(() => setNudged(false), 340);
    }
  }

  const isKey = e => e.key === ' ' || e.key === 'Enter';
  const button = (
    <Button
      {...props}
      danger={danger}
      icon={icon}
      loading={busy}
      disabled={disabled}
      aria-label={props['aria-label'] || (label ? `${label} (press and hold)` : hint)}
      className={`hold-btn ${tone === 'safe' ? 'is-safe' : ''} ${holding ? 'is-holding' : ''} ${nudged ? 'is-nudged' : ''} ${className}`}
      style={{ '--hold-ms': `${holdMs}ms`, ...props.style }}
      onPointerDown={e => { if (e.button === 0) start(); }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={e => e.preventDefault()}
      onKeyDown={e => { if (isKey(e)) { e.preventDefault(); if (!e.repeat) start(); } }}
      onKeyUp={e => { if (isKey(e)) { e.preventDefault(); stop(); } }}
      onBlur={stop}
    >
      <span className="hold-fill" aria-hidden="true" />
      {label && <span>{holding ? holdingLabel : label}</span>}
    </Button>
  );

  return <Tooltip title={hint || 'Press and hold'}>{button}</Tooltip>;
}
