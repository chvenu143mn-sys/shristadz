import { cn } from "@/utils/cn";
import { Search, X } from "lucide-react";

type SearchBarProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
};

export function SearchBar({ value, onChange, placeholder = "Search", className }: SearchBarProps) {
  return (
    <div className={cn("relative", className)}>
      <Search
        size={18}
        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-3"
      />
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
        className="h-11 w-full rounded-rmd border border-line bg-surface pl-11 pr-10 text-body text-ink placeholder:text-ink-3 focus:border-accent focus:ring-2 focus:ring-accent-soft focus:outline-none"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => onChange("")}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink"
        >
          <X size={18} />
        </button>
      )}
    </div>
  );
}