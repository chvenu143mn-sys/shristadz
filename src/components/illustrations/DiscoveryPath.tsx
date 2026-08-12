type DiscoveryPathProps = {
  size?: number;
  animate?: boolean;
  className?: string;
};

export function DiscoveryPath({ size = 120, animate = true, className }: DiscoveryPathProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      role="img"
      aria-label="Discovery"
      className={className}
    >
      <path
        d="M20 95 C 38 78, 52 68, 60 60 S 82 38, 100 22"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="2"
        strokeLinecap="round"
        className="text-ink-3"
      />
      <path
        d="M20 95 C 38 78, 52 68, 60 60 S 82 38, 100 22"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        className="text-accent"
      />
      <circle cx="20" cy="95" r="5" fill="currentColor" className="text-accent" />
      {animate && (
        <circle r="4" fill="currentColor" className="text-ink">
          <animateMotion
            dur="2.4s"
            repeatCount="indefinite"
            path="M20 95 C 38 78, 52 68, 60 60 S 82 38, 100 22"
          />
        </circle>
      )}
    </svg>
  );
}