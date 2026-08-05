import type { SVGProps } from "react";

export type IconProps = SVGProps<SVGSVGElement> & {
  size?: number;
  filled?: boolean;
  strokeWidth?: number;
};

export function HomeIcon({ size = 24, className, filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      {filled ? (
        <path
          fill="currentColor"
          d="M12 3.25c.35 0 .7.13.96.38l7.7 7.4a1 1 0 1 1-1.32 1.5L18 11.5V18a2 2 0 0 1-2 2h-2v-5a2 2 0 1 0-4 0v5H8a2 2 0 0 1-2-2v-6.5l-1.34 1.03a1 1 0 1 1-1.32-1.5l7.7-7.4c.26-.25.61-.38.96-.38z"
        />
      ) : (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M4.5 11.5 12 4.5l7.5 7M6.5 10v8a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5v-8M10 19.5V15a2 2 0 1 1 4 0v4.5"
        />
      )}
    </svg>
  );
}

export function SearchIcon({ size = 24, className, filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      {filled ? (
        <>
          <circle cx="10.5" cy="10.5" r="6.5" fill="currentColor" />
          <rect x="15.3" y="17" width="5.4" height="2" rx="1" transform="rotate(45 18 18)" fill="currentColor" />
        </>
      ) : (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM15.5 15.5 20.5 20.5"
        />
      )}
    </svg>
  );
}

export function CreateIcon({ size = 24, className, filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      {filled ? (
        <path
          fill="currentColor"
          fillRule="evenodd"
          d="M8.75 4.75h6.5c2.209 0 4 1.791 4 4v6.5c0 2.209-1.791 4-4 4h-6.5c-2.209 0-4-1.791-4-4v-6.5c0-2.209 1.791-4 4-4zM10.75 9.25a.25.25 0 0 1 .25-.25h2a.25.25 0 0 1 .25.25v2.75H16a.25.25 0 0 1 .25.25v2a.25.25 0 0 1-.25.25h-2.75V17a.25.25 0 0 1-.25.25h-2a.25.25 0 0 1-.25-.25v-2.75H8a.25.25 0 0 1-.25-.25v-2a.25.25 0 0 1 .25-.25h2.75z"
        />
      ) : (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M8.75 4.75h6.5a4 4 0 0 1 4 4v6.5a4 4 0 0 1-4 4h-6.5a4 4 0 0 1-4-4v-6.5a4 4 0 0 1 4-4zM12 9.25v5.5M9.25 12h5.5"
        />
      )}
    </svg>
  );
}

export function BellIcon({ size = 24, className, filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      {filled ? (
        <>
          <path
            fill="currentColor"
            d="M12 4.25c2.9 0 4.75 2 4.75 5v3.1c0 .9.3 1.7 1.2 2.6l.6.65c.45.5.1 1.15-.55 1.15H6c-.65 0-1-.65-.55-1.15l.6-.65c.9-.9 1.2-1.7 1.2-2.6v-3.1c0-3 1.85-5 4.75-5z"
          />
          <circle cx="12" cy="19.75" r="1.5" fill="currentColor" />
        </>
      ) : (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 4.25c2.9 0 4.75 2 4.75 5v3.1c0 .9.3 1.7 1.2 2.6l.6.65c.45.5.1 1.15-.55 1.15H6c-.65 0-1-.65-.55-1.15l.6-.65c.9-.9 1.2-1.7 1.2-2.6v-3.1c0-3 1.85-5 4.75-5zM10.5 19.75a1.5 1.5 0 0 0 3 0"
        />
      )}
    </svg>
  );
}

export function UserIcon({ size = 24, className, filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      {filled ? (
        <>
          <circle cx="12" cy="8" r="3.75" fill="currentColor" />
          <path
            fill="currentColor"
            d="M12 13.5c-3.73 0-6.75 3.02-6.75 6.75a.75.75 0 0 0 .75.75h12a.75.75 0 0 0 .75-.75c0-3.73-3.02-6.75-6.75-6.75z"
          />
        </>
      ) : (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M15.75 8a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0zM5.25 20.25a6.75 6.75 0 0 1 13.5 0"
        />
      )}
    </svg>
  );
}

export function HeartIcon({ size = 24, className, filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  const d = "M12 19.5C7 15.5 4.25 12.4 4.25 9.25 4.25 6.9 6 5.25 8.1 5.25c1.5 0 2.9.8 3.9 2.15 1-1.35 2.4-2.15 3.9-2.15 2.1 0 3.85 1.65 3.85 4 0 3.15-2.75 6.25-7.75 10.25z";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      {filled ? (
        <path fill="currentColor" d={d} />
      ) : (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          d={d}
        />
      )}
    </svg>
  );
}

export function CommentIcon({ size = 24, className, filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  const d = "M12 4.5c4.7 0 8.25 3.1 8.25 7 0 3.9-3.55 7-8.25 7-.85 0-1.7-.1-2.45-.3L6 19.75c-.35.15-.7-.15-.7-.5v-2.8C4.1 15.15 3.75 13.4 3.75 11.5c0-3.9 3.55-7 8.25-7z";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      {filled ? (
        <path fill="currentColor" d={d} />
      ) : (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          d={d}
        />
      )}
    </svg>
  );
}

export function ShareIcon({ size = 24, className, filled: _filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 15.5V5.5M8.25 9.25 12 5.5l3.75 3.75M6.5 13v4.5a1.75 1.75 0 0 0 1.75 1.75h7.5A1.75 1.75 0 0 0 17.5 17.5V13"
      />
    </svg>
  );
}

export function BookmarkIcon({ size = 24, className, filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  const d = "M6.25 6.25a1.5 1.5 0 0 1 1.5-1.5h8.5a1.5 1.5 0 0 1 1.5 1.5v12.5a.35.35 0 0 1-.56.28L12 15.1l-5.19 3.93a.35.35 0 0 1-.56-.28z";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      {filled ? (
        <path fill="currentColor" d={d} />
      ) : (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          d={d}
        />
      )}
    </svg>
  );
}

export function SendIcon({ size = 24, className, filled: _filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M20.5 3.5 3.6 9.25c-.6.26-.57 1.1.06 1.24l5.95 1.5c.38.1.68.4.78.78l1.5 5.95c.14.63.98.66 1.24.06L20.5 3.5zM20.5 3.5 10.5 13.5"
      />
    </svg>
  );
}

export function LinkIcon({ size = 24, className, filled: _filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M10.5 13.5a4 4 0 0 0 6 .35l2.75-2.75a4 4 0 1 0-5.65-5.65l-1.6 1.6M13.5 10.5a4 4 0 0 0-6-.35L4.75 12.9a4 4 0 1 0 5.65 5.65l1.6-1.6"
      />
    </svg>
  );
}

export function MailIcon({ size = 24, className, filled: _filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" fill="none" stroke="currentColor" strokeWidth={strokeWidth} />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4.5 7.5l7.5 5.5 7.5-5.5"
      />
    </svg>
  );
}

export function MoreIcon({ size = 24, className, filled: _filled = false, strokeWidth: _sw = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      <circle cx="5.5" cy="12" r="1.4" fill="currentColor" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
      <circle cx="18.5" cy="12" r="1.4" fill="currentColor" />
    </svg>
  );
}

export function XIcon({ size = 24, className, filled: _filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6.5 6.5l11 11M17.5 6.5l-11 11"
      />
    </svg>
  );
}

export function ArrowLeftIcon({ size = 24, className, filled: _filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M14.5 5.5 8 12l6.5 6.5"
      />
    </svg>
  );
}

export function RadioIcon({ size = 24, className, filled: _filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      <circle cx="12" cy="12.5" r="2" fill="currentColor" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9.9 10.4a3.2 3.2 0 0 0 0 4.2M14.1 10.4a3.2 3.2 0 0 1 0 4.2M7.7 8.2a6.2 6.2 0 0 0 0 8.6M16.3 8.2a6.2 6.2 0 0 1 0 8.6"
      />
    </svg>
  );
}

export function FlameIcon({ size = 24, className, filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  const d = "M12 20.75c3.45 0 6-2.35 6-5.6 0-3.6-2.9-6.2-4.9-8.9-.35-.5-1.15-.35-1.3.25-.25 1-.45 2-.85 2.95-.2.5-.85.65-1.3.3-.6-.45-1.05-1.05-1.35-1.7-.25-.55-1-.5-1.2.1-.35 1-.55 2.1-.55 3.2 0 3.25 2.05 5.6 5.45 5.6z";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      {filled ? (
        <path fill="currentColor" d={d} />
      ) : (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          d={d}
        />
      )}
    </svg>
  );
}

export function FlagIcon({ size = 24, className, filled: _filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6.75 20.5V4.5M6.75 5.25c3.5-1.6 6.5 1.4 10.5.5v5.75c-4 .9-7-2.1-10.5-.5"
      />
    </svg>
  );
}

export function EyeOffIcon({ size = 24, className, filled: _filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M3.75 12S7 6.25 12 6.25c1.55 0 2.95.5 4.15 1.35M20.25 12S17 17.75 12 17.75c-1.55 0-2.95-.5-4.15-1.35M9.5 12a2.5 2.5 0 0 0 4.15 1.85M4.5 19.5l15-15"
      />
    </svg>
  );
}

export function WifiOffIcon({ size = 24, className, filled: _filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      <circle cx="12" cy="18.75" r="1.2" fill="currentColor" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4.9 9.4a10.5 10.5 0 0 1 3.9-2M19.1 9.4a10.5 10.5 0 0 0-7.1-2.9M8.2 12.9a6.5 6.5 0 0 1 3.5-1M4.5 19.5l15-15"
      />
    </svg>
  );
}

export function PlayIcon({ size = 24, className, filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  const d = "M8.5 6.1v11.8c0 .85.92 1.36 1.62.87l9-5.9a1.05 1.05 0 0 0 0-1.74l-9-5.9c-.7-.49-1.62.02-1.62.87z";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      {filled ? (
        <path fill="currentColor" d={d} />
      ) : (
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          d={d}
        />
      )}
    </svg>
  );
}

export function GridIcon({ size = 24, className, filled: _filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      <rect x="4.5" y="4.5" width="6.5" height="6.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth={strokeWidth} />
      <rect x="13" y="4.5" width="6.5" height="6.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth={strokeWidth} />
      <rect x="4.5" y="13" width="6.5" height="6.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth={strokeWidth} />
      <rect x="13" y="13" width="6.5" height="6.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth={strokeWidth} />
    </svg>
  );
}

export function PlusIcon({ size = 24, className, filled: _filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 5.5v13M5.5 12h13"
      />
    </svg>
  );
}

export function CheckIcon({ size = 24, className, filled: _filled = false, strokeWidth = 1.75, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden="true" {...rest}>
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M5.5 12.5l4.25 4.25L18.5 7"
      />
    </svg>
  );
}
