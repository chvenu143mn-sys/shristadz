import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database.types";

export type AdminAlertType = "REPORT_UPDATE" | "MODERATION" | "ACCOUNT_UPDATE";

const PLAN_NAMES: Record<string, string> = {
  FREE: "Free",
  PRO: "Creator Silver",
  GOLD: "Creator Gold",
  ELITE: "Elite",
};

export function planLabel(plan: string | null | undefined): string {
  return PLAN_NAMES[plan ?? "FREE"] ?? "Free";
}

export type AlertInput = {
  userId: string;
  type: AdminAlertType;
  title: string;
  body: string;
  data?: Record<string, unknown>;
};

type AlertRow = Omit<AlertInput, "data"> & {
  id: string;
  isRead: boolean;
  data: Json;
};

function toJsonObject(value: Record<string, unknown>): Json {
  return JSON.parse(JSON.stringify(value) ?? "{}") as Json;
}

function toRow(input: AlertInput): AlertRow {
  return {
    id: crypto.randomUUID(),
    userId: input.userId,
    type: input.type,
    title: input.title.slice(0, 120),
    body: input.body.slice(0, 500),
    isRead: false,
    data: toJsonObject(input.data ?? {}),
  };
}

const CHUNK = 500;

export async function notifyUsers(inputs: AlertInput[]): Promise<boolean> {
  if (inputs.length === 0) return true;
  try {
    const admin = createAdminClient();
    const rows = inputs.map(toRow);
    for (let i = 0; i < rows.length; i += CHUNK) {
      const { error } = await admin.from("Notification").insert(rows.slice(i, i + CHUNK));
      if (error) {
        console.error("[notify] insert failed:", error.message);
        return false;
      }
    }
    return true;
  } catch (err) {
    console.error("[notify] failed:", err);
    return false;
  }
}

export async function notifyUser(input: AlertInput): Promise<boolean> {
  return notifyUsers([input]);
}

export function videoStatusAlert(
  status: string,
  videoTitle: string | null
): { title: string; body: string } | null {
  const t = (videoTitle || "Untitled video").slice(0, 140);
  switch (status) {
    case "PUBLISHED":
      return {
        title: "Your video is live",
        body: `"${t}" passed review and is now live on Getnayi.`,
      };
    case "REMOVED":
      return {
        title: "Video removed",
        body: `"${t}" was removed because it doesn't meet our community guidelines.`,
      };
    case "REJECTED":
      return {
        title: "Video not approved",
        body: `"${t}" wasn't approved this time. You can edit and upload it again.`,
      };
    default:
      return null;
  }
}

export function reportStatusAlert(status: "RESOLVED" | "DISMISSED"): {
  title: string;
  body: string;
} {
  return status === "RESOLVED"
    ? {
        title: "Report reviewed",
        body: "Thanks for the report  -  we reviewed it and took action.",
      }
    : {
        title: "Report reviewed",
        body: "Thanks for the report  -  we reviewed it and no action was needed.",
      };
}

export function commentAlert(
  action: "removed" | "restored",
  text: string | null
): { title: string; body: string } {
  if (action === "restored") {
    return { title: "Comment restored", body: "Your comment is back and visible again." };
  }
  const raw = (text ?? "").slice(0, 80);
  const snippet = raw ? `"${raw}${(text ?? "").length > 80 ? "…" : ""}" ` : "";
  return {
    title: "Comment removed",
    body: `Your comment ${snippet}was removed for not meeting our community guidelines.`,
  };
}

export function dealStatusAlert(
  status: string,
  dealTitle: string | null
): { title: string; body: string } | null {
  const t = (dealTitle || "Untitled deal").slice(0, 140);
  switch (status) {
    case "ACTIVE":
      return {
        title: "Your deal is live",
        body: `"${t}" passed review and is now visible on Getnayi.`,
      };
    case "ARCHIVED":
      return {
        title: "Deal archived",
        body: `"${t}" was archived and is no longer shown to shoppers.`,
      };
    case "DRAFT":
      return {
        title: "Deal saved as draft",
        body: `"${t}" is back in draft  -  edit and resubmit when ready.`,
      };
    default:
      return null;
  }
}
