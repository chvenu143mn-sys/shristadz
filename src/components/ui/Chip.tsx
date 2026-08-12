import { cn } from "@/utils/cn";

type ChipProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  selected?: boolean;
};

export function Chip({ selected = false, className, children, ...rest }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-label transition-colors duration-state ease-calm",
        selected
          ? "border-transparent bg-accent-soft text-accent"
          : "border-line bg-surface text-ink-2 hover:text-ink hover:bg-surface-2",
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}