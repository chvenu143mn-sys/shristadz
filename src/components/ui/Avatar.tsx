import { cn } from "@/utils/cn";
import { OptimizedImage } from "./OptimizedImage";
import { optimizedImageUrl } from "@/lib/image";

type AvatarProps = {
  src?: string;
  alt: string;
  size?: number;
  ring?: boolean;
  className?: string;
};

export function Avatar({ src, alt, size = 40, ring = false, className }: AvatarProps) {
  const px = `${size}px`;
  const cdnSrc = src ? optimizedImageUrl(src, { width: size, height: size, fit: "cover" }) : src;
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-2 text-ink-2",
        ring && "ring-2 ring-white/30 ring-offset-2 ring-offset-bg",
        className
      )}
      style={{ width: px, height: px }}
    >
      {cdnSrc ? (
        <OptimizedImage
          src={cdnSrc}
          alt={alt}
          width={size}
          height={size}
          srcSet={
            cdnSrc !== src
              ? `${optimizedImageUrl(src!, { width: size * 2, height: size * 2, fit: "cover" })} 2x`
              : undefined
          }
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="font-semibold text-ink" style={{ fontSize: Math.max(12, size * 0.4) }}>
          {alt.slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  );
}
