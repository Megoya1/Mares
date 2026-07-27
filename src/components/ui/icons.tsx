import type { SVGProps } from 'react';

/**
 * Inline icon set — no icon dependency, so nothing extra ships to the client and
 * every glyph is available offline. All icons share a 24×24 box, 1.75 stroke and
 * round joins so they sit consistently next to Arabic text.
 *
 * Directional icons (`ArrowNext`, `ArrowPrev`, `ChevronNext`) are named by
 * *meaning*, not by direction, and point leftwards because the document is RTL.
 */

type IconProps = SVGProps<SVGSVGElement>;

const base = {
  width: 24,
  height: 24,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false,
};

export const Check = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M20 6 9 17l-5-5" />
  </svg>
);

export const CheckCircle = (p: IconProps) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8.5 12.5 2.5 2.5 4.5-5" />
  </svg>
);

export const Lock = (p: IconProps) => (
  <svg {...base} {...p}>
    <rect x="4" y="10.5" width="16" height="10" rx="2.5" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    <circle cx="12" cy="15.5" r="1.1" fill="currentColor" stroke="none" />
  </svg>
);

export const Unlock = (p: IconProps) => (
  <svg {...base} {...p}>
    <rect x="4" y="10.5" width="16" height="10" rx="2.5" />
    <path d="M8 10.5V8a4 4 0 0 1 7.5-1.9" />
  </svg>
);

export const Clock = (p: IconProps) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5V12l3 2" />
  </svg>
);

export const Upload = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M12 16V4" />
    <path d="m7.5 8.5 4.5-4.5 4.5 4.5" />
    <path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" />
  </svg>
);

export const Download = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M12 4v12" />
    <path d="m7.5 11.5 4.5 4.5 4.5-4.5" />
    <path d="M4 18.5h16" />
  </svg>
);

export const Sparkle = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M12 3.5l1.6 4.3 4.4 1.7-4.4 1.7L12 15.5l-1.6-4.3L6 9.5l4.4-1.7z" />
    <path d="M18.5 15.5l.7 1.9 2 .8-2 .8-.7 1.9-.7-1.9-2-.8 2-.8z" />
  </svg>
);

export const Bolt = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M13.5 3 6 13.2h4.4L10 21l7.6-10.4h-4.5z" />
  </svg>
);

export const Play = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M8 5.5v13l10.5-6.5z" />
  </svg>
);

export const Coin = (p: IconProps) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.8v8.4" />
    <path d="M14.6 9.6a2.6 2.6 0 0 0-2.6-1.1c-1.4 0-2.5.8-2.5 1.9 0 1.2 1 1.6 2.5 1.9 1.6.3 2.6.8 2.6 2 0 1.1-1.1 1.9-2.6 1.9a2.7 2.7 0 0 1-2.6-1.2" />
  </svg>
);

export const Calendar = (p: IconProps) => (
  <svg {...base} {...p}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
    <path d="M3.5 10h17M8 3.5V6M16 3.5V6" />
  </svg>
);

export const Users = (p: IconProps) => (
  <svg {...base} {...p}>
    <circle cx="9" cy="8.5" r="3.2" />
    <path d="M3.5 19.5a5.5 5.5 0 0 1 11 0" />
    <path d="M16 6.2a3 3 0 0 1 0 5.8M17.5 19.5a5.2 5.2 0 0 0-2-4" />
  </svg>
);

/** Points left: "forward" in an RTL document. */
export const ArrowNext = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M19 12H5" />
    <path d="m10.5 6.5-5.5 5.5 5.5 5.5" />
  </svg>
);

/** Points right: "back" in an RTL document. */
export const ArrowPrev = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M5 12h14" />
    <path d="m13.5 6.5 5.5 5.5-5.5 5.5" />
  </svg>
);

export const ChevronNext = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="m14 6-6 6 6 6" />
  </svg>
);

export const ChevronDown = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="m6 9.5 6 6 6-6" />
  </svg>
);

export const X = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);

export const Menu = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M4 7h16M4 12h16M4 17h10" />
  </svg>
);

export const Grid = (p: IconProps) => (
  <svg {...base} {...p}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.6" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" />
  </svg>
);

export const Sun = (p: IconProps) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
  </svg>
);

export const Moon = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.5 8.5 0 1 0 10.2 10.2z" />
  </svg>
);

export const Cloud = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M7 18.5h10a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6-1.3A3.6 3.6 0 0 0 7 18.5z" />
  </svg>
);

export const CloudOff = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M17.6 17.9a3.5 3.5 0 0 0-.3-6.9 5 5 0 0 0-7.2-3.4" />
    <path d="M7.4 10.4A3.6 3.6 0 0 0 7 17.5h7.5" />
    <path d="m4 4 16 16" />
  </svg>
);

export const Refresh = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M20 12a8 8 0 1 1-2.5-5.8" />
    <path d="M20 4v4h-4" />
  </svg>
);

export const Alert = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M12 4.5 3.5 19h17z" />
    <path d="M12 9.5v4.2" />
    <circle cx="12" cy="16.5" r="0.9" fill="currentColor" stroke="none" />
  </svg>
);

export const FileText = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8z" />
    <path d="M14 3.5V8h4.5M9 12.5h6M9 16h4" />
  </svg>
);

export const ImageIcon = (p: IconProps) => (
  <svg {...base} {...p}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="m4 17 4.6-4.2a2 2 0 0 1 2.7 0L20 19.5" />
  </svg>
);

export const Trash = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l.8 12.2A1.5 1.5 0 0 0 8.8 20.5h6.4a1.5 1.5 0 0 0 1.5-1.3L17.5 7" />
    <path d="M10.5 11v6M13.5 11v6" />
  </svg>
);

export const Plus = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const Link = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M10 13.5a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1.2 1.2" />
    <path d="M14 10.5a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1.2-1.2" />
  </svg>
);

export const ExternalLink = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M13 4.5h6.5V11" />
    <path d="M19.5 4.5 12 12" />
    <path d="M17 14.5V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V8.5A1.5 1.5 0 0 1 5 7h4.5" />
  </svg>
);

export const Copy = (p: IconProps) => (
  <svg {...base} {...p}>
    <rect x="9" y="9" width="11.5" height="11.5" rx="2.2" />
    <path d="M15 6.5V5A1.5 1.5 0 0 0 13.5 3.5H5A1.5 1.5 0 0 0 3.5 5v8.5A1.5 1.5 0 0 0 5 15h1.5" />
  </svg>
);

export const Printer = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M7 9V4.5h10V9" />
    <rect x="3.5" y="9" width="17" height="7" rx="2" />
    <path d="M7 14h10v5.5H7z" />
  </svg>
);

export const Eye = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="2.8" />
  </svg>
);

export const Flame = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M12 3s4.5 4 4.5 8.2A4.5 4.5 0 0 1 12 15.7a4.5 4.5 0 0 1-4.5-4.5C7.5 7 12 3 12 3z" />
    <path d="M12 21a5 5 0 0 0 5-5c0-1.4-.6-2.6-1.5-3.6" />
    <path d="M12 21a5 5 0 0 1-5-5c0-1.4.6-2.6 1.5-3.6" />
  </svg>
);

export const Target = (p: IconProps) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="4.5" />
    <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
  </svg>
);

export const Trophy = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M8 4.5h8v4a4 4 0 0 1-8 0z" />
    <path d="M8 5.5H5.5v1.8A2.7 2.7 0 0 0 8.2 10M16 5.5h2.5v1.8A2.7 2.7 0 0 1 15.8 10" />
    <path d="M12 12.5V16M9 20h6M10.5 16h3l.6 4h-4.2z" />
  </svg>
);

export const Layers = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="m12 3.5 8.5 4.3L12 12 3.5 7.8z" />
    <path d="m3.5 12.2 8.5 4.3 8.5-4.3M3.5 16.4l8.5 4.3 8.5-4.3" />
  </svg>
);

export const Settings = (p: IconProps) => (
  <svg {...base} {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 3.5v2M12 18.5v2M4.9 7.8l1.7 1M17.4 15.2l1.7 1M4.9 16.2l1.7-1M17.4 8.8l1.7-1" />
  </svg>
);

export const Send = (p: IconProps) => (
  <svg {...base} {...p}>
    <path d="M20.5 3.5 3.5 10.2l6.6 2.4 2.4 6.6z" />
    <path d="M20.5 3.5 10.1 12.6" />
  </svg>
);

export const Video = (p: IconProps) => (
  <svg {...base} {...p}>
    <rect x="3" y="6" width="12.5" height="12" rx="2.4" />
    <path d="m15.5 11 5.5-3v8l-5.5-3z" />
  </svg>
);

export const Logo = ({ className, ...rest }: IconProps) => (
  <svg viewBox="0 0 32 32" width={32} height={32} aria-hidden className={className} {...rest}>
    <defs>
      <linearGradient id="design-os-logo" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="oklch(21% 0.006 270)" />
        <stop offset="1" stopColor="oklch(13% 0.006 270)" />
      </linearGradient>
    </defs>
    <rect width="32" height="32" rx="8.5" fill="url(#design-os-logo)" />
    <rect x="23.2" y="7" width="1.6" height="18" rx="0.8" fill="#fff" opacity="0.45" />
    <rect x="8.4" y="9" width="15.4" height="3.1" rx="1.55" fill="#fff" opacity="0.95" />
    <rect x="13.2" y="14.45" width="10.6" height="3.1" rx="1.55" fill="#fff" opacity="0.95" />
    <rect x="11.4" y="19.9" width="13.6" height="3.1" rx="1.55" fill="oklch(88% 0.185 118)" />
  </svg>
);
