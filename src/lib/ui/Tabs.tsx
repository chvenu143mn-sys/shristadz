import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";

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
    <div role="tablist" className={cn(variant === "pill" ? "ui-tabs--pill" : "ui-tabs", className)}>
      {tabs.map(tab => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={value === tab.value}
          onClick={() => onChange(tab.value)}
          className={cn(
            "ui-tab",
            variant === "pill"
              ? value === tab.value ? "ui-tab--pill ui-tab--pillOn" : "ui-tab--pill ui-tab--pillOff"
              : value === tab.value ? "ui-tab--line ui-tab--lineOn" : "ui-tab--line ui-tab--lineOff"
          )}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}