"use client";

import { useCallback, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useFeed } from "@/hooks";
import { VideoFeed } from "@/features/feed/components/VideoFeed";
import { ProductSheet } from "@/features/feed/components/ProductSheet";
import { CommentsSheet } from "@/features/feed/components/CommentsSheet";
import { ReportSheet } from "@/features/feed/components/ReportSheet";

function FeedContent() {
  const params = useSearchParams();
  const focusId = params.get("v") ?? undefined;
  const [productFor, setProductFor] = useState<string | null>(null);
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const { items: apiItems, loading } = useFeed("all");
  const items = apiItems.length > 0 ? apiItems : [];
  const activeProduct = items.find((v: any) => v.id === productFor)?.product ?? null;
  const activeCreatorName = items.find((v: any) => v.id === commentsFor)?.creator?.displayName ?? "";
  const openProduct = useCallback((id: string) => setProductFor(id), []);
  const openComments = useCallback((id: string) => setCommentsFor(id), []);
  const openReport = useCallback((id: string) => setReportFor(id), []);

  if (loading && apiItems.length === 0) return null;

  return (
    <main className="relative h-[100dvh] overflow-hidden">
      <VideoFeed items={items} focusId={focusId} onProductTap={openProduct} onCommentsTap={openComments} onReport={openReport} />
      <ProductSheet product={activeProduct} onOpenChange={() => setProductFor(null)} />
      <CommentsSheet videoId={commentsFor} creatorName={activeCreatorName} onOpenChange={() => setCommentsFor(null)} />
      <ReportSheet videoId={reportFor} onOpenChange={() => setReportFor(null)} />
    </main>
  );
}

export default function FeedPage() {
  return (
    <Suspense fallback={null}>
      <FeedContent />
    </Suspense>
  );
}
