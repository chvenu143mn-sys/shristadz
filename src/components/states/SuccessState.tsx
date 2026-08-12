import type { LucideIcon } from "lucide-react";
import { cn } from "@/utils/cn";
import { Button } from "@/components/ui/Button";

type SuccessStateProps = {
  icon?: LucideIcon;
  illustration?: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
};

export function SuccessState({
  icon: Icon,
  illustration,
  title,
  description,
  actionLabel,
  onAction,
  className,
}: SuccessStateProps) {
  return (
    <div
      role="status"
      className={cn(
        "flex min-h-[60dvh] w-full flex-col items-center justify-center gap-3 px-6 py-16 text-center",
        className
      )}
    >
      {illustration ? (
        illustration
      ) : Icon ? (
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
