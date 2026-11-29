import { AlertTriangle } from "lucide-react";
import { Button } from "@/lib/ui/Button";
import { cn } from "@/utils/cn";

type AdminLoadErrorProps = {
  title?: string;
  description?: string;
  onRetry?: () => void;
  /** Tightens the vertical rhythm for cards nested inside a page section. */
  compact?: boolean;
  className?: string;
};

/**
 * The admin panel equivalent of the main app's LoadError: every data-load
 * failure gets a visible state and a retry target. Before this existed the
 * dominant pattern was `catch (err) { console.error(err) }`, so a failed fetch
 * rendered as an empty table that read as "nothing to moderate".
 */
export function AdminLoadError({
  title = "Couldn't load this data",
  description = "The request failed. Check your connection and try again.",
  onRetry,
  compact = false,
  className,
}: AdminLoadErrorProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex w-full flex-col items-center justify-center gap-3 rounded-rlg border border-line bg-surface px-6 text-center",
        compact ? "py-8" : "py-16",
        className
      )}
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-2 text-error">
        <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="text-body font-semibold text-ink">{title}</h2>
        <p className="max-w-[360px] text-label text-ink-2">{description}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-1">
          Try again
        </Button>
      )}
    </div>
  );
}
