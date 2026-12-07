export default function SportBackground() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="sport-doodles" width="420" height="420" patternUnits="userSpaceOnUse">
            <g
              fill="none"
              stroke="#065f46"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.08"
            >
              {/* football */}
              <g transform="translate(30 40) rotate(-12) scale(1.3)">
                <circle cx="24" cy="24" r="18" />
                <polygon points="24,15 32,21 29,31 19,31 16,21" />
                <path d="M24 15V6M32 21l9-3M29 31l6 8M19 31l-6 8M16 21l-9-3" />
              </g>
              {/* phone */}
              <g transform="translate(200 20) rotate(14) scale(1.2)">
                <rect x="12" y="4" width="24" height="40" rx="5" />
                <path d="M20 9h8" />
                <circle cx="24" cy="38" r="1.5" />
              </g>
              {/* trophy */}
              <g transform="translate(330 70) rotate(-8) scale(1.2)">
                <path d="M14 8h20v10a10 10 0 0 1-20 0z" />
                <path d="M14 12H8v3a6 6 0 0 0 6 6M34 12h6v3a6 6 0 0 1-6 6" />
                <path d="M24 28v8M16 42h16M19 36h10" />
              </g>
              {/* boot */}
              <g transform="translate(120 150) rotate(8) scale(1.3)">
                <path d="M10 8h12v14c0 4 4 6 10 8l8 3v7H10z" />
                <path d="M14 44v-3M22 44v-3M30 44v-3M38 44v-3" />
              </g>
              {/* whistle */}
              <g transform="translate(300 190) rotate(-18) scale(1.2)">
                <circle cx="18" cy="30" r="10" />
                <path d="M27 24h15v8H29" />
                <circle cx="18" cy="30" r="2.5" />
              </g>
              {/* corner flag */}
              <g transform="translate(20 230) rotate(6) scale(1.2)">
                <path d="M14 6v38" />
                <path d="M14 6l22 7-22 8" />
              </g>
              {/* cards */}
              <g transform="translate(150 320) rotate(-14) scale(1.2)">
                <rect x="12" y="6" width="20" height="30" rx="3" />
                <rect x="24" y="12" width="20" height="30" rx="3" />
              </g>
              {/* phone with ball */}
              <g transform="translate(290 330) rotate(10) scale(1.1)">
                <rect x="8" y="4" width="32" height="40" rx="6" />
                <circle cx="24" cy="22" r="8" />
                <path d="M24 14v-0M18 22h12M24 14v16" />
              </g>
              {/* jersey */}
              <g transform="translate(40 340) rotate(-6) scale(1.2)">
                <path d="M16 6l-12 8 6 8 6-3v22h24V19l6 3 6-8-12-8c-2 5-6 7-12 7S18 11 16 6z" />
              </g>
            </g>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#sport-doodles)" />
      </svg>
    </div>
  );
}
