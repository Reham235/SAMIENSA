import React from 'react';

/**
 * Barber gentleman logo – top hat + mustache
 * Matches the salon's brand icon.
 */
const SalonLogo = ({ size = 90, color = '#FCE999' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 200 220"
    width={size}
    height={size}
    fill={color}
  >
    {/* Top cylinder hat – brim */}
    <ellipse cx="100" cy="72" rx="62" ry="12" />
    {/* Top cylinder hat – body */}
    <rect x="52" y="14" width="96" height="60" rx="6" ry="6" />
    {/* Hat band (darker strip) */}
    <rect x="52" y="62" width="96" height="12" rx="2" ry="2" opacity="0.35" />

    {/* Left earring circle */}
    <circle cx="34" cy="120" r="9" fill="none" stroke={color} strokeWidth="7" />
    {/* Right earring circle */}
    <circle cx="166" cy="120" r="9" fill="none" stroke={color} strokeWidth="7" />

    {/* Mustache – left curl */}
    <path d="M100 130 C80 118, 46 118, 34 130 C46 138, 74 136, 100 130 Z" />
    {/* Mustache – right curl */}
    <path d="M100 130 C120 118, 154 118, 166 130 C154 138, 126 136, 100 130 Z" />

    {/* Chin tuft / goatee */}
    <ellipse cx="100" cy="160" rx="11" ry="16" />
  </svg>
);

export default SalonLogo;
