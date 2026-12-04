"use client";

import { useId, type CSSProperties } from "react";

export interface GlassStackLoaderProps {
  size?: number;
  fullscreen?: boolean;
  withFrame?: boolean;
  durationSec?: number;
  className?: string;
}

export function GlassStackLoader({
  size = 120,
  fullscreen = false,
  withFrame = true,
  durationSec = 1.85,
  className = "",
}: GlassStackLoaderProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");

  const scopeClass = `gsl-${uid}`;
  const frameGradId = `frame-bg-${uid}`;
  const frameGlowId = `frame-glow-${uid}`;
  const beamGradId = `beam-grad-${uid}`;
  const floorGlowId = `floor-glow-${uid}`;
  const coreGradId = `core-grad-${uid}`;
  const coreBeamGradId = `core-beam-${uid}`;

  const mintTopId = `mint-top-${uid}`;
  const mintSideLId = `mint-side-l-${uid}`;
  const mintSideRId = `mint-side-r-${uid}`;

  const indigoTopId = `indigo-top-${uid}`;
  const indigoSideLId = `indigo-side-l-${uid}`;
  const indigoSideRId = `indigo-side-r-${uid}`;

  const skyTopId = `sky-top-${uid}`;
  const skySideLId = `sky-side-l-${uid}`;
  const skySideRId = `sky-side-r-${uid}`;

  const pulseGradId = `pulse-grad-${uid}`;
  const glowFilterId = `soft-glow-${uid}`;

  const styleVars = {
    "--gsl-dur": `${durationSec}s`,
  } as CSSProperties;

  const svg = (
    <div
      role="status"
      aria-label="Loading"
      style={styleVars}
      className={`inline-flex items-center justify-center select-none ${scopeClass} ${className}`}
    >
      <style>{`
        .${scopeClass} .gsl-perimeter-beam {
          animation: gsl-beam-${uid} var(--gsl-dur) linear infinite;
        }
        .${scopeClass} .gsl-floor-glow {
          transform-origin: 120px 176px;
          animation: gsl-floor-${uid} var(--gsl-dur) cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .${scopeClass} .gsl-slab-mint {
          animation: gsl-mint-${uid} var(--gsl-dur) cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .${scopeClass} .gsl-slab-indigo {
          animation: gsl-indigo-${uid} var(--gsl-dur) cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .${scopeClass} .gsl-slab-sky {
          animation: gsl-sky-${uid} var(--gsl-dur) cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .${scopeClass} .gsl-core-beam {
          animation: gsl-core-${uid} var(--gsl-dur) cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }
        .${scopeClass} .gsl-heartbeat {
          stroke-dasharray: 44 140;
          animation: gsl-pulse-${uid} var(--gsl-dur) cubic-bezier(0.22, 1, 0.36, 1) infinite;
        }

        @keyframes gsl-beam-${uid} {
          0% { stroke-dashoffset: 0; }
          100% { stroke-dashoffset: -940; }
        }

        @keyframes gsl-floor-${uid} {
          0%, 100% { opacity: 0.48; transform: scale(0.95); }
          22% { opacity: 0.85; transform: scale(1.06); }
          55% { opacity: 0.72; transform: scale(1.02); }
        }

        /* Beat 1 (0–38%): Bottom Mint slab lifts -9px */
        @keyframes gsl-mint-${uid} {
          0% { transform: translateY(0px); filter: drop-shadow(0 0 0px rgba(52, 211, 153, 0)); }
          18% { transform: translateY(-9px); filter: drop-shadow(0 4px 10px rgba(52, 211, 153, 0.55)); }
          38%, 100% { transform: translateY(0px); filter: drop-shadow(0 0 0px rgba(52, 211, 153, 0)); }
        }

        /* Beat 2 (20–68%): Middle Indigo slab lifts -13px */
        @keyframes gsl-indigo-${uid} {
          0%, 20% { transform: translateY(0px); filter: drop-shadow(0 0 0px rgba(129, 140, 248, 0)); }
          44% { transform: translateY(-13px); filter: drop-shadow(0 4px 12px rgba(129, 140, 248, 0.65)); }
          68%, 100% { transform: translateY(0px); filter: drop-shadow(0 0 0px rgba(129, 140, 248, 0)); }
        }

        /* Beat 3 (44–92%): Top Sky Blue slab lifts -16px */
        @keyframes gsl-sky-${uid} {
          0%, 44% { transform: translateY(0px); filter: drop-shadow(0 0 0px rgba(56, 189, 248, 0)); }
          68% { transform: translateY(-16px); filter: drop-shadow(0 6px 14px rgba(56, 189, 248, 0.7)); }
          92%, 100% { transform: translateY(0px); filter: drop-shadow(0 0 0px rgba(56, 189, 248, 0)); }
        }

        /* Central crystal light-core surge */
        @keyframes gsl-core-${uid} {
          0% { opacity: 0.25; transform: translateY(14px) scaleY(0.55); }
          28% { opacity: 0.95; transform: translateY(0px) scaleY(1.08); }
          66% { opacity: 0.85; transform: translateY(-10px) scaleY(1); }
          92%, 100% { opacity: 0.25; transform: translateY(-14px) scaleY(0.55); }
        }

        /* Heartbeat sweep across top face during Beat 3 */
        @keyframes gsl-pulse-${uid} {
          0%, 42% { stroke-dashoffset: 90; opacity: 0.25; }
          52% { opacity: 1; }
          74% { stroke-dashoffset: -94; opacity: 1; }
          90%, 100% { stroke-dashoffset: -110; opacity: 0.25; }
        }

        @media (prefers-reduced-motion: reduce) {
          .${scopeClass} .gsl-perimeter-beam,
          .${scopeClass} .gsl-floor-glow,
          .${scopeClass} .gsl-slab-mint,
          .${scopeClass} .gsl-slab-indigo,
          .${scopeClass} .gsl-slab-sky,
          .${scopeClass} .gsl-core-beam,
          .${scopeClass} .gsl-heartbeat {
            animation: none !important;
            transform: none !important;
            stroke-dashoffset: 0 !important;
            opacity: 0.9 !important;
          }
        }
      `}</style>

      <svg
        viewBox="0 0 240 240"
        width={size}
        height={size}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          {/* Outer VisionOS Squircle Frame */}
          <linearGradient id={frameGradId} x1="24" y1="14" x2="216" y2="226" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#222836" />
            <stop offset="55%" stopColor="#121621" />
            <stop offset="100%" stopColor="#07090E" />
          </linearGradient>

          <radialGradient id={frameGlowId} cx="50%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.18" />
            <stop offset="48%" stopColor="#818CF8" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#07090E" stopOpacity="0" />
          </radialGradient>

          <linearGradient id={beamGradId} x1="16" y1="16" x2="224" y2="224" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="50%" stopColor="#818CF8" />
            <stop offset="100%" stopColor="#38BDF8" />
          </linearGradient>

          {/* Ambient Volumetric Floor Glow */}
          <radialGradient id={floorGlowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#34D399" stopOpacity="0.5" />
            <stop offset="45%" stopColor="#38BDF8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#07090E" stopOpacity="0" />
          </radialGradient>

          {/* Central Crystal Core */}
          <linearGradient id={coreGradId} x1="120" y1="74" x2="120" y2="178" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.85" />
            <stop offset="50%" stopColor="#818CF8" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#34D399" stopOpacity="0.7" />
          </linearGradient>
          <linearGradient id={coreBeamGradId} x1="120" y1="76" x2="120" y2="176" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="45%" stopColor="#38BDF8" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#34D399" stopOpacity="0.9" />
          </linearGradient>

          {/* Bottom Slab: Mint Emerald */}
          <linearGradient id={mintTopId} x1="68" y1="128" x2="172" y2="168" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6EE7B7" stopOpacity="0.6" />
            <stop offset="50%" stopColor="#34D399" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#059669" stopOpacity="0.45" />
          </linearGradient>
          <linearGradient id={mintSideLId} x1="62" y1="148" x2="120" y2="188" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#34D399" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#047857" stopOpacity="0.72" />
          </linearGradient>
          <linearGradient id={mintSideRId} x1="120" y1="168" x2="178" y2="156" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6EE7B7" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#065F46" stopOpacity="0.7" />
          </linearGradient>

          {/* Middle Slab: Indigo-Violet */}
          <linearGradient id={indigoTopId} x1="68" y1="100" x2="172" y2="140" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C7D2FE" stopOpacity="0.62" />
            <stop offset="55%" stopColor="#818CF8" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#4F46E5" stopOpacity="0.48" />
          </linearGradient>
          <linearGradient id={indigoSideLId} x1="62" y1="120" x2="120" y2="160" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#818CF8" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#4338CA" stopOpacity="0.78" />
          </linearGradient>
          <linearGradient id={indigoSideRId} x1="120" y1="140" x2="178" y2="128" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C7D2FE" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#3730A3" stopOpacity="0.75" />
          </linearGradient>

          {/* Top Slab: VisionOS Sky Blue */}
          <linearGradient id={skyTopId} x1="68" y1="68" x2="172" y2="114" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.82" />
            <stop offset="50%" stopColor="#38BDF8" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#0284C7" stopOpacity="0.52" />
          </linearGradient>
          <linearGradient id={skySideLId} x1="62" y1="90" x2="120" y2="132" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7DD3FC" stopOpacity="0.68" />
            <stop offset="100%" stopColor="#0369A1" stopOpacity="0.82" />
          </linearGradient>
          <linearGradient id={skySideRId} x1="120" y1="110" x2="178" y2="98" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#075985" stopOpacity="0.78" />
          </linearGradient>

          {/* Heartbeat Sweep */}
          <linearGradient id={pulseGradId} x1="88" y1="90" x2="152" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E0F2FE" />
          </linearGradient>

          <filter id={glowFilterId} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {withFrame && (
          <g>
            {/* Dark VisionOS Squircle Base */}
            <rect
              x="12"
              y="12"
              width="216"
              height="216"
              rx="58"
              fill={`url(#${frameGradId})`}
            />
            <rect
              x="12"
              y="12"
              width="216"
              height="216"
              rx="58"
              fill={`url(#${frameGlowId})`}
            />
            {/* Thin Static Glass Rim */}
            <rect
              x="12.75"
              y="12.75"
              width="214.5"
              height="214.5"
              rx="57.25"
              stroke="rgba(255, 255, 255, 0.14)"
              strokeWidth="1.5"
            />
            {/* Animated Perimeter Loading Beam */}
            <rect
              x="12.75"
              y="12.75"
              width="214.5"
              height="214.5"
              rx="57.25"
              stroke={`url(#${beamGradId})`}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="240 700"
              className="gsl-perimeter-beam"
              opacity="0.95"
            />
          </g>
        )}

        {/* Ambient Volumetric Floor Glow */}
        <ellipse
          cx="120"
          cy="176"
          rx="58"
          ry="20"
          fill={`url(#${floorGlowId})`}
          className="gsl-floor-glow"
        />

        {/* Central Crystal Light-Core (Lower Half) */}
        <g opacity="0.85">
          <path
            d="M111 86 L120 82 L129 86 L129 172 L120 176 L111 172 Z"
            fill={`url(#${coreGradId})`}
            opacity="0.34"
          />
          <rect
            x="116.5"
            y="84"
            width="7"
            height="88"
            rx="3.5"
            fill={`url(#${coreBeamGradId})`}
            className="gsl-core-beam"
            style={{ transformOrigin: "120px 128px" }}
          />
        </g>

        {/* Layer 1: Bottom Mint Emerald Slab */}
        <g className="gsl-slab-mint">
          {/* Top Diamond Face */}
          <polygon
            points="120,122 178,150 120,178 62,150"
            fill={`url(#${mintTopId})`}
            stroke="rgba(167, 243, 208, 0.55)"
            strokeWidth="1"
            strokeLinejoin="round"
          />
          {/* Left Thickness */}
          <polygon
            points="62,150 120,178 120,190 62,162"
            fill={`url(#${mintSideLId})`}
            stroke="rgba(110, 231, 183, 0.45)"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          {/* Right Thickness */}
          <polygon
            points="120,178 178,150 178,162 120,190"
            fill={`url(#${mintSideRId})`}
            stroke="rgba(110, 231, 183, 0.4)"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          {/* Inner Frosted Bevel */}
          <polygon
            points="120,127 169,150 120,173 71,150"
            fill="none"
            stroke="rgba(236, 253, 245, 0.3)"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
        </g>

        {/* Layer 2: Middle Indigo-Violet Slab */}
        <g className="gsl-slab-indigo">
          {/* Top Diamond Face */}
          <polygon
            points="120,94 178,122 120,150 62,122"
            fill={`url(#${indigoTopId})`}
            stroke="rgba(199, 210, 254, 0.62)"
            strokeWidth="1"
            strokeLinejoin="round"
          />
          {/* Left Thickness */}
          <polygon
            points="62,122 120,150 120,162 62,134"
            fill={`url(#${indigoSideLId})`}
            stroke="rgba(165, 180, 252, 0.5)"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          {/* Right Thickness */}
          <polygon
            points="120,150 178,122 178,134 120,162"
            fill={`url(#${indigoSideRId})`}
            stroke="rgba(165, 180, 252, 0.45)"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          {/* Inner Frosted Bevel */}
          <polygon
            points="120,99 169,122 120,145 71,122"
            fill="none"
            stroke="rgba(238, 242, 255, 0.35)"
            strokeWidth="0.8"
            strokeLinejoin="round"
          />
        </g>

        {/* Layer 3: Top VisionOS Sky Blue Slab + Heartbeat */}
        <g className="gsl-slab-sky">
          {/* Top Diamond Face */}
          <polygon
            points="120,64 178,92 120,120 62,92"
            fill={`url(#${skyTopId})`}
            stroke="rgba(224, 242, 254, 0.85)"
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          {/* Left Thickness */}
          <polygon
            points="62,92 120,120 120,132 62,104"
            fill={`url(#${skySideLId})`}
            stroke="rgba(186, 230, 253, 0.6)"
            strokeWidth="0.95"
            strokeLinejoin="round"
          />
          {/* Right Thickness */}
          <polygon
            points="120,120 178,92 178,104 120,132"
            fill={`url(#${skySideRId})`}
            stroke="rgba(186, 230, 253, 0.55)"
            strokeWidth="0.95"
            strokeLinejoin="round"
          />
          {/* Crisp Inner Bevel */}
          <polygon
            points="120,69 169,92 120,115 71,92"
            fill="none"
            stroke="rgba(255, 255, 255, 0.48)"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          {/* Subtle Static Etched Track */}
          <path
            d="M89 92 L106 92 L113 84 L120 100 L127 86 L134 92 L151 92"
            stroke="rgba(224, 242, 254, 0.28)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Animated Heartbeat Pulse Sweep */}
          <path
            d="M89 92 L106 92 L113 84 L120 100 L127 86 L134 92 L151 92"
            stroke={`url(#${pulseGradId})`}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={`url(#${glowFilterId})`}
            className="gsl-heartbeat"
          />
        </g>
      </svg>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#07090E]">
        {svg}
      </div>
    );
  }

  return svg;
}
