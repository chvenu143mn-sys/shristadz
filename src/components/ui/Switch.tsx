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
        checked ? "bg-accent" : "bg-surface-3",
        className
      )}
    >
      <span
        className={cn(
          "absolute h-5 w-5 rounded-full bg-white transition-transform duration-state ease-calm",
          checked ? "translate-x-6" : "translate-x-1"
        )}
      />
    </button>
  );
}