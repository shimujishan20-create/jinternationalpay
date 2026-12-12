import { useEffect, useId, useState } from 'react';
import { motion } from 'motion/react';
import { isSafeImageUrl, type UsdtOffer } from '../types';

export function MuktaEmblem({
  size = 56,
  shape = 'circle',
  className = '',
  logoText = 'IEP',
  logoUrl = '',
  animated = false,
}: {
  size?: number;
  shape?: 'circle' | 'rounded';
  className?: string;
  logoText?: string;
  logoUrl?: string;
  animated?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const [imgFailed, setImgFailed] = useState(false);
  const safeUrl = isSafeImageUrl(logoUrl) ? logoUrl.trim() : '';

  useEffect(() => {
    setImgFailed(false);
  }, [safeUrl]);

  if (safeUrl && !imgFailed) {
    return (
      <img
        src={safeUrl}
        alt={logoText || 'Logo'}
        width={size}
        height={size}
        onError={() => setImgFailed(true)}
        referrerPolicy="no-referrer"
        className={`object-cover border-2 border-[#E8B84B] bg-[#04241E] ${
          shape === 'circle' ? 'rounded-full' : 'rounded-[22%]'
        } ${animated ? 'iep-soft-bob' : ''} ${className}`}
      />
    );
  }

  const label = (logoText.trim() || 'IEP').slice(0, 4).toUpperCase();
  const fontSize = label.length <= 2 ? 29 : label.length === 3 ? 24 : 19;
  const rx = shape === 'circle' ? 50 : 22;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`bg-${uid}`} x1="12" y1="8" x2="88" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0E4A3E" />
          <stop offset="52%" stopColor="#05241E" />
          <stop offset="100%" stopColor="#12211A" />
        </linearGradient>
        <linearGradient id={`gold-${uid}`} x1="18" y1="15" x2="82" y2="85" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF0B8" />
          <stop offset="45%" stopColor="#EBB742" />
          <stop offset="100%" stopColor="#A87014" />
        </linearGradient>
        <linearGradient id={`goldSoft-${uid}`} x1="25" y1="20" x2="75" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF5CC" />
          <stop offset="100%" stopColor="#D69722" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="96"
        height="96"
        rx={rx}
        fill={`url(#bg-${uid})`}
        stroke={`url(#gold-${uid})`}
        strokeWidth="2.5"
      />
      <g className={animated ? 'iep-spin-slow' : ''} style={{ transformOrigin: '50px 50px' }}>
        <circle
          cx="50"
          cy="50"
          r="38"
          stroke={`url(#gold-${uid})`}
          strokeOpacity="0.58"
          strokeWidth="1.4"
          strokeDasharray="3.5 4"
        />
      </g>
      <circle cx="50" cy="50" r="30" stroke={`url(#gold-${uid})`} strokeWidth="2" fill="#06211C" />
      <path d="M50 22L54.5 28.5H45.5L50 22Z" fill={`url(#goldSoft-${uid})`} />
      <text
        x="50"
        y="58"
        textAnchor="middle"
        fill={`url(#goldSoft-${uid})`}
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontSize={fontSize}
        fontWeight="800"
        letterSpacing="1.1"
      >
        {label}
      </text>
      <rect x="38" y="66" width="24" height="2.4" rx="1.2" fill={`url(#gold-${uid})`} />
    </svg>
  );
}

export function WalletOnboardingIllustration() {
  return (
    <svg viewBox="0 0 260 220" className="w-56 h-48 sm:w-64 sm:h-52 mx-auto overflow-visible" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="walletGlow" cx="50%" cy="52%" r="48%">
          <stop offset="0%" stopColor="#16B88F" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#16B88F" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="walletBody" x1="58" y1="64" x2="188" y2="164" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#129674" />
          <stop offset="100%" stopColor="#054C3B" />
        </linearGradient>
        <linearGradient id="walletOrbit" x1="34" y1="112" x2="226" y2="128" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8DE4CB" stopOpacity="0.35" />
          <stop offset="50%" stopColor="#26BA92" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#F5C963" stopOpacity="0.55" />
        </linearGradient>
        <linearGradient id="coinGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFE17D" />
          <stop offset="100%" stopColor="#E08910" />
        </linearGradient>
      </defs>
      <circle cx="130" cy="114" r="94" fill="url(#walletGlow)" />
      {/* Orbit ring */}
      <motion.ellipse
        cx="130"
        cy="118"
        rx="88"
        ry="46"
        transform="rotate(-10 130 118)"
        stroke="url(#walletOrbit)"
        strokeWidth="10"
        strokeLinecap="round"
        initial={{ pathLength: 0.2, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
      />
      {/* Synced breathing shadow */}
      <ellipse cx="128" cy="175" rx="64" ry="11" fill="#064A3D" className="iep-shadow-pulse" />

      {/* Gently bobbing wallet stack */}
      <g className="iep-soft-bob">
        <motion.rect
          x="76"
          y="62"
          width="92"
          height="32"
          rx="10"
          fill="#22BE95"
          animate={{ y: [62, 57, 62] }}
          transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
        />
        <rect x="64" y="76" width="122" height="84" rx="18" fill="url(#walletBody)" />
        <rect
          x="65.5"
          y="77.5"
          width="119"
          height="81"
          rx="16.5"
          stroke="#57E2BA"
          strokeOpacity="0.4"
          strokeWidth="1.5"
        />
        {/* Decorative card groove */}
        <rect x="80" y="96" width="38" height="6" rx="3" fill="#6EECC8" fillOpacity="0.45" />
        {/* Clasp */}
        <path
          d="M150 105H186C191.523 105 196 109.477 196 115V123C196 128.523 191.523 133 186 133H150C142.268 133 136 126.732 136 119C136 111.268 142.268 105 150 105Z"
          fill="#096B52"
        />
        <circle cx="152" cy="119" r="7.5" fill="url(#coinGold)" />
      </g>

      {/* Counter-floating gold coins */}
      <motion.g
        animate={{ y: [0, -10, 0], rotate: [-4, 5, -4] }}
        transition={{ duration: 3.1, repeat: Infinity, ease: 'easeInOut' }}
        style={{ transformOrigin: '68px 68px' }}
      >
        <g transform="translate(46 46)">
          <circle cx="22" cy="22" r="20" fill="url(#coinGold)" />
          <circle cx="22" cy="22" r="14" stroke="#FFF3C4" strokeWidth="2" strokeOpacity="0.75" />
          <text x="22" y="28" textAnchor="middle" fill="#FFFFFF" fontSize="18" fontWeight="800">
            $
          </text>
        </g>
      </motion.g>

      <motion.g
        animate={{ y: [0, 9, 0], rotate: [4, -5, 4] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut', delay: 0.3 }}
        style={{ transformOrigin: '196px 140px' }}
      >
        <g transform="translate(178 122)">
          <circle cx="18" cy="18" r="16" fill="url(#coinGold)" />
          <circle cx="18" cy="18" r="11" stroke="#FFF3C4" strokeWidth="1.8" strokeOpacity="0.75" />
          <text x="18" y="23" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="800">
            ₮
          </text>
        </g>
      </motion.g>
    </svg>
  );
}

export function ShieldOnboardingIllustration() {
  return (
    <svg viewBox="0 0 260 220" className="w-56 h-48 sm:w-64 sm:h-52 mx-auto overflow-visible" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="shieldGlow" cx="50%" cy="50%" r="48%">
          <stop offset="0%" stopColor="#16B88F" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#16B88F" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="shieldFill" x1="76" y1="42" x2="184" y2="176" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#17AA82" />
          <stop offset="55%" stopColor="#0B7459" />
          <stop offset="100%" stopColor="#044736" />
        </linearGradient>
        <linearGradient id="badgeGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFE47A" />
          <stop offset="100%" stopColor="#E18D10" />
        </linearGradient>
      </defs>
      <circle cx="130" cy="110" r="90" fill="url(#shieldGlow)" />
      <circle
        cx="130"
        cy="108"
        r="78"
        stroke="#0D7F62"
        strokeOpacity="0.18"
        strokeWidth="1.5"
        strokeDasharray="6 6"
        className="iep-spin-slow"
        style={{ transformOrigin: '130px 108px' }}
      />
      <ellipse cx="130" cy="184" rx="48" ry="10" fill="#064A3D" className="iep-shadow-pulse" />

      <g className="iep-soft-bob">
        <path
          d="M130 38L186 58V109C186 144.5 162.2 169.5 130 180C97.8 169.5 74 144.5 74 109V58L130 38Z"
          fill="url(#shieldFill)"
        />
        <path
          d="M130 43L181 61.3V109C181 141.4 159.4 164.4 130 174.4C100.6 164.4 79 141.4 79 109V61.3L130 43Z"
          stroke="#5CE6BF"
          strokeOpacity="0.4"
          strokeWidth="2"
        />
        <motion.path
          d="M104 111L121.5 128.5L157 93"
          stroke="#FFFFFF"
          strokeWidth="12"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.6, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
        />
      </g>

      <motion.g
        animate={{ y: [0, -8, 0], rotate: [0, 14, 0] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
        style={{ transformOrigin: '194px 56px' }}
      >
        <g transform="translate(174 36)">
          <circle cx="20" cy="20" r="18" fill="url(#badgeGold)" />
          <path d="M20 10L23.2 16.8L30 20L23.2 23.2L20 30L16.8 23.2L10 20L16.8 16.8L20 10Z" fill="#FFFFFF" />
        </g>
      </motion.g>

      <motion.g
        animate={{ y: [0, 8, 0], rotate: [0, -8, 0] }}
        transition={{ duration: 3.1, repeat: Infinity, ease: 'easeInOut', delay: 0.25 }}
        style={{ transformOrigin: '66px 152px' }}
      >
        <g transform="translate(48 134)">
          <circle cx="18" cy="18" r="16" fill="#0F8C6C" />
          <circle cx="18" cy="18" r="12" stroke="#99F0D8" strokeWidth="1.5" strokeOpacity="0.7" />
          <text x="18" y="23.5" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="800">
            ₮
          </text>
        </g>
      </motion.g>
    </svg>
  );
}

export function GlobeOnboardingIllustration() {
  return (
    <svg viewBox="0 0 260 220" className="w-56 h-48 sm:w-64 sm:h-52 mx-auto overflow-visible" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="globeGlow" cx="50%" cy="52%" r="48%">
          <stop offset="0%" stopColor="#16B88F" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#16B88F" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="globeFill" x1="72" y1="48" x2="184" y2="168" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#19AE86" />
          <stop offset="60%" stopColor="#0B7559" />
          <stop offset="100%" stopColor="#054836" />
        </linearGradient>
        <linearGradient id="arrowGold" x1="78" y1="154" x2="196" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E69214" />
          <stop offset="100%" stopColor="#FFE173" />
        </linearGradient>
      </defs>
      <circle cx="130" cy="112" r="92" fill="url(#globeGlow)" />
      <ellipse cx="130" cy="184" rx="54" ry="10" fill="#064A3D" className="iep-shadow-pulse" />

      <motion.text
        x="58"
        y="68"
        fill="#083B30"
        fontSize="22"
        fontWeight="800"
        animate={{ y: [68, 59, 68], opacity: [0.65, 1, 0.65] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
      >
        $
      </motion.text>

      <g className="iep-soft-bob">
        <circle cx="130" cy="112" r="62" fill="url(#globeFill)" />
        <ellipse cx="130" cy="112" rx="30" ry="62" stroke="#D7F7ED" strokeOpacity="0.55" strokeWidth="2.5" />
        <line x1="130" y1="50" x2="130" y2="174" stroke="#D7F7ED" strokeOpacity="0.45" strokeWidth="2" />
        <line x1="68" y1="112" x2="192" y2="112" stroke="#D7F7ED" strokeOpacity="0.55" strokeWidth="2.5" />
        <path d="M77 82C94 90 112 94 130 94C148 94 166 90 183 82" stroke="#D7F7ED" strokeOpacity="0.5" strokeWidth="2.2" />
        <path d="M77 142C94 134 112 130 130 130C148 130 166 134 183 142" stroke="#D7F7ED" strokeOpacity="0.5" strokeWidth="2.2" />

        <motion.path
          d="M84 152L122 110L142 126L189 72"
          stroke="url(#arrowGold)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        />
        <motion.path
          d="M167 70H192V95"
          stroke="url(#arrowGold)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.5 }}
        />
      </g>
    </svg>
  );
}

export function ExchangeBadge({ provider }: { provider: UsdtOffer['provider'] | string }) {
  if (provider === 'OKX') {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0D1A17] shadow-xs">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="6" height="6" rx="1" fill="#FFFFFF" />
          <rect x="15" y="3" width="6" height="6" rx="1" fill="#FFFFFF" />
          <rect x="9" y="9" width="6" height="6" rx="1" fill="#22C59B" />
          <rect x="3" y="15" width="6" height="6" rx="1" fill="#FFFFFF" />
          <rect x="15" y="15" width="6" height="6" rx="1" fill="#FFFFFF" />
        </svg>
      </div>
    );
  }
  if (provider === 'Bybit') {
    return (
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#11191D] shadow-xs">
        <span className="font-display text-xs font-extrabold tracking-tight text-white">
          B<span className="text-[#F5B73B]">Y</span>
        </span>
      </div>
    );
  }
  return (
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#121619] shadow-xs">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 4L7.2 8.8L9 10.6L12 7.6L15 10.6L16.8 8.8L12 4Z" fill="#F3BA2F" />
        <path d="M12 20L7.2 15.2L9 13.4L12 16.4L15 13.4L16.8 15.2L12 20Z" fill="#F3BA2F" />
        <path d="M4 12L5.8 10.2L7.6 12L5.8 13.8L4 12Z" fill="#F3BA2F" />
        <path d="M16.4 12L18.2 10.2L20 12L18.2 13.8L16.4 12Z" fill="#F3BA2F" />
        <path d="M12 9.9L14.1 12L12 14.1L9.9 12L12 9.9Z" fill="#F3BA2F" />
      </svg>
    </div>
  );
}

export function TetherBadge({ size = 40 }: { size?: number }) {
  return (
    <div
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#12A37D] to-[#075F48] text-white font-display font-bold text-lg shadow-xs"
      aria-hidden="true"
    >
      ₮
    </div>
  );
}

export function ChannelMiniIcon({ name }: { name: string }) {
  const lower = name.toLowerCase();
  if (lower.includes('binance')) {
    return (
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#121619]">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M12 4L7.2 8.8L9 10.6L12 7.6L15 10.6L16.8 8.8L12 4Z" fill="#F3BA2F" />
          <path d="M12 20L7.2 15.2L9 13.4L12 16.4L15 13.4L16.8 15.2L12 20Z" fill="#F3BA2F" />
          <path d="M4 12L5.8 10.2L7.6 12L5.8 13.8L4 12Z" fill="#F3BA2F" />
          <path d="M16.4 12L18.2 10.2L20 12L18.2 13.8L16.4 12Z" fill="#F3BA2F" />
          <path d="M12 9.9L14.1 12L12 14.1L9.9 12L12 9.9Z" fill="#F3BA2F" />
        </svg>
      </span>
    );
  }
  if (
    lower.includes('usdt') ||
    lower.includes('trc') ||
    lower.includes('bep') ||
    lower.includes('erc')
  ) {
    return <TetherBadge size={28} />;
  }
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#E3F2EC] text-[#0B6B53]">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
        <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
      </svg>
    </span>
  );
}

