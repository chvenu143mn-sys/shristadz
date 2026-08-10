"use client";

import { useCallback, useState, Suspense, useMemo } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useFeed, transformApiVideo } from "@/hooks";
import { VideoFeed } from "@/features/feed/components/VideoFeed";
import { FeedTabs } from "@/features/feed/components/FeedTabs";

const ProductSheet = dynamic(() => import("@/features/feed/components/ProductSheet").then((m) => m.ProductSheet), { ssr: false });
const CommentsSheet = dynamic(() => import("@/features/feed/components/CommentsSheet").then((m) => m.CommentsSheet), { ssr: false });
const ReportSheet = dynamic(() => import("@/features/feed/components/ReportSheet").then((m) => m.ReportSheet), { ssr: false });
const ShareSheet = dynamic(() => import("@/components/ShareSheet").then((m) => m.ShareSheet), { ssr: false });

function FeedContent({
  initialVideos,
  initialViewerId,
}: {
  initialVideos: unknown[];
  initialViewerId: string | null;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const focusId = params.get("v") ?? undefined;
  const [mode, setMode] = useState<"following" | "foryou">("foryou");
  const [category, setCategory] = useState("all");
  const [shareFor, setShareFor] = useState<{ title: string; url: string } | null>(null);
  const [productFor, setProductFor] = useState<string | null>(null);
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const { items: apiItems, loading, loadingMore, hasMore, viewerId, loadMore } = useFeed(mode === "following" ? "following" : category, {
    initialItems: initialVideos.map(transformApiVideo),
    initialViewerId,
  });
  const items = useMemo(() => (apiItems.length > 0 ? apiItems : []), [apiItems]);
  const activeProduct = items.find((v: any) => v.id === productFor)?.product ?? null;
  const activeCreatorName = items.find((v: any) => v.id === commentsFor)?.creator?.displayName ?? "";
  const openProduct = useCallback((id: string) => setProductFor(id), []);
  const openComments = useCallback((id: string) => setCommentsFor(id), []);
  const openReport = useCallback((id: string) => setReportFor(id), []);
  const openShare = useCallback(() => {
    const first = items[0];
    if (!first) return;
    setShareFor({ title: first.caption || "Getnayi video", url: window.location.href });
  }, [items]);

  const handleModeChange = useCallback(
    (next: "following" | "foryou") => {
      if (next === "following" && !viewerId) {
        router.push("/login");
        return;
      }
      setMode(next);
    },
    [viewerId, router]
  );

  if (loading && apiItems.length === 0) {
    return (
      <main className="flex h-[100dvh] items-center justify-center bg-bg text-ink">
        <p className="text-body text-ink-2">Loading feed...</p>
      </main>
    );
  }

  if (!loading && apiItems.length === 0) {
    return (
      <main className="flex h-[100dvh] flex-col items-center justify-center gap-3 bg-bg px-6 text-center text-ink">
        {mode === "following" ? (
          <>
            <p className="text-headline">Nothing from creators you follow yet</p>
            <p className="text-body text-ink-2">
              Follow creators you like and their videos will show up here.
            </p>
            <button
              type="button"
              onClick={() => setMode("foryou")}
              className="mt-2 rounded-full bg-surface-2 border border-line px-5 py-2.5 text-label font-semibold text-ink transition-colors duration-state ease-calm hover:bg-white/12"
            >
              Explore videos
            </button>
          </>
        ) : (
          <>
            <p className="text-headline">No videos yet</p>
            <p className="text-body text-ink-2">Be the first to upload a video to the feed.</p>
          </>
        )}
      </main>
    );
  }

  return (
    <main className="relative h-[100dvh] overflow-hidden">
      <FeedTabs
        mode={mode}
        onModeChange={handleModeChange}
        active={category}
        onChange={setCategory}
        onMore={openShare}
      />
      <VideoFeed
        items={items}
        focusId={focusId}
        viewerId={viewerId}
        hasMore={hasMore}
        loadingMore={loadingMore}
        categoryKey={mode === "following" ? "following" : category}
        onLoadMore={loadMore}
        onProductTap={openProduct}
        onCommentsTap={openComments}
        onReport={openReport}
      />
      <ProductSheet product={activeProduct} onOpenChange={() => setProductFor(null)} />
      <CommentsSheet videoId={commentsFor} creatorName={activeCreatorName} onOpenChange={() => setCommentsFor(null)} />
      <ReportSheet videoId={reportFor} onOpenChange={() => setReportFor(null)} />
      <ShareSheet
        open={!!shareFor}
        onOpenChange={(o) => !o && setShareFor(null)}
        title={shareFor?.title ?? ""}
        url={shareFor?.url ?? ""}
        onReport={shareFor ? () => setReportFor(items[0]?.id ?? null) : undefined}
      />
    </main>
  );
}

export function FeedClient({
  initialVideos,
  viewerId,
}: {
  initialVideos: unknown[];
  viewerId: string | null;
}) {
  return (
    <Suspense fallback={null}>
      <FeedContent initialVideos={initialVideos} initialViewerId={viewerId} />
    </Suspense>
  );
}
