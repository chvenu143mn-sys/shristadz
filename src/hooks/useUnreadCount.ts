"use client";

import { useContext, useEffect } from "react";
import {
  UnreadCountContext,
  UnreadCountSubscribeContext,
} from "@/providers/unread-count-provider";

export function useUnreadCount() {
  const value = useContext(UnreadCountContext);
  const subscribe = useContext(UnreadCountSubscribeContext);

  useEffect(() => {
    if (!subscribe) return;
    return subscribe();
  }, [subscribe]);

  return value ?? { count: 0 };
}
