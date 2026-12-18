// A backup tape whose reels turn while a backup is running. The label shows the real last backup.
function Reel({ cx }) {
  return (
    <g className="reel">
      <circle cx={cx} cy="78" r="23" fill="#f4fff6" />
      <circle cx={cx} cy="78" r="8" fill="#0b2411" />
      {[0, 60, 120, 180, 240, 300].map(angle => (
        <rect key={angle} x={cx - 3} y="58" width="6" height="11" rx="2" fill="#0b2411" transform={`rotate(${angle} ${cx} 78)`} />
      ))}
    </g>
  );
}

export default function TapeReels({ running, title, detail }) {
  return (
    <svg className={`tape ${running ? 'is-running' : ''}`} viewBox="0 0 260 122" role="img" aria-label={`${title}. ${detail}`}>
      <rect x="2" y="2" width="256" height="118" rx="14" fill="#12361b" />
      <rect x="16" y="11" width="228" height="34" rx="6" fill="#fffef9" />
      <text x="28" y="26" fontSize="11" fontWeight="700" fill="#0b2411">{title}</text>
      <text x="28" y="39" fontSize="9.5" fill="#5d6b60">{detail}</text>
      <rect x="44" y="52" width="172" height="52" rx="26" fill="#06160a" />
      <path className="ribbon" d="M70 101 H190" stroke="#8b5a2b" strokeWidth="3" fill="none" />
      <Reel cx={72} />
      <Reel cx={188} />
      <rect x="108" y="66" width="44" height="24" rx="4" fill="#17401f" />
      <circle cx="130" cy="78" r="4" fill={running ? '#ffc53d' : '#3dff66'} />
    </svg>
  );
}
