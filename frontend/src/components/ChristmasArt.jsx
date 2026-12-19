// Decorative only. CSS responds to the surrounding controls without handling their events.
export function Ornaments() {
  return (
    <svg aria-hidden="true" className="holiday-art holiday-ornaments" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 64" fill="none">
      <defs>
        <linearGradient id="holiday-red" x2="1" y2="1"><stop stopColor="#df5960"/><stop offset="1" stopColor="#952035"/></linearGradient>
        <linearGradient id="pine" x2="1" y2="1"><stop stopColor="#37977a"/><stop offset="1" stopColor="#104c40"/></linearGradient>
        <path id="spark" d="M0-7Q1-1 5 0Q1 1 0 7Q-1 1-5 0Q-1-1 0-7" fill="#ce9a40"/>
        <g id="cap" fill="#bd8935"><rect width="8" height="5" x="-4" y="-4" rx="1"/><circle cy="-5" r="1.7" fill="none" stroke="#bd8935"/></g>
      </defs>
      <g className="bauble" style={{ transformOrigin: '46px 0' }}>
        <path stroke="#c79649" d="M46 0v14"/>
        <use href="#cap" x="46" y="19"/>
        <circle cx="46" cy="29" r="11" fill="url(#pine)"/>
        <path stroke="#fff2ce" d="M36 25q10 6 20 0M36 32q10 6 20 0"/>
        <path stroke="#fff2ce" d="M36 29q10 6 20 0" strokeDasharray="1 3" strokeWidth="2"/>
      </g>
      <g className="bauble" style={{ transformOrigin: '90px 0' }}>
        <path stroke="#c79649" d="M90 0v24"/>
        <use href="#cap" x="90" y="29"/>
        <circle cx="90" cy="41" r="13" fill="url(#holiday-red)"/>
        <path stroke="#fff2ce" d="M90 33v16m-7-12 14 8m-14 0 14-8M87 35l3 3 3-3m-6 12 3-3 3 3"/>
      </g>
      <g className="bauble" style={{ transformOrigin: '134px 0' }}>
        <path stroke="#c79649" d="M134 0v10"/>
        <use href="#cap" x="134" y="15"/>
        <circle cx="134" cy="24" r="10" fill="#dfa849"/>
        <ellipse stroke="#fff2ce" cx="134" cy="24" rx="5" ry="9"/>
        <path stroke="#fff2ce" d="M134 15v18"/>
      </g>
      <use href="#spark" x="16" y="17"/><use href="#spark" x="69" y="39"/><use href="#spark" x="114" y="17"/><use href="#spark" x="161" y="34"/>
      <path stroke="#be3348" strokeWidth="3" strokeLinecap="round" d="M27 38h0M63 15h0M119 42h0M152 11h0"/>
    </svg>
  );
}

export function WinterScene() {
  return (
    <svg className="holiday-art winter-scene" aria-hidden="true" preserveAspectRatio="xMidYMax meet" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 104">
      <defs>
        <path id="fir" d="M0 0l9 18H5l9 15H9l11 17h-40l11-17h-5l9-15h-4Z"/>
      </defs>
      <path fill="#edf5ef" d="M0 55Q57 34 124 70T220 42V104H0Z"/>
      <g fill="#c4dbcd">
        <use href="#fir" x="15" y="28"/><use href="#fir" x="59" y="41"/><use href="#fir" x="208" y="20"/>
      </g>
      <path fill="#fafbf7" d="M0 68Q45 90 112 70T220 55V104H0Z"/>
      <g fill="#699e88">
        <use href="#fir" x="36" y="15"/><use href="#fir" x="186" y="25"/>
      </g>
      <g className="tree-lights">
        <circle cx="36" cy="26" r="2" fill="#ffde87"/>
        <circle cx="31" cy="40" r="2.4" fill="#bd3549"/>
        <circle cx="42" cy="47" r="2" fill="#ffde87"/>
        <circle cx="186" cy="38" r="2" fill="#ffde87"/>
        <circle cx="182" cy="49" r="2" fill="#bd3549"/>
        <circle cx="192" cy="55" r="2" fill="#ffde87"/>
      </g>
      <path className="tree-star" fill="#c59948" d="m36 4 2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1Z"/>
      <path fill="#deeee6" d="M0 91Q82 56 142 80T220 72V104H0Z"/>
      <path className="flurry" stroke="#b9d4c5" strokeWidth="3" strokeLinecap="round" d="M8 11h0M65 22h0M85 40h0M109 15h0M140 50h0M163 24h0M195 9h0"/>
    </svg>
  );
}
