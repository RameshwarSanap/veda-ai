import React from "react";

/**
 * Original VEDA AI sparkle emblem (SVG, 100% offline, zero external assets).
 */
export default function VedaLogo({ className = "", size = 28 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="vedaGrad" x1="6" y1="6" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="100%" stopColor="#0F766E" />
        </linearGradient>
      </defs>
      <path
        d="M24 3C25.9 14.2 33.8 22.1 45 24C33.8 25.9 25.9 33.8 24 45C22.1 33.8 14.2 25.9 3 24C14.2 22.1 22.1 14.2 24 3Z"
        fill="url(#vedaGrad)"
      />
    </svg>
  );
}
