"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { syncRoleForPath } from "@/lib/flow/client-role";

export function useFlowRole(): { role: string | null; loading: boolean } {
  const pathname = usePathname();
  const [role, setRole] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void syncRoleForPath().then((next) => {
      if (cancelled) return;
      setRole(next);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return { role, loading };
}
