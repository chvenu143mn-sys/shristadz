"use client";

import type { SVGProps } from "react";

/* ------------------------------------------------------------------ *
 * Getnayi auth icon set — hand-authored 24px geometry.
 *
 * One system: 24x24 box, 1.75 stroke, round caps/joins, no fills except
 * where a glyph reads better solid. Nothing here is a stock icon-font
 * glyph — the shapes are drawn to a single optical weight so the family
 * reads as one hand rather than a pasted-together set.
 * ------------------------------------------------------------------ */

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 20, children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export function MailIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="2.5" y="4.5" width="19" height="15" rx="3" />
      <path d="M3.4 7.6 11 13a1.8 1.8 0 0 0 2 0l7.6-5.4" />
    </Svg>
  );
}

export function LockIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="4.25" y="10" width="15.5" height="10.5" rx="3" />
      <path d="M7.75 10V7.25a4.25 4.25 0 0 1 8.5 0V10" />
      <path d="M12 14v2.5" />
    </Svg>
  );
}

export function UnlockIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="4.25" y="10" width="15.5" height="10.5" rx="3" />
      <path d="M7.75 10V7.25a4.25 4.25 0 0 1 8-2.2" />
      <path d="M12 14v2.5" />
    </Svg>
  );
}

export function EyeIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M2.25 12S5.75 5.75 12 5.75 21.75 12 21.75 12 18.25 18.25 12 18.25 2.25 12 2.25 12Z" />
      <circle cx="12" cy="12" r="2.75" />
    </Svg>
  );
}

export function EyeOffIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M9.4 5.98A8.5 8.5 0 0 1 12 5.75c6.25 0 9.75 6.25 9.75 6.25a17 17 0 0 1-2.6 3.45" />
      <path d="M6.2 7.5A16.7 16.7 0 0 0 2.25 12S5.75 18.25 12 18.25a8.6 8.6 0 0 0 3.4-.68" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      <path d="M3.5 3.5 20.5 20.5" />
    </Svg>
  );
}

export function UserIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="8.25" r="3.75" />
      <path d="M4.5 20.25a7.5 7.5 0 0 1 15 0" />
    </Svg>
  );
}

export function AtIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="3.75" />
      <path d="M15.75 8.25v4.5a2.5 2.5 0 0 0 5 0V12a8.75 8.75 0 1 0-3.4 6.9" />
    </Svg>
  );
}

export function ArrowRightIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4.75 12h14" />
      <path d="M13.25 6.5 18.75 12l-5.5 5.5" />
    </Svg>
  );
}

export function ArrowLeftIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M19.25 12h-14" />
      <path d="M10.75 6.5 5.25 12l5.5 5.5" />
    </Svg>
  );
}

export function MonitorIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="2.5" y="4.25" width="19" height="12.5" rx="2.75" />
      <path d="M8.5 20.25h7" />
      <path d="M12 16.75v3.5" />
    </Svg>
  );
}

export function SmartphoneIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="6.75" y="2.25" width="10.5" height="19.5" rx="3" />
      <path d="M10.75 18.5h2.5" />
    </Svg>
  );
}

export function ShieldIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 2.75 4.75 5.6v5.9c0 4.6 3.05 8.05 7.25 9.75 4.2-1.7 7.25-5.15 7.25-9.75V5.6L12 2.75Z" />
      <path d="M9.1 12.1l2.1 2.1 3.8-4" />
    </Svg>
  );
}

export function KeyIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="7.75" cy="15.75" r="3.75" />
      <path d="M10.4 13.1 19.5 4" />
      <path d="M16.4 4h3.1v3.1" />
      <path d="M14.15 6.25 16.4 8.5" />
    </Svg>
  );
}

export function PlayIcon(p: IconProps) {
  return (
    <Svg {...p} fill="currentColor" stroke="none">
      <path d="M8.4 5.4a1 1 0 0 1 1.53-.85l8.1 5.6a1 1 0 0 1 0 1.7l-8.1 5.6a1 1 0 0 1-1.53-.85V5.4Z" />
    </Svg>
  );
}

export function BagIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M5.6 8h12.8l.85 12.25H4.75L5.6 8Z" />
      <path d="M8.9 8V6.1a3.1 3.1 0 0 1 6.2 0V8" />
    </Svg>
  );
}

export function VerifiedIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.2 12.2 10.9 15l5-5.6" />
    </Svg>
  );
}

export function CalendarIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="3.25" y="5" width="17.5" height="15.25" rx="2.75" />
      <path d="M3.25 9.6h17.5" />
      <path d="M8 3.25v3.5M16 3.25v3.5" />
      <path d="M12 13v2.3l1.5 1.1" />
    </Svg>
  );
}

export function PauseIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <rect x="8" y="5.5" width="3" height="13" rx="1.5" />
      <rect x="13" y="5.5" width="3" height="13" rx="1.5" />
    </Svg>
  );
}

export function TrashIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M4.5 7h15" />
      <path d="M9.5 7V5.2A1.7 1.7 0 0 1 11.2 3.5h1.6A1.7 1.7 0 0 1 14.5 5.2V7" />
      <path d="M6.6 7 7.55 19.4a1.7 1.7 0 0 0 1.7 1.6h5.5a1.7 1.7 0 0 0 1.7-1.6L17.4 7" />
      <path d="M10.4 11v6M13.6 11v6" />
    </Svg>
  );
}

export function CheckIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M5 12.4 9.4 16.8 19 7.2" />
    </Svg>
  );
}

export function ClockIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.25V12l3.25 2" />
    </Svg>
  );
}

export function WarningIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <path d="M12 3.6 21.4 20.4H2.6L12 3.6Z" />
      <path d="M12 9.75v4" />
      <path d="M12 17.1h.01" />
    </Svg>
  );
}

export function InfoIcon(p: IconProps) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11.25v5" />
      <path d="M12 7.9h.01" />
    </Svg>
  );
}

/* Google's mark is a fixed 4-colour brand glyph — it keeps its own geometry. */
export function GoogleIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.97 10.72a5.41 5.41 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.47.9 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"
      />
    </svg>
  );
}
