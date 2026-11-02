import { headers } from "next/headers";
import { TempSplashWorkbench } from "./TempSplashWorkbench";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{
    view?: string;
    variant?: string;
    duration?: string;
    stage?: string;
  }>;
}

export default async function TempSplashPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = searchParams ? await searchParams : {};
  const headerList = await headers();
  const userAgent = headerList.get("user-agent") || "";
  const isMobileUa = /iPhone|iPad|iPod|Android|webOS|BlackBerry|IEMobile|Opera Mini/i.test(userAgent);

  const forcedView = typeof params.view === "string" ? params.view.toLowerCase() : undefined;
  const initialDevice: "mobile" | "desktop" =
    forcedView === "mobile"
      ? "mobile"
      : forcedView === "desktop"
      ? "desktop"
      : isMobileUa
      ? "mobile"
      : "desktop";

  const forcedVariant = typeof params.variant === "string" ? params.variant.toLowerCase() : "";
  const initialVariant =
    forcedVariant === "icon3d" || forcedVariant === "video"
      ? (forcedVariant as "icon3d" | "video")
      : "master";

  const forcedDuration = typeof params.duration === "string" ? params.duration : "";
  const initialDuration =
    forcedDuration === "800"
      ? 800
      : forcedDuration === "2400"
      ? 2400
      : 1400;

  const forcedStage = typeof params.stage === "string" ? params.stage : "";
  const initialStage = forcedStage === "completed" ? "completed" : "running";

  return (
    <TempSplashWorkbench
      initialDevice={initialDevice}
      initialVariant={initialVariant}
      initialDuration={initialDuration}
      initialStage={initialStage}
    />
  );
}
