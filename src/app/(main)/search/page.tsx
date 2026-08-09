"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X, Flame, ChevronRight, Clock } from "lucide-react";
import { trendingSearches } from "@/lib/constants";
import type { Category } from "@/types";
import { apiCategory } from "@/features/feed/mappers";
import { cn } from "@/utils/cn";

const recentSearches = ["linen tee", "anc earbuds", "misen knife", "edc light", "laptop stand"];

const categoryImages: Record<string, string> = {
  tech: "https://images.unsplash.com/photo-1498050108023-c5249f4df08e?auto=format&fit=crop&w=400&h=300&q=80",
  home: "https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?auto=format&fit=crop&w=400&h=300&q=80",
  fashion: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=400&h=300&q=80",
  beauty: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=400&h=300&q=80",
  fitness: "https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?auto=format&fit=crop&w=400&h=300&q=80",
  food: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=400&h=300&q=80",
  travel: "https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=400&h=300&q=80",
};

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>(recentSearches);
  const [cats, setCats] = useState<Category[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/categories")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled || !json?.categories) return;
        setCats(json.categories.map(apiCategory));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setRecent((prev) => [trimmed, ...prev.filter((r) => r !== trimmed)].slice(0, 8));
    router.push(`/search/results?q=${encodeURIComponent(trimmed)}`);
  };

  const removeRecent = (term: string) => {
    setRecent((prev) => prev.filter((r) => r !== term));
  };

  const browseCategories = cats;

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-30 border-b border-line bg-bg"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="px-4 pb-3 pt-4">
          <h1 className="mb-3 text-display tracking-tight">Search</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit(query);
            }}
            className="flex items-center gap-2 rounded-full bg-surface-2 px-3.5 transition-colors duration-state ease-calm focus-within:bg-surface-2"
          >
            <Search size={20} strokeWidth={1.75} className="shrink-0 text-ink-3" aria-hidden />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Products, creators, brands"
              className="flex-1 bg-transparent py-2.5 text-body placeholder:text-ink-3 focus:outline-none"
              aria-label="Search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="shrink-0 text-ink-3 transition-colors duration-state ease-calm hover:text-ink active:scale-90"
              >
                <X size={16} strokeWidth={1.75} />
              </button>
            )}
          </form>
        </div>
      </header>

      <div className="space-y-8 px-4 pt-2">
        {recent.length > 0 && (
          <section aria-label="Recent searches">
            <div className="mb-3 flex items-center gap-1.5">
              <Clock size={16} strokeWidth={1.75} className="text-ink-3" aria-hidden />
              <h2 className="text-headline">Recent</h2>
            </div>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
              {recent.map((term) => (
                <span
                  key={term}
                  className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface-2 pl-4 pr-2 py-2"
                >
                  <button
                    type="button"
                    onClick={() => submit(term)}
                    className="text-caption font-medium text-ink-2 transition-colors duration-state ease-calm hover:text-ink"
                  >
                    {term}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeRecent(term)}
                    aria-label={`Remove ${term} from recent searches`}
                    className="flex h-5 w-5 items-center justify-center rounded-full text-ink-3 transition-colors duration-state ease-calm hover:bg-surface-2 hover:text-ink active:scale-90"
                  >
                    <X size={16} strokeWidth={2} />
                  </button>
                </span>
              ))}
            </div>
          </section>
        )}

        <section aria-label="Trending searches">
          <div className="mb-3 flex items-center gap-1.5">
            <Flame size={16} strokeWidth={1.75} className="text-ink-3" aria-hidden />
            <h2 className="text-headline">Trending searches</h2>
          </div>
          <ul className="divide-y divide-line">
            {trendingSearches.map((term, i) => (
              <li key={term}>
                <button
                  type="button"
                  onClick={() => submit(term)}
                  className="group flex w-full items-center gap-3 py-3 text-left transition-colors duration-state ease-calm hover:bg-surface active:bg-surface-2"
                >
                  <span className="w-5 text-center text-caption tabular-nums text-ink-3">{i + 1}</span>
                  <span className="flex-1 text-body text-ink">{term}</span>
                  <ChevronRight
                    size={16}
                    strokeWidth={1.75}
                    className="text-ink-3 transition-colors duration-state ease-calm group-hover:text-ink-2"
                    aria-hidden
                  />
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Browse categories">
          <h2 className="mb-3 text-headline">Browse categories</h2>
          <div className="grid grid-cols-2 gap-2">
            {browseCategories.map((c) => {
              const imageUrl = categoryImages[c.id];
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => router.push(`/category/${c.id}`)}
                  className={cn(
                    "group relative aspect-[4/3] overflow-hidden rounded-rmd bg-surface-2 text-left",
                    "transition-transform duration-state ease-calm active:scale-[0.98]"
                  )}
                >
                  {imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imageUrl}
                      alt=""
                      className="h-full w-full object-cover transition-transform duration-state ease-calm group-hover:scale-[1.03]"
                      loading="lazy"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                  <span className="absolute bottom-2.5 left-3 text-label font-semibold text-ink">
                    {c.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
