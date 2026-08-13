type DiscoveryPathProps = {
  size?: number;
  animate?: boolean;
  progress?: number;
  variant?: "path" | "upload";
  className?: string;
};

export function pointOnPath(t: number): { x: number; y: number } {
  const p0 = { x: 20, y: 95 };
  const c1 = { x: 38, y: 78 };
  const c2 = { x: 82, y: 38 };
  const p3 = { x: 100, y: 22 };
  const u = 1 - t;
  const x = u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p3.x;
  const y = u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p3.y;
  return { x, y };
}

export function DiscoveryPath({
  size = 120,
  animate = true,
  progress,
  variant = "path",
  className,
}: DiscoveryPathProps) {
  const d =
    variant === "upload"
      ? "M20 60 C 34 50, 46 46, 54 40 S 76 26, 92 18"
      : "M20 95 C 38 78, 52 68, 60 60 S 82 38, 100 22";
  const base = d;
  const dot =
    progress != null
      ? (() => {
          const { x, y } = pointOnPath(progress);
          return { x, y };
        })()
      : null;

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
        data-path
        d={base}
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="2"
        strokeLinecap="round"
        className="text-ink-3"
      />
      <path
        d={d}
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        className="text-accent"
      />
      <circle
        cx="20"
        cy={variant === "upload" ? 60 : 95}
        r="5"
        fill="currentColor"
        className="text-accent"
      />
      {dot && !animate ? (
        <circle
          data-progress-dot
          cx={dot.x}
          cy={dot.y}
          r="4"
          fill="currentColor"
          className="text-ink transition-all duration-state ease-calm"
        />
      ) : null}
      {animate && progress == null && (
        <circle r="4" fill="currentColor" className="text-ink">
          <animateMotion dur="2.4s" repeatCount="indefinite" path={d} />
        </circle>
      )}
    </svg>
  );
}
