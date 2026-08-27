import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";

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
      className={cn("ui-switch", checked ? "ui-switch--on" : "ui-switch--off", className)}
    >
      <span className="ui-switch-knob" />
    </button>
  );
}