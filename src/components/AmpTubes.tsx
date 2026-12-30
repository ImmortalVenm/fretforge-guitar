import React from 'react';

/** Power tubes behind the grille. Their glow follows --glow, which AmpRack sets from the Gain knob and the sound. */
export const AmpTubes: React.FC = () => (
  <svg className="amp-tubes" viewBox="0 0 860 130" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    <defs>
      <radialGradient id="tube-halo">
        <stop offset="0" stopColor="var(--heat)" stopOpacity="0.85" />
        <stop offset="0.45" stopColor="var(--heat)" stopOpacity="0.28" />
        <stop offset="1" stopColor="var(--heat)" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="tube-glass" x1="0" x2="1">
        <stop offset="0" stopColor="#dfe8ee" stopOpacity="0.38" />
        <stop offset="0.18" stopColor="#dfe8ee" stopOpacity="0.06" />
        <stop offset="0.8" stopColor="#dfe8ee" stopOpacity="0.04" />
        <stop offset="1" stopColor="#dfe8ee" stopOpacity="0.26" />
      </linearGradient>
      <linearGradient id="tube-plate" x1="0" x2="1">
        <stop offset="0" stopColor="#15181b" />
        <stop offset="0.5" stopColor="#4a5259" />
        <stop offset="1" stopColor="#15181b" />
      </linearGradient>
    </defs>
    {[182, 368, 554, 740].map((x) => (
      <g key={x} transform={`translate(${x} 0)`}>
        <ellipse className="tube-halo" cx="0" cy="72" rx="128" ry="98" fill="url(#tube-halo)" />
        <rect x="-22" y="38" width="44" height="56" rx="3" fill="url(#tube-plate)" />
        <g className="tube-fire">
          <rect x="-6" y="28" width="12" height="72" rx="6" fill="var(--heat-hot)" />
          <path d="M-16 40v52M16 40v52" stroke="var(--heat)" strokeWidth="5" strokeLinecap="round" />
          <path d="M-20 99h40" stroke="var(--heat-hot)" strokeWidth="4" strokeLinecap="round" />
        </g>
        <path d="M-34 112V38C-34 14-16 5 0 5S34 14 34 38v74z" fill="url(#tube-glass)" stroke="#9fb0bb" strokeOpacity="0.4" />
        <rect x="-37" y="108" width="74" height="24" rx="3" fill="#0b0d0f" stroke="#3a4148" />
      </g>
    ))}
  </svg>
);
