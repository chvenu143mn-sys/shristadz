"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { UploadCategory } from "../hooks/useCategories";

export function CategorySection({
  categories,
  loading,
  category,
  onCategoryChange,
}: {
  categories: UploadCategory[];
  loading: boolean;
  category: string;
  onCategoryChange: (v: string) => void;
}) {
  const sorted = useMemo(
    () => [...categories].sort((a, b) => a.name.localeCompare(b.name, "en")),
    [categories]
  );
  const selected = categories.find((c) => c.slug === category);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const itemRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const listId = useId();

  useEffect(() => {
    if (open) {
      const i = sorted.findIndex((c) => c.slug === category);
      setActive(i >= 0 ? i : 0);
    }
  }, [open, sorted, category]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open ]);

  useEffect(() => {
    if (!open) return;
    rootRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const choose = (slug: string) => {
    onCategoryChange(slug);
    setOpen(false);
    btnRef.current?.focus();
  };

  const onRootKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      if (open) {
        e.stopPropagation();
        setOpen(false);
        btnRef.current?.focus();
      }
      return;
    }
    if (!open) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next =
        e.key === "ArrowDown"
          ? Math.min(active + 1, sorted.length - 1)
          : Math.max(active - 1, 0);
      setActive(next);
      itemRefs.current.get(next)?.focus();
    } else if (e.key === "Enter") {
      const current = sorted[active];
      if (current && document.activeElement !== btnRef.current) {
        e.preventDefault();
        choose(current.slug);
      }
    }
  };

  return (
    <section className="up-section">
      <h2 className="up-section-label">Category</h2>
      <p className="up-section-hint">Pick the closest match  -  it helps shoppers find your review.</p>
      {loading ? (
        <p className="up-section-hint" style={{ margin: 0 }}>Loading categories…</p>
      ) : categories.length === 0 ? (
        <p className="up-section-hint" style={{ margin: 0 }}>No categories available right now. Try again later.</p>
      ) : (
        <div ref={rootRef} className="up-cat" onKeyDown={onRootKeyDown}>
          <button
            ref={btnRef}
            type="button"
            className={open ? "up-cat-btn up-cat-btn--open" : "up-cat-btn"}
            aria-haspopup="listbox"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen((v) => !v)}
          >
            {selected ? (
              <CatThumb cat={selected} size={28} />
            ) : null}
            <span className={selected ? "up-cat-btn-label" : "up-cat-btn-label up-cat-btn-placeholder"}>
              {selected ? selected.name : "Choose category"}
            </span>
            <ChevronDown size={16} strokeWidth={2} className="up-cat-chev" aria-hidden />
          </button>
          {open && (
            <ul ref={(el) => { if (!el) itemRefs.current.clear(); }} role="listbox" id={listId} aria-label="Category" className="up-cat-menu">
              {sorted.map((c, i) => {
                const isSelected = c.slug === category;
                return (
                  <li key={c.slug} role="presentation">
                    <button
                      ref={(el) => {
                        if (el) itemRefs.current.set(i, el);
                        else itemRefs.current.delete(i);
                      }}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      data-active={i === active || undefined}
                      tabIndex={-1}
                      className="up-cat-item"
                      onClick={() => choose(c.slug)}
                      onMouseEnter={() => setActive(i)}
                    >
                      <CatThumb cat={c} size={32} />
                      <span className="up-cat-item-label">{c.name}</span>
                      {isSelected && <Check size={16} strokeWidth={2.5} className="up-cat-check" aria-hidden />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function CatThumb({ cat, size }: { cat: UploadCategory; size: number }) {
  if (cat.imageUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={cat.imageUrl} alt="" width={size} height={size} className="up-cat-thumb" loading="lazy" />;
  }
  return (
    <span aria-hidden className="up-cat-thumb up-cat-thumb--fallback" style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}>
      {cat.name.charAt(0).toUpperCase()}
    </span>
  );
}
