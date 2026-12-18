import { useEffect, useRef, useState } from 'react';

const PULL = 14; // furthest the zone leans, in px

// Wraps an upload box: it wakes up as soon as a file is dragged anywhere over the window, leans
// toward the pointer, and runs a scan line while the file is being read (`busy`).
export default function DropZone({ busy = false, style, children }) {
  const ref = useRef(null);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    let depth = 0;
    const hasFiles = e => Array.from(e.dataTransfer?.types || []).includes('Files');
    const lean = (x, y) => {
      ref.current?.style.setProperty('--pull-x', `${x}px`);
      ref.current?.style.setProperty('--pull-y', `${y}px`);
    };
    const release = () => { depth = 0; setArmed(false); lean(0, 0); };
    const enter = e => { if (!hasFiles(e)) return; depth += 1; setArmed(true); };
    const leave = e => { if (!hasFiles(e)) return; depth -= 1; if (depth <= 0) release(); };
    const over = e => {
      const el = ref.current;
      if (!el || !hasFiles(e)) return;
      const box = el.getBoundingClientRect();
      const dx = e.clientX - (box.left + box.width / 2);
      const dy = e.clientY - (box.top + box.height / 2);
      const distance = Math.hypot(dx, dy) || 1;
      const strength = Math.min(1, distance / 160) * PULL;
      lean((dx / distance) * strength, (dy / distance) * strength);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', release);
    window.addEventListener('dragend', release);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', release);
      window.removeEventListener('dragend', release);
    };
  }, []);

  return (
    <div ref={ref} className={`drop-zone ${armed ? 'is-armed' : ''}`} style={style}>
      {children}
      {busy && <div className="drop-scan" aria-hidden="true" />}
    </div>
  );
}
