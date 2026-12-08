import React, { useState } from 'react';
import obsidianSilkBackdrop from '../assets/images/obsidian_silk_backdrop_1796640395594.jpg';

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
            src={obsidianSilkBackdrop}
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
        className="absolute top-0 left-0 w-full h-[900px] opacity-90"
      >
        <defs>
          <radialGradient id="ringFadeGold" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#E2C98F" stopOpacity="0.22" />
            <stop offset="65%" stopColor="#E2C98F" stopOpacity="0.07" />
            <stop offset="100%" stopColor="#E2C98F" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="ringFadeEmerald" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.24" />
            <stop offset="70%" stopColor="#10B981" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="sweepGold" x1="0" y1="0" x2="1440" y2="900" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E2C98F" stopOpacity="0" />
            <stop offset="45%" stopColor="#E2C98F" stopOpacity="0.18" />
            <stop offset="75%" stopColor="#10B981" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="verticalBeam" x1="0" y1="0" x2="0" y2="900" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E2C98F" stopOpacity="0" />
            <stop offset="35%" stopColor="#E2C98F" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Orbital concentric geometry centered behind terminal */}
        <circle cx="1040" cy="310" r="460" stroke="url(#ringFadeEmerald)" strokeWidth="1" />
        <circle cx="1040" cy="310" r="350" stroke="url(#ringFadeGold)" strokeWidth="0.95" strokeDasharray="3 7" />
        <circle cx="1040" cy="310" r="235" stroke="url(#ringFadeEmerald)" strokeWidth="0.85" />
        <circle cx="1040" cy="310" r="130" stroke="url(#ringFadeGold)" strokeWidth="0.65" strokeOpacity="0.55" />

        {/* Architectural vertical & meridian lines */}
        <line x1="720" y1="0" x2="720" y2="860" stroke="url(#verticalBeam)" strokeWidth="0.75" />
        <path
          d="M -120 640 C 310 510, 680 180, 1560 95"
          stroke="url(#sweepGold)"
          strokeWidth="1.2"
        />
        <path
          d="M -80 715 C 370 570, 740 245, 1580 185"
          stroke="url(#sweepGold)"
          strokeWidth="0.8"
          strokeOpacity="0.7"
        />
        <path
          d="M -160 540 C 260 440, 650 110, 1480 35"
          stroke="url(#sweepGold)"
          strokeWidth="0.6"
          strokeOpacity="0.45"
        />

        {/* Subtle dial precision ticks around upper-right arc */}
        <g stroke="#E2C98F" strokeOpacity="0.22" strokeWidth="1">
          <line x1="1040" y1="75" x2="1040" y2="92" />
          <line x1="1275" y1="310" x2="1258" y2="310" />
          <line x1="805" y1="310" x2="822" y2="310" />
          <line x1="1040" y1="545" x2="1040" y2="528" />
        </g>
      </svg>

      {/* Lower Section Ambient Glow for Mid/Bottom Showcase Continuity */}
      <div
        className="absolute top-[920px] left-1/2 -translate-x-1/2 w-[1040px] h-[540px] rounded-full blur-3xl opacity-75"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(226, 201, 143, 0.055) 0%, rgba(16, 185, 129, 0.045) 45%, transparent 72%)',
        }}
      />
    </div>
  );
};
