import { noindexMetadata } from "@/lib/seo";

import { VideosTab } from "../VideosTab";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Studio videos");

export default function WorkspaceVideosPage() {
  return <VideosTab />;
}
