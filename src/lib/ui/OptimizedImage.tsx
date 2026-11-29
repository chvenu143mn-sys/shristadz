"use client";

import { useState } from "react";
import { cn } from "@/utils/cn";
import { responsiveSrcSet } from "@/lib/image";
import { useConstrainedNetwork } from "@/lib/network-quality";

export const DARK_PLACEHOLDER =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAoKCgAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==";

type OptimizedImageProps = {
  src: string;
  alt?: string;
  width?: number;
  height?: number;
  sizes?: string;
  srcSet?: string;
  priority?: boolean;
  className?: string;
  aspectRatio?: string;
};

export function OptimizedImage({
  src,
  alt = "",
  width,
  height,
  sizes,
  srcSet,
  priority = false,
  className,
  aspectRatio,
}: OptimizedImageProps) {
  const [loaded, setLoaded] = useState(false);
  const constrained = useConstrainedNetwork();

  if (!src) return null;

  // Industry-standard responsive images: when the caller didn't provide an
  // explicit srcset, generate one from the Bunny optimizer at common widths
  // (webp, quality 85). Fall back to a sensible `sizes` hint so browsers pick
  // the right candidate instead of downloading the largest image.
  //
  // On a constrained connection (Save-Data, 2G, or <0.3 Mbps) the candidate
  // ladder collapses to the two smallest widths at a lower quality, so a
  // gallery page costs a fraction of the bytes instead of behaving identically
  // to gigabit. `priority` images keep eager/high — they are the LCP element.
  const effectiveSrcSet =
    srcSet ||
    responsiveSrcSet(
      src,
      constrained
        ? { widths: [240, 480], quality: 55 }
        : { widths: [320, 480, 640, 960, 1280], quality: 85 }
    );
  const effectiveSizes =
    sizes ||
    (constrained
      ? "min(480px, 100vw)"
      : "(max-width: 767px) 100vw, (max-width: 1023px) 50vw, 33vw");

  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src}
      alt={alt}
      width={width}
      height={height}
      sizes={effectiveSizes}
      srcSet={effectiveSrcSet || undefined}
      decoding={priority ? "sync" : "async"}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={constrained && !priority ? "low" : priority ? "high" : "auto"}
      onLoad={() => setLoaded(true)}
      style={{
        backgroundImage: `url(${DARK_PLACEHOLDER})`,
        backgroundSize: "cover",
      }}
      className={cn(
        "h-full w-full object-cover transition-opacity duration-300 ease-out",
        loaded ? "opacity-100" : "opacity-0",
        className
      )}
    />
  );

  if (aspectRatio) {
    return (
      <div
        className="relative w-full overflow-hidden bg-surface-2"
        style={{ aspectRatio }}
      >
        {img}
      </div>
    );
  }

  return img;
}
