import { useCallback, useEffect, useRef, useState } from 'react';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// The RDC badge (same shape as the favicon) drawing itself - used wherever the app is loading.
export function TraceLoader({ size = 56 }) {
  return (
    <svg className="trace-loader" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect className="trace-fill" x="2" y="2" width="60" height="60" rx="14" />
      <rect className="trace-line" x="2" y="2" width="60" height="60" rx="14" pathLength="1" />
      <text x="32" y="40" textAnchor="middle">RDC</text>
    </svg>
  );
}

const GLYPHS = '0123456789ABCDEFGHJKLMNPRSTUVWXYZ';

// Reveals `text` left to right out of random characters whenever it changes.
export function DecodeText({ text, duration = 550 }) {
  const value = String(text ?? '');
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (reducedMotion()) { setShown(value); return undefined; }
    const started = performance.now();
    const timer = setInterval(() => {
      const done = Math.floor(((performance.now() - started) / duration) * value.length);
      if (done >= value.length) { clearInterval(timer); setShown(value); return; }
      setShown(value.split('').map((ch, i) => (
        i < done || !/[a-z0-9]/i.test(ch) ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]
      )).join(''));
    }, 45);
    return () => clearInterval(timer);
  }, [value, duration]);

  return <span className="decode-text" aria-label={value}>{shown}</span>;
}

// A scroll box whose edges fade only where there is more content above or below.
export function FadeScroll({ maxHeight, className = '', style, children }) {
  const ref = useRef(null);
  const [edges, setEdges] = useState({ above: false, below: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const above = el.scrollTop > 2;
    const below = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
    setEdges(prev => (prev.above === above && prev.below === below ? prev : { above, below }));
  }, []);

  useEffect(() => {
    measure();
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [measure, children]);

  return (
    <div
      ref={ref}
      onScroll={measure}
      className={`fade-scroll ${edges.above ? 'more-above' : ''} ${edges.below ? 'more-below' : ''} ${className}`}
      style={{ maxHeight, ...style }}
    >
      <div>{children}</div>
    </div>
  );
}

// A quick hand-drawn underline; change `key` on the parent to draw it again.
export function DrawnRule() {
  return (
    <svg className="drawn-rule" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
      <path pathLength="1" d="M2 5.5 C 18 2.5, 34 7, 52 4.5 S 82 2.5, 98 3.8" />
    </svg>
  );
}

export function InkStamp({ label, color }) {
  return <span className="ink-stamp" style={{ color }}>{label}</span>;
}
