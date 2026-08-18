import { cn } from "@/utils/cn";

type SwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  className?: string;
};

export function Switch({ checked, onCheckedChange, label, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-state ease-calm",
        checked ? "bg-white" : "bg-surface-2",
        className
      )}
    >
      <span
        className={cn(
          "absolute h-5 w-5 rounded-full transition-transform duration-state ease-calm",
          checked ? "translate-x-6 bg-black" : "translate-x-1 bg-ink-2"
        )}
      />
    </button>
  );
}