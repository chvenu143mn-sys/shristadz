"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function OnlineRetry() {
  const router = useRouter();
  useEffect(() => {
    const onOnline = () => router.refresh();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [router]);
  return null;
}
