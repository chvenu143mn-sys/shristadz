import { Handshake, Link2, ShoppingBag } from "lucide-react";
import { cn } from "@/utils/cn";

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
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-micro font-medium backdrop-blur-md",
        variant === "overlay"
          ? "border border-white/20 bg-black/40 text-white"
          : "border border-line bg-surface-2 text-ink-2",
        className
      )}
    >
      {withIcon && <Icon size={10} strokeWidth={1.75} />}
      {short ? s : full}
    </span>
  );
}
