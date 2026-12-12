/**
 * Lightweight, compositor-only 2D animated vector atmosphere layers.
 * Strictly pointer-events-none and aria-hidden; paused automatically under prefers-reduced-motion.
 */

export function AmbientBackdrop2D() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Layered Aurora Jade + Champagne Pearl radial depth blobs */}
      <div className="iep-drift-a absolute -top-28 -left-24 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(16,158,125,0.20)_0%,rgba(16,158,125,0)_70%)]" />
      <div className="iep-drift-b absolute top-[18%] -right-28 h-[460px] w-[460px] rounded-full bg-[radial-gradient(circle,rgba(232,184,75,0.22)_0%,rgba(232,184,75,0)_70%)]" />
      <div className="iep-drift-c absolute -bottom-32 left-[28%] h-[440px] w-[440px] rounded-full bg-[radial-gradient(circle,rgba(11,107,83,0.16)_0%,rgba(11,107,83,0)_72%)]" />

      {/* Crisp subtle 2D vector field */}
      <svg
        className="absolute inset-0 h-full w-full opacity-80"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <defs>
          <pattern id="iepDotGrid" width="44" height="44" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.25" fill="#0B5D4B" fillOpacity="0.09" />
          </pattern>
        </defs>
        <rect width="1440" height="900" fill="url(#iepDotGrid)" />

        {/* Large slow-spinning orbital ring top-right */}
        <g className="iep-spin-slow" style={{ transformOrigin: '1240px 170px' }}>
          <circle
            cx="1240"
            cy="170"
            r="152"
            stroke="#0B6B53"
            strokeOpacity="0.11"
            strokeWidth="1.5"
            strokeDasharray="10 10"
          />
          <circle
            cx="1240"
            cy="170"
            r="112"
            stroke="#C99220"
            strokeOpacity="0.14"
            strokeWidth="1.2"
          />
          <circle cx="1392" cy="170" r="5" fill="#D99B2B" fillOpacity="0.32" />
        </g>

        {/* Soft bottom-left spinning geometric ring */}
        <g className="iep-spin-rev" style={{ transformOrigin: '170px 760px' }}>
          <circle
            cx="170"
            cy="760"
            r="138"
            stroke="#0D7A5F"
            strokeOpacity="0.10"
            strokeWidth="1.5"
            strokeDasharray="6 10"
          />
          <rect
            x="114"
            y="704"
            width="112"
            height="112"
            rx="24"
            transform="rotate(24 170 760)"
            stroke="#C99220"
            strokeOpacity="0.11"
            strokeWidth="1.3"
          />
        </g>

        {/* Floating 2D coin emblems */}
        <g className="iep-float-a">
          <g transform="translate(1080 650)" opacity="0.16">
            <circle cx="28" cy="28" r="26" fill="#E5A728" />
            <circle cx="28" cy="28" r="19" stroke="#FFFFFF" strokeWidth="2" />
            <text
              x="28"
              y="35"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontSize="21"
              fontWeight="800"
            >
              ₮
            </text>
          </g>
        </g>

        <g className="iep-float-b">
          <g transform="translate(360 120)" opacity="0.15">
            <circle cx="22" cy="22" r="20" fill="#0D8065" />
            <circle cx="22" cy="22" r="14" stroke="#FDE08D" strokeWidth="1.8" />
            <text
              x="22"
              y="28"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontSize="17"
              fontWeight="800"
            >
              $
            </text>
          </g>
        </g>

        {/* Floating 2D diamonds */}
        <g className="iep-float-b">
          <rect
            x="760"
            y="88"
            width="18"
            height="18"
            rx="4"
            transform="rotate(45 769 97)"
            fill="#D99B2B"
            fillOpacity="0.16"
          />
        </g>
        <g className="iep-float-a">
          <rect
            x="920"
            y="430"
            width="14"
            height="14"
            rx="3.5"
            transform="rotate(45 927 437)"
            fill="#0D8065"
            fillOpacity="0.14"
          />
        </g>

        {/* Flowing horizon ribbons */}
        <path
          className="iep-wave"
          d="M-80 690C180 610 420 770 720 685C1020 600 1260 735 1540 655"
          stroke="#0D7A5F"
          strokeOpacity="0.09"
          strokeWidth="2"
        />
        <path
          className="iep-wave-slow"
          d="M-80 730C200 660 440 805 740 720C1040 635 1260 770 1540 695"
          stroke="#C99220"
          strokeOpacity="0.09"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}

/**
 * Animated 2D geometric wave + orbiting accent pattern inside dark emerald hero/wallet surfaces.
 */
export function HeroPattern2D({ dense = false }: { dense?: boolean }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="iep-drift-a absolute -right-14 -top-16 h-52 w-52 rounded-full bg-[#2AD1A3]/22 blur-2xl" />
      <div className="iep-drift-b absolute -left-16 -bottom-20 h-48 w-48 rounded-full bg-[#F2C14E]/18 blur-2xl" />
      <span className="iep-sheen-layer" />
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 600 260"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <g className="iep-spin-slow" style={{ transformOrigin: '515px 128px' }}>
          <circle
            cx="515"
            cy="128"
            r="96"
            stroke="#FDE08D"
            strokeOpacity="0.18"
            strokeWidth="1.4"
            strokeDasharray="6 8"
          />
          <circle
            cx="515"
            cy="128"
            r="68"
            stroke="#7FF0CE"
            strokeOpacity="0.16"
            strokeWidth="1"
          />
          <circle cx="611" cy="128" r="3.5" fill="#FDE08D" fillOpacity="0.55" />
        </g>

        <path
          className="iep-wave"
          d="M-40 218C90 176 205 248 340 208C465 170 545 224 660 186"
          stroke="#89F3D3"
          strokeOpacity="0.16"
          strokeWidth="1.6"
        />
        <path
          className="iep-wave-slow"
          d="M-40 238C105 198 220 262 355 224C480 188 555 238 660 206"
          stroke="#FDE08D"
          strokeOpacity="0.14"
          strokeWidth="1.2"
        />

        {dense && (
          <>
            <g className="iep-float-a">
              <circle cx="88" cy="48" r="14" stroke="#FDE08D" strokeOpacity="0.22" strokeWidth="1.4" />
              <text
                x="88"
                y="53"
                textAnchor="middle"
                fill="#FDE08D"
                fillOpacity="0.34"
                fontSize="12"
                fontWeight="800"
              >
                $
              </text>
            </g>
            <g className="iep-float-b">
              <circle cx="385" cy="44" r="12" stroke="#7FF0CE" strokeOpacity="0.24" strokeWidth="1.3" />
              <text
                x="385"
                y="48.5"
                textAnchor="middle"
                fill="#7FF0CE"
                fillOpacity="0.34"
                fontSize="11"
                fontWeight="800"
              >
                ₮
              </text>
            </g>
            <rect
              x="292"
              y="196"
              width="10"
              height="10"
              rx="2.5"
              transform="rotate(45 297 201)"
              fill="#FDE08D"
              fillOpacity="0.24"
              className="iep-float-a"
            />
          </>
        )}
      </svg>
    </div>
  );
}
