import React, { useState } from 'react';

export const AtmosphericBackdrop: React.FC = () => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className="pointer-events-none select-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Upper Sculptural Obsidian & Brushed Titanium Texture */}
      <div className="relative w-full h-[780px] sm:h-[860px] bg-gradient-to-br from-[#0B0F17] via-[#05070A] to-[#07110D]">
        {!imgFailed && (
          <img
            src="/src/assets/images/obsidian_silk_backdrop_1796640395594.jpg"
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center opacity-[0.44] saturate-[1.08]"
          />
        )}

        {/* Measured Contrast Scrims for >10:1 Typography Readability */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#05070A]/88 via-[#05070A]/52 to-[#05070A]/38" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#05070A]/45 via-transparent to-[#05070A]" />
      </div>

      {/* Ambient Champagne & Emerald Radial Lighting Fields */}
      <div
        className="absolute -top-24 right-[-8%] w-[760px] h-[620px] rounded-full blur-3xl opacity-75"
        style={{
          background:
            'radial-gradient(circle, rgba(16, 185, 129, 0.095) 0%, rgba(16, 185, 129, 0.025) 45%, transparent 72%)',
        }}
      />
      <div
        className="absolute top-12 left-[-10%] w-[640px] h-[520px] rounded-full blur-3xl opacity-75"
        style={{
          background:
            'radial-gradient(circle, rgba(226, 201, 143, 0.075) 0%, rgba(226, 201, 143, 0.02) 48%, transparent 72%)',
        }}
      />

      {/* Precision Private-Bank Guilloché & Orbital Rings Overlay */}
      <svg
        viewBox="0 0 1440 900"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMin slice"
        className="absolute top-0 left-0 w-full h-[900px] opacity-80"
      >
        <defs>
          <radialGradient id="ringFadeGold" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#E2C98F" stopOpacity="0.18" />
            <stop offset="65%" stopColor="#E2C98F" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#E2C98F" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ringFadeEmerald" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.2" />
            <stop offset="70%" stopColor="#10B981" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="sweepGold" x1="0" y1="0" x2="1440" y2="900" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E2C98F" stopOpacity="0" />
            <stop offset="45%" stopColor="#E2C98F" stopOpacity="0.14" />
            <stop offset="75%" stopColor="#10B981" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Orbital concentric geometry centered behind terminal */}
        <circle cx="1040" cy="310" r="420" stroke="url(#ringFadeEmerald)" strokeWidth="1" />
        <circle cx="1040" cy="310" r="315" stroke="url(#ringFadeGold)" strokeWidth="0.9" strokeDasharray="3 7" />
        <circle cx="1040" cy="310" r="210" stroke="url(#ringFadeEmerald)" strokeWidth="0.8" />

        {/* Architectural sweeping meridian curves */}
        <path
          d="M -120 640 C 310 510, 680 180, 1560 95"
          stroke="url(#sweepGold)"
          strokeWidth="1.1"
        />
        <path
          d="M -80 715 C 370 570, 740 245, 1580 185"
          stroke="url(#sweepGold)"
          strokeWidth="0.75"
          strokeOpacity="0.65"
        />

        {/* Subtle dial precision ticks around upper-right arc */}
        <g stroke="#E2C98F" strokeOpacity="0.16" strokeWidth="1">
          <line x1="1040" y1="100" x2="1040" y2="112" />
          <line x1="1250" y1="310" x2="1238" y2="310" />
          <line x1="830" y1="310" x2="842" y2="310" />
          <line x1="1040" y1="520" x2="1040" y2="508" />
        </g>
      </svg>

      {/* Lower Section Ambient Glow for Mid/Bottom Showcase Continuity */}
      <div
        className="absolute top-[980px] left-1/2 -translate-x-1/2 w-[960px] h-[520px] rounded-full blur-3xl opacity-60"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(226, 201, 143, 0.045) 0%, rgba(16, 185, 129, 0.035) 45%, transparent 72%)',
        }}
      />
    </div>
  );
};
