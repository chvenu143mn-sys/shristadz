import { cn } from "@/utils/cn";
import { ChevronDown } from "lucide-react";

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  error?: string;
};

export function Select({ label, error, className, id, children, ...rest }: SelectProps) {
  const fieldId = id || rest.name;
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={fieldId} className="text-label text-ink-2">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          id={fieldId}
          className={cn(
            "h-11 w-full appearance-none rounded-rmd border border-line bg-surface px-4 pr-10 text-body text-ink",
            "focus:border-accent focus:ring-2 focus:ring-accent-soft focus:outline-none",
            error && "border-error",
            className
          )}
          {...rest}
        >
          {children}
        </select>
        <ChevronDown
          size={18}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-3"
        />
      </div>
      {error && <p className="text-micro text-error">{error}</p>}
    </div>
  );
}