import type { LucideIcon } from "lucide-react";
import { cn } from "@/utils/cn";
import { Button } from "@/lib/ui/Button";

type SuccessStateProps = {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Shorter than a full viewport - for a confirmation inside an existing shell. */
  compact?: boolean;
  className?: string;
};

export function SuccessState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  compact = false,
  className,
}: SuccessStateProps) {
  return (
    <div
      role="status"
      className={cn(
        "flex w-full flex-col items-center justify-center gap-3 px-6 text-center",
        compact ? "min-h-[40dvh] py-10" : "min-h-[60dvh] py-16",
        className
      )}
    >
      {Icon ? (
        <Icon size={24} strokeWidth={1.75} className="text-success" aria-hidden="true" />
      ) : null}
      <h2 className="text-headline text-ink">{title}</h2>
      <p className="max-w-[280px] text-body text-ink-3">{description}</p>
      {actionLabel && onAction && (
        <Button variant="primary" size="md" onClick={onAction} className="mt-3">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
