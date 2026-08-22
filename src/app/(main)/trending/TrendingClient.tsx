"use client";

import { useRouter } from "next/navigation";
import { TrendingUp } from "lucide-react";
import { TopBar } from "@/components/ui/TopBar";
import type { Brand, Creator, Product, VideoPost } from "@/types";
import { formatCount, formatPrice } from "@/utils/format";
import { Avatar } from "@/components/ui/Avatar";
import { OptimizedImage } from "@/components/ui/OptimizedImage";
import { VerifiedBadge } from "@/components/ui/Badge";
import { DisclosureChip } from "@/components/ui/DisclosureChip";

type ProductWithVideo = Product & { videoId?: string };

export function TrendingClient({
  videos,
  products,
  creators,
  brands,
}: {
  videos: VideoPost[];
  products: ProductWithVideo[];
  creators: Creator[];
  brands: Brand[];
}) {
  const router = useRouter();
  const openVideo = (id: string) => router.push(`/feed?v=${id}`);

  const hasVideos = videos.length > 0;

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <TopBar title="Trending" showBack backHref="/discover" />

      {!hasVideos ? (
        <div className="flex flex-col items-center justify-center px-6 py-24 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-2">
            <TrendingUp size={24} strokeWidth={1.75} className="text-ink-3" />
          </span>
          <p className="mt-4 text-headline text-ink">Nothing trending yet</p>
          <p className="mt-1.5 text-body text-ink-3">
            Videos with the most likes land here first.
          </p>
        </div>
      ) : (
        <div className="space-y-8 pt-2">
          <section>
            <h2 className="mb-3 px-4 text-headline">Trending now</h2>
            <div className="grid grid-cols-2 gap-1.5 px-4">
              {videos.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => openVideo(v.id)}
                  className="group relative overflow-hidden rounded-rmd bg-surface-2 text-left"
                  style={{ aspectRatio: "3 / 4" }}
                >
                  <OptimizedImage
                    src={v.posterUrl}
                    alt=""
                    className="h-full w-full object-cover transition-transform duration-state ease-calm group-active:scale-[0.98]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                  <DisclosureChip value={v.disclosure} className="absolute left-2 top-2" />
                  <div className="absolute inset-x-0 bottom-0 p-2">
                    <div className="flex items-center gap-1.5">
                      <Avatar src={v.creator.avatarUrl} alt={v.creator.displayName} size={16} />
                      <span className="truncate text-micro text-ink-2">{v.creator.username}</span>
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-micro text-ink">{v.product.title}</p>
                    <p className="mt-0.5 text-micro tabular-nums text-ink-3">
                      {formatCount(v.likes)} likes
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {products.length > 0 && (
            <section>
              <h2 className="mb-3 px-4 text-headline">Trending products</h2>
              <div className="grid grid-cols-2 gap-3 px-4">
                {products.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => router.push(`/product/${p.id}`)}
                    className="overflow-hidden rounded-rmd border border-line bg-surface text-left transition-transform duration-state ease-calm active:scale-[0.98]"
                  >
                    <span className="block aspect-square w-full overflow-hidden bg-surface-2">
                      <OptimizedImage
                        src={p.imageUrl}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    </span>
                    <span className="block p-2.5">
                      <span className="block truncate text-caption font-semibold text-ink">
                        {p.title}
                      </span>
                      {p.brand && (
                        <span className="mt-0.5 block text-micro text-ink-3">{p.brand}</span>
                      )}
                      {p.price > 0 && (
                        <span className="mt-1.5 block text-body font-bold tabular-nums text-ink">
                          {formatPrice(p.price)}
                        </span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {creators.length > 0 && (
            <section>
              <h2 className="mb-3 px-4 text-headline">Top creators</h2>
              <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-1">
                {creators.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => router.push(`/creator/${c.id}`)}
                    className="flex w-[110px] shrink-0 flex-col items-center gap-2 text-center transition-transform duration-state ease-calm active:scale-95"
                  >
                    <Avatar src={c.avatarUrl} alt={c.displayName} size={56} />
                    <span className="flex items-center gap-1">
                      <span className="truncate text-caption font-semibold">
                        {c.displayName}
                      </span>
                      {c.verified && <VerifiedBadge size={10} />}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {brands.length > 0 && (
            <section>
              <h2 className="mb-3 px-4 text-headline">Top brands</h2>
              <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-1">
                {brands.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => router.push(`/brand/${b.id}`)}
                    className="flex w-[110px] shrink-0 flex-col items-center gap-2 text-center transition-transform duration-state ease-calm active:scale-95"
                  >
                    <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-line bg-surface-2">
                      <Avatar src={b.logoUrl} alt={b.name} size={40} />
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="truncate text-caption font-semibold">{b.name}</span>
                      {b.verified && <VerifiedBadge size={10} />}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </main>
  );
}
