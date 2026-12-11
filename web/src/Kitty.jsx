// Kitty, the mascot: a grey tabby hugging a spinning gold coin. Same drawing as the iPhone app, in SVG.
// Animations are CSS (see .kitty in styles.css) and stop when the device asks for reduced motion.
const C = {
  fur: "#A3A7AD", furDark: "#7D8289", belly: "#F3ECE2", pink: "#E8A3A1", ink: "#2B2B2E",
  gold: "#E3B341", goldDark: "#B98A1E", collar: "#3D5A73",
};

export default function Kitty({ size = 140, coins = true, label = "Kitty the cat, holding a gold coin" }) {
  return (
    <svg className="kitty" width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={label}>
      <ellipse cx="100" cy="186" rx="45" ry="6" fill="#000" opacity="0.08" />
      {coins && [30, 164, 176].map((x, i) => (
        <g key={i} className="kitty-float" style={{ animationDelay: `${-i * 0.95}s` }}>
          <circle cx={x} cy="80" r="7" fill={C.goldDark} />
          <circle cx={x} cy="80" r="5" fill={C.gold} />
        </g>
      ))}
      <g className="kitty-bob">
        <g className="kitty-tail">
          <path d="M136 160 C178 168 146 120 174 110" fill="none" stroke={C.fur} strokeWidth="13" strokeLinecap="round" />
          <circle cx="174" cy="110" r="7" fill={C.furDark} />
        </g>
        <ellipse cx="100" cy="142" rx="48" ry="42" fill={C.fur} />
        <ellipse cx="100" cy="148" rx="28" ry="30" fill={C.belly} />
        <ellipse cx="76" cy="178.5" rx="12" ry="6.5" fill={C.belly} />
        <ellipse cx="124" cy="178.5" rx="12" ry="6.5" fill={C.belly} />
        <polygon points="60,64 68,22 96,46" fill={C.fur} />
        <polygon points="140,64 132,22 104,46" fill={C.fur} />
        <polygon points="68,56 72,32 88,46" fill={C.pink} />
        <polygon points="132,56 128,32 112,46" fill={C.pink} />
        <ellipse cx="100" cy="75" rx="44" ry="39" fill={C.fur} />
        <path d="M100 41V53M90 43l2 9M110 43l-2 9" stroke={C.furDark} strokeWidth="3" strokeLinecap="round" />
        <path d="M58 72l10 2M142 72l-10 2" stroke={C.furDark} strokeWidth="2.5" strokeLinecap="round" />
        <ellipse cx="73" cy="86" rx="7" ry="4" fill={C.pink} opacity="0.45" />
        <ellipse cx="127" cy="86" rx="7" ry="4" fill={C.pink} opacity="0.45" />
        <ellipse cx="91.5" cy="87.5" rx="9.5" ry="7.5" fill={C.belly} />
        <ellipse cx="108.5" cy="87.5" rx="9.5" ry="7.5" fill={C.belly} />
        <g className="kitty-eyes">
          <ellipse cx="84" cy="70" rx="5.5" ry="7" fill={C.ink} />
          <ellipse cx="116" cy="70" rx="5.5" ry="7" fill={C.ink} />
          <circle cx="83.5" cy="67" r="2" fill="#fff" />
          <circle cx="115.5" cy="67" r="2" fill="#fff" />
        </g>
        <polygon points="95.5,80 104.5,80 100,85" fill={C.pink} />
        <path d="M100 85Q98 90 93 89M100 85Q102 90 107 89" fill="none" stroke={C.ink} strokeWidth="1.6" strokeLinecap="round" />
        <path d="M80 84L54 80M120 84L146 80M80 88L54 90M120 88L146 90" stroke={C.ink} strokeOpacity="0.45" strokeWidth="1.2" strokeLinecap="round" />
        <rect x="70" y="106" width="60" height="8" rx="4" fill={C.collar} />
        <g className="kitty-coin">
          <circle cx="100" cy="141" r="21" fill={C.goldDark} />
          <circle cx="100" cy="141" r="18" fill={C.gold} />
          <text x="100" y="149.5" textAnchor="middle" fontSize="24" fontWeight="900" fontFamily="ui-rounded, system-ui, sans-serif" fill={C.goldDark}>$</text>
        </g>
        <ellipse cx="82" cy="141.5" rx="10" ry="7.5" fill={C.fur} />
        <ellipse cx="118" cy="141.5" rx="10" ry="7.5" fill={C.fur} />
      </g>
    </svg>
  );
}
