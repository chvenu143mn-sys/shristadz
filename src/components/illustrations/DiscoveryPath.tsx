import type { ReactNode } from "react";

type Variant = "path" | "upload" | "compare" | "saved" | "search" | "inbox" | "profile";

type DiscoveryPathProps = {
  size?: number;
  animate?: boolean;
  progress?: number;
  variant?: Variant;
  className?: string;
};

const JOURNEY_D = "M61 64 C 70 52, 82 38, 94 24";

export function pointOnPath(t: number): { x: number; y: number } {
  const p0 = { x: 61, y: 64 };
  const c1 = { x: 70, y: 52 };
  const c2 = { x: 82, y: 38 };
  const p3 = { x: 94, y: 24 };
  const u = 1 - t;
  const x = u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p3.x;
  const y = u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p3.y;
  return { x, y };
}

function Pulse() {
  return <animate attributeName="opacity" values="1;0.4;1" dur="2.4s" repeatCount="indefinite" />;
}

function Face({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g className="text-ink-2">
      <circle cx={cx - 4} cy={cy + 3.5} r="1.6" fill="currentColor" />
      <circle cx={cx + 4} cy={cy + 3.5} r="1.6" fill="currentColor" />
      <path
        d={`M ${cx - 3} ${cy + 6.5} Q ${cx} ${cy + 8.5} ${cx + 3} ${cy + 6.5}`}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      />
      <ellipse cx={cx - 5.4} cy={cy + 5.6} rx="1.6" ry="1" fill="currentColor" fillOpacity="0.4" className="text-accent" />
      <ellipse cx={cx + 5.4} cy={cy + 5.6} rx="1.6" ry="1" fill="currentColor" fillOpacity="0.4" className="text-accent" />
    </g>
  );
}

function Creator({
  cx,
  headY,
  r = 11,
  torsoBottom = 98,
  torsoHalf = 22,
}: {
  cx: number;
  headY: number;
  r?: number;
  torsoBottom?: number;
  torsoHalf?: number;
}) {
  const neckY = headY + r + 2;
  const midY = neckY + (torsoBottom - neckY) * 0.45;
  return (
    <>
      <path
        d={`M ${cx - torsoHalf} ${torsoBottom} C ${cx - torsoHalf} ${midY}, ${cx - torsoHalf * 0.45} ${neckY}, ${cx} ${neckY} C ${cx + torsoHalf * 0.45} ${neckY}, ${cx + torsoHalf} ${midY}, ${cx + torsoHalf} ${torsoBottom}`}
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
        className="text-ink-2"
      />
      <circle cx={cx} cy={headY} r={r} stroke="currentColor" strokeWidth="2.5" fill="none" className="text-ink-2" />
      <path
        d={`M ${cx - r} ${headY} A ${r} ${r} 0 0 1 ${cx + r} ${headY} Q ${cx + r * 0.35} ${headY + 2.5} ${cx - r * 0.15} ${headY + 2} Q ${cx - r * 0.7} ${headY + 1} ${cx - r} ${headY} Z`}
        fill="currentColor"
        className="text-ink-2"
      />
      <path
        d={`M ${cx - r + 0.5} ${headY + 1} C ${cx - r - 2.5} ${headY + 8} ${cx - r - 2} ${headY + 16} ${cx - r + 3} ${headY + 20} C ${cx - r + 5} ${headY + 15} ${cx - r + 3.5} ${headY + 8} ${cx - r + 4} ${headY + 2} Z`}
        fill="currentColor"
        className="text-ink-2"
      />
      <path
        d={`M ${cx + r - 0.5} ${headY + 1} C ${cx + r + 2.5} ${headY + 8} ${cx + r + 2} ${headY + 16} ${cx + r - 3} ${headY + 20} C ${cx + r - 5} ${headY + 15} ${cx + r - 3.5} ${headY + 8} ${cx + r - 4} ${headY + 2} Z`}
        fill="currentColor"
        className="text-ink-2"
      />
      <path
        d={`M ${cx + 1} ${headY - r - 1} Q ${cx + 4} ${headY - r - 6} ${cx + 7} ${headY - r - 3}`}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
        className="text-ink-2"
      />
      <Face cx={cx} cy={headY} />
    </>
  );
}

function Arm({ d }: { d: string }) {
  return (
    <path d={d} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" fill="none" className="text-ink-2" />
  );
}

function Phone({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const s = Math.min(w, h) * 0.22;
  return (
    <>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={Math.min(6, w * 0.25)}
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
        fill="none"
        className="text-ink-2"
      />
      <path
        d={`M ${cx - s * 0.5} ${cy - s} L ${cx - s * 0.5} ${cy + s} L ${cx + s} ${cy} Z`}
        fill="currentColor"
        fillOpacity="0.55"
        className="text-ink-3"
      />
    </>
  );
}

function Spark({ cx, cy, r = 6, children }: { cx: number; cy: number; r?: number; children?: ReactNode }) {
  const ri = r * 0.28;
  return (
    <path
      d={`M ${cx} ${cy - r} L ${cx + ri} ${cy - ri} L ${cx + r} ${cy} L ${cx + ri} ${cy + ri} L ${cx} ${cy + r} L ${cx - ri} ${cy + ri} L ${cx - r} ${cy} L ${cx - ri} ${cy - ri} Z`}
      fill="currentColor"
      className="text-accent"
    >
      {children}
    </path>
  );
}

function Heart({ cx, cy, s = 7, className = "text-accent", children }: { cx: number; cy: number; s?: number; className?: string; children?: ReactNode }) {
  return (
    <path
      d={`M ${cx - s} ${cy - 0.75 * s} A ${0.5 * s} ${0.5 * s} 0 0 1 ${cx} ${cy - 0.75 * s} A ${0.5 * s} ${0.5 * s} 0 0 1 ${cx + s} ${cy - 0.75 * s} Q ${cx + s} ${cy} ${cx} ${cy + 0.75 * s} Q ${cx - s} ${cy} ${cx - s} ${cy - 0.75 * s} Z`}
      fill="currentColor"
      className={className}
    >
      {children}
    </path>
  );
}

function PriceTag({ cx, cy, s = 8, tone = "text-ink-2" }: { cx: number; cy: number; s?: number; tone?: string }) {
  return (
    <>
      <path
        d={`M ${cx - s} ${cy} L ${cx - s * 0.3} ${cy - s * 0.7} L ${cx + s} ${cy - s * 0.7} L ${cx + s} ${cy + s * 0.7} L ${cx - s * 0.3} ${cy + s * 0.7} Z`}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        fill="none"
        className={tone}
      />
      <circle cx={cx - s * 0.35} cy={cy} r={s * 0.16} fill="currentColor" className={tone} />
    </>
  );
}

function DiscoverScene({ animate, progress }: { animate: boolean; progress?: number }) {
  const dot = progress != null ? pointOnPath(progress) : null;
  return (
    <>
      <Creator cx={34} headY={60} torsoBottom={100} />
      <Arm d="M 48 80 C 52 80, 55 78, 58 76" />
      <Phone x={52} y={66} w={18} h={30} />
      <path
        d={JOURNEY_D}
        stroke="currentColor"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="2 7"
        className="text-ink-3"
      />
      <rect
        x="72"
        y="42"
        width="14"
        height="20"
        rx="3"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        fill="none"
        className="text-ink-3"
      />
      <Heart cx={64} cy={50} s={4} className="text-ink-3" />
      <circle cx="61" cy="64" r="3" fill="currentColor" className="text-ink-2" />
      {animate && progress == null ? (
        <circle r="3" fill="currentColor" className="text-ink">
          <animateMotion dur="2.4s" repeatCount="indefinite" path={JOURNEY_D} />
        </circle>
      ) : null}
      <Spark cx={94} cy={24} r={6}>
        {animate ? <Pulse /> : null}
      </Spark>
      {dot && !animate ? (
        <circle
          data-progress-dot
          cx={dot.x}
          cy={dot.y}
          r="4.5"
          fill="currentColor"
          className="text-ink transition-all duration-state ease-calm"
        />
      ) : null}
    </>
  );
}

function UploadScene({ animate }: { animate: boolean }) {
  return (
    <>
      <Creator cx={44} headY={50} torsoBottom={100} />
      <Arm d="M 58 70 C 63 70, 67 68, 70 66" />
      <path
        data-path
        d="M71 34 h16 a6 6 0 0 1 6 6 v26 a6 6 0 0 1 -6 6 h-16 a6 6 0 0 1 -6 -6 v-26 a6 6 0 0 1 6 -6 z"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
        fill="none"
        className="text-ink-2"
      />
      <path d="M76 46 L76 60 L88 53 Z" fill="currentColor" fillOpacity="0.55" className="text-ink-3" />
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-accent">
        <path d="M80 28 L80 14" />
        <path d="M74 20 L80 13.5 L86 20" />
        {animate ? <Pulse /> : null}
      </g>
      <path d="M70 24 l-5 2 M90 24 l5 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-ink-3" />
    </>
  );
}

function SearchScene({ animate }: { animate: boolean }) {
  return (
    <>
      <Creator cx={40} headY={48} torsoBottom={98} />
      <Arm d="M 52 68 C 57 68, 62 67, 66 66" />
      <circle cx="80" cy="58" r="15" stroke="currentColor" strokeWidth="2.5" fill="none" className="text-ink-2" />
      <path d="M90.5 68.5 L100 78" stroke="currentColor" strokeWidth="4" strokeLinecap="round" className="text-ink-2" />
      <path d="M76 52 L76 64 L87 58 Z" fill="currentColor" fillOpacity="0.55" className="text-ink-3" />
      <Spark cx={96} cy={40} r={5}>
        {animate ? <Pulse /> : null}
      </Spark>
      <path
        d="M22 30 L23.2 32.8 L26 34 L23.2 35.2 L22 38 L20.8 35.2 L18 34 L20.8 32.8 Z"
        fill="currentColor"
        fillOpacity="0.7"
        className="text-ink-3"
      />
    </>
  );
}

function SavedScene({ animate }: { animate: boolean }) {
  return (
    <>
      <Creator cx={46} headY={44} torsoBottom={96} />
      <Arm d="M 58 62 C 61 62, 63 61, 64 60" />
      <rect
        x="62"
        y="40"
        width="26"
        height="40"
        rx="5"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinejoin="round"
        fill="none"
        className="text-ink-2"
      />
      <path d="M70 56 L70 68 L82 62 Z" fill="currentColor" fillOpacity="0.55" className="text-ink-3" />
      <path d="M78 36 h10 v20 l-5 -4 l-5 4 z" fill="currentColor" strokeLinejoin="round" className="text-accent">
        {animate ? <Pulse /> : null}
      </path>
      <Heart cx={94} cy={86} s={4} className="text-ink-3" />
    </>
  );
}

function InboxScene({ animate }: { animate: boolean }) {
  return (
    <>
      <Creator cx={60} headY={54} torsoBottom={100} torsoHalf={23} />
      <Heart cx={32} cy={38} s={8} className="text-accent">
        {animate ? <Pulse /> : null}
      </Heart>
      <path
        d="M82 34 h14 a4 4 0 0 1 4 4 v6 a4 4 0 0 1 -4 4 h-6 l-4 4 v-4 h-4 a4 4 0 0 1 -4 -4 v-6 a4 4 0 0 1 4 -4 z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
        fill="none"
        className="text-ink-3"
      />
      <circle cx="40" cy="72" r="2" fill="currentColor" className="text-ink-3" />
      <circle cx="86" cy="70" r="2" fill="currentColor" className="text-ink-3" />
      <circle cx="26" cy="58" r="1.6" fill="currentColor" className="text-ink-3" />
    </>
  );
}

function ProfileScene({ animate }: { animate: boolean }) {
  return (
    <>
      <circle cx="60" cy="58" r="42" stroke="currentColor" strokeOpacity="0.5" strokeWidth="2" fill="none" className="text-ink-3" />
      <Creator cx={60} headY={44} torsoBottom={92} torsoHalf={24} />
      <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="text-accent">
        <path d="M88 26 v12" />
        <path d="M82 32 h12" />
        {animate ? <Pulse /> : null}
      </g>
    </>
  );
}

function CompareScene({ animate }: { animate: boolean }) {
  return (
    <>
      <Creator cx={60} headY={40} torsoBottom={92} />
      <Arm d="M 48 60 C 42 62, 36 63, 32 64" />
      <Arm d="M 72 60 C 78 62, 84 63, 88 64" />
      <PriceTag cx={26} cy={66} s={8} tone="text-ink-3" />
      <PriceTag cx={94} cy={66} s={8} tone="text-ink-2" />
      <Spark cx={94} cy={46} r={5}>
        {animate ? <Pulse /> : null}
      </Spark>
    </>
  );
}

export function DiscoveryPath({
  size = 120,
  animate = true,
  progress,
  variant = "path",
  className,
}: DiscoveryPathProps) {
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
      {variant === "path" ? <DiscoverScene animate={animate} progress={progress} /> : null}
      {variant === "upload" ? <UploadScene animate={animate} /> : null}
      {variant === "search" ? <SearchScene animate={animate} /> : null}
      {variant === "saved" ? <SavedScene animate={animate} /> : null}
      {variant === "inbox" ? <InboxScene animate={animate} /> : null}
      {variant === "profile" ? <ProfileScene animate={animate} /> : null}
      {variant === "compare" ? <CompareScene animate={animate} /> : null}
    </svg>
  );
}
