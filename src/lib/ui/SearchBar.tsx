import { cn } from "@/utils/cn";
import { Search, X } from "lucide-react";
import "@/features/ui/ui.css";

type SearchBarProps = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
};

export function SearchBar({ value, onChange, placeholder = "Search", className }: SearchBarProps) {
  return (
    <div className={cn("ui-root", className)} style={{ position: "relative" }}>
      <Search size={18} style={{ position: "absolute", left: 16, top: "50%", transform: "translateY(-50%)", color: "var(--ui-ink3)", pointerEvents: "none" }} />
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
        className="ui-searchbar"
      />
      {value && (
        <button type="button" aria-label="Clear search" onClick={() => onChange("")} className="ui-eye" style={{ right: 6 }}>
          <X size={18} />
        </button>
      )}
    </div>
  );
}