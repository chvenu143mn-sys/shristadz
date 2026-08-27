import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";

type ChipProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  selected?: boolean;
};

export function Chip({ selected = false, className, children, ...rest }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn("ui-chip", selected ? "ui-chip--on" : "ui-chip--off", className)}
      {...rest}
    >
      {children}
    </button>
  );
}