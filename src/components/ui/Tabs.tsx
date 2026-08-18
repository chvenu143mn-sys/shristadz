import { cn } from "@/utils/cn";

type TabsProps<T extends string> = {
  tabs: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  variant?: "underline" | "pill";
  className?: string;
};

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  variant = "underline",
  className,
}: TabsProps<T>) {
  return (
    <div
      role="tablist"
      className={cn(
        "flex",
        variant === "pill" ? "gap-2 p-1" : "gap-0 border-b border-line",
        className
      )}
    >
      {tabs.map(tab => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={value === tab.value}
          onClick={() => onChange(tab.value)}
          className={cn(
            "text-label transition-colors duration-state ease-calm",
            variant === "pill"
              ? cn(
                  "h-9 rounded-full px-4",
                  value === tab.value
                    ? "bg-surface-2 text-ink font-semibold"
                    : "text-ink-2 hover:text-ink hover:bg-surface-2"
                )
              : cn(
                  "relative px-4 py-2.5",
                  value === tab.value
                    ? "text-ink font-semibold after:absolute after:bottom-0 after:left-0 after:h-0.5 after:w-full after:bg-ink"
                    : "text-ink-3 hover:text-ink-2"
                )
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}