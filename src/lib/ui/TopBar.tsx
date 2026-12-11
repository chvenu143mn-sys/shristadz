"use client"

import Link from "next/link";
import { ChevronLeft, Search, X, Loader2 } from "lucide-react";
import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";
import { colors } from "@/design-system";

type TopBarProps = {
  title?: string;
  titleImage?: string | null;
  showBack?: boolean;
  onBack?: () => void;
  backHref?: string;
  backLabel?: string;
  right?: React.ReactNode;
  loading?: boolean;
  variant?: "default" | "search";
  search?: {
    value: string;
    onChange: (v: string) => void;
    onClear?: () => void;
    onSubmit?: (value: string) => void;
    placeholder?: string;
    inputRef?: React.RefObject<HTMLInputElement | null>;
  };
  className?: string;
};

export function TopBar({
  title,
  titleImage,
  showBack,
  onBack,
  backHref,
  backLabel = "Back",
  right,
  loading,
  variant = "default",
  search,
  className,
}: TopBarProps) {
  const {
    value: searchValue,
    onChange: onSearchChange,
    onClear,
    onSubmit,
    placeholder,
    inputRef,
  } = search ?? {};

  return (
    <header className={cn(variant === "search" ? "ui-topbar ui-topbar--search" : "ui-topbar", className)}>
      {showBack &&
        (backHref ? (
          <Link href={backHref} aria-label={backLabel} className="ui-topbar-back">
            <ChevronLeft size={22} strokeWidth={2} />
          </Link>
        ) : (
          <button type="button" onClick={onBack} aria-label={backLabel} className="ui-topbar-back">
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
        ))}

      {variant === "search" && search ? (
        <div className="ui-topbar-searchWrap">
          <Search size={18} strokeWidth={1.75} style={{ flexShrink: 0, color: "var(--color-ink3)" } as React.CSSProperties} />
          <input
            ref={inputRef}
            value={searchValue}
            onChange={(e) => onSearchChange?.(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSubmit?.(searchValue ?? "");
            }}
            placeholder={placeholder ?? "Search"}
            className="ui-topbar-input"
            aria-label="Search"
            type="search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          {searchValue && (
            <button type="button" onClick={onClear} aria-label="Clear" style={{ flexShrink: 0, color: "var(--color-ink3)", background: "transparent", border: 0, cursor: "pointer" }}>
              <X size={16} strokeWidth={1.75} />
            </button>
          )}
        </div>
      ) : (
        title != null && (
          <>
            {titleImage && (
              // eslint-disable-next-line @next/next/no-img-element
              <img loading="lazy" decoding="async" src={titleImage} alt="" style={{ marginLeft: 4, height: 28, width: 28, flexShrink: 0, borderRadius: "var(--radius-full)", objectFit: "cover" } as React.CSSProperties} />
            )}
            <h1 style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", padding: "0 8px", fontSize: 17, fontWeight: 600, color: colors.ink }}>{title}</h1>
          </>
        )
      )}

      <div style={{ display: "flex", flexShrink: 0, alignItems: "center", gap: 4 }}>
        {loading ? (
          <span className="ui-topbar-back" style={{ cursor: "default" }}>
            <Loader2 size={20} className="animate-spin" style={{ color: "var(--color-ink3)" } as React.CSSProperties} />
          </span>
        ) : (
          right
        )}
      </div>
    </header>
  );
}
