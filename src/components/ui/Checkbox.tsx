import { cn } from "@/utils/cn";
import { Check } from "lucide-react";

type CheckboxProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: string;
  className?: string;
};

export function Checkbox({ checked, onCheckedChange, label, className }: CheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onCheckedChange(!checked)}
      className={cn("inline-flex items-center gap-2.5", className)}
    >
      <span
        className={cn(
          "flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors duration-state ease-calm",
          checked
            ? "border-accent bg-accent text-accent-ink"
            : "border-line-strong bg-surface text-transparent hover:border-accent"
        )}
      >
        <Check size={13} strokeWidth={3} />
      </span>
      {label && <span className="text-body text-ink">{label}</span>}
    </button>
  );
}