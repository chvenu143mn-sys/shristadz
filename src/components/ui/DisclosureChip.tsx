import { Handshake, Link2, ShoppingBag } from "lucide-react";
import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";

const META = {
  PAID_PARTNERSHIP: { short: "Paid", full: "Paid partnership", Icon: Handshake },
  AFFILIATE: { short: "Affiliate", full: "Affiliate link", Icon: Link2 },
  SELF_PURCHASED: { short: "Self-bought", full: "Bought it myself", Icon: ShoppingBag },
} as const;

export type DisclosureValue = keyof typeof META;

export function isDisclosure(v: unknown): v is DisclosureValue {
  return typeof v === "string" && v in META;
}

export function DisclosureChip({
  value,
  variant = "overlay",
  short = true,
  withIcon = true,
  className,
}: {
  value: string | null | undefined;
  variant?: "overlay" | "surface";
  short?: boolean;
  withIcon?: boolean;
  className?: string;
}) {
  if (!isDisclosure(value)) return null;
  const { short: s, full, Icon } = META[value];
  return (
    <span className={cn("ui-disclosure", variant === "overlay" ? "ui-disclosure--overlay" : "ui-disclosure--surface", className)}>
      {withIcon && <Icon size={10} strokeWidth={1.75} />}
      {short ? s : full}
    </span>
  );
}
