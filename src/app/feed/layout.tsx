import { headers } from "next/headers";
import { enforceFlow } from "@/lib/flow/server";

export const dynamic = "force-dynamic";

/**
 * /feed sits outside the (main) route group, so it needs its own gate  - 
 * otherwise it is the one route a user with unfinished required onboarding can
 * still reach, which is exactly the bypass this repair closes.
 */
export default async function FeedLayout({ children }: { children: React.ReactNode }) {
  const pathname = (await headers()).get("x-pathname") ?? "/feed";
  await enforceFlow(pathname);
  return <>{children}</>;
}
