"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function Home() {
  const router = useRouter();
  
  useEffect(() => {
    // Go directly to feed, no onboarding
    router.replace("/feed");
  }, [router]);
  
  return null;
}
