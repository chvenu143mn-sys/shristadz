import { noindexMetadata } from "@/lib/seo";

import HistoryClient from "./HistoryClient";

export const dynamic = "force-dynamic";

export const metadata = noindexMetadata("Policy history");

export default function LegalHistoryPage() {
  return <HistoryClient />;
}
