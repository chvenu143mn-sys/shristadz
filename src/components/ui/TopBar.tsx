"use client"

import Link from "next/link";
import { ChevronLeft, Search, X, Loader2 } from "lucide-react";
import { cn } from "@/utils/cn";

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
    <header
      className={cn(
        "sticky top-0 z-header flex h-14 items-center gap-1 border-b bg-bg px-2",
        variant === "search" ? "border-transparent" : "border-line",
        className
      )}
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      {showBack &&
        (backHref ? (
          <Link
            href={backHref}
            aria-label={backLabel}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink"
          >
            <ChevronLeft size={24} strokeWidth={2} />
          </Link>
        ) : (
          <button
            type="button"
            onClick={onBack}
            aria-label={backLabel}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink"
          >
            <ChevronLeft size={24} strokeWidth={2} />
          </button>
        ))}

      {variant === "search" && search ? (
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-rsm bg-surface-2 px-3.5">
          <Search size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />
          <input
            ref={inputRef}
            value={searchValue}
            onChange={(e) => onSearchChange?.(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSubmit?.(searchValue ?? "");
            }}
            placeholder={placeholder ?? "Search"}
            className="h-9 flex-1 bg-transparent text-body text-ink placeholder:text-ink-3 focus:outline-none"
            aria-label="Search"
            type="search"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          {searchValue && (
            <button
              type="button"
              onClick={onClear}
              aria-label="Clear"
              className="shrink-0 text-ink-3 hover:text-ink"
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          )}
        </div>
      ) : (
        title != null && (
          <>
            {titleImage && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={titleImage} alt="" className="ml-1 h-7 w-7 shrink-0 rounded-full object-cover" />
            )}
            <h1 className="min-w-0 flex-1 truncate px-2 text-title text-ink">{title}</h1>
          </>
        )
      )}

      <div className="flex shrink-0 items-center gap-1">
        {loading ? (
          <span className="flex h-11 w-11 items-center justify-center">
            <Loader2 size={20} className="animate-spin text-ink-3" />
          </span>
        ) : (
          right
        )}
      </div>
    </header>
  );
}
