import { cn } from "@/utils/cn";
import { ChevronDown } from "lucide-react";
import "@/features/ui/ui.css";

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  error?: string;
};

export function Select({ label, error, className, id, children, ...rest }: SelectProps) {
  const fieldId = id || rest.name;
  return (
    <div className="ui-input-wrap">
      {label && (
        <label htmlFor={fieldId} className="ui-label">
          {label}
        </label>
      )}
      <div style={{ position: "relative" }}>
        <select
          id={fieldId}
          className={cn("ui-input", error && "ui-input--error", className)}
          style={{ appearance: "none", paddingRight: 40 } as React.CSSProperties}
          {...rest}
        >
          {children}
        </select>
        <ChevronDown size={18} style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "var(--ui-ink3)", pointerEvents: "none" }} />
      </div>
      {error && <p className="ui-error">{error}</p>}
    </div>
  );
}