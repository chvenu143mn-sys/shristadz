"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { X } from "lucide-react";
import { extractHashtags, validateHashtag, normalizeHashtag, suggestHashtags } from "@/lib/hashtags";
import Link from "next/link";

// A small set of recent / suggested tags for autocomplete.
// In production this could come from user's recent tags or the trending API.
const LOCAL_SUGGESTIONS = [
  "makeup", "skincare", "lipstick", "foundation",
  "eyeliner", "eyeshadow", "blush", "highlighter",
  "primer", "concealer", "mascara", "bronzer",
];

export function CaptionSection({ caption, onCaptionChange, hashtags, onHashtagsChange }: {
  caption: string;
  onCaptionChange: (v: string) => void;
  hashtags?: string[];
  onHashtagsChange?: (tags: string[]) => void;
}) {
  const [inputValue, setInputValue] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const suggestionsRef = useRef<HTMLDivElement | null>(null);

  const syncHashtagsFromCaption = useCallback(
    (text: string) => {
      if (!onHashtagsChange) return;
      const extracted = extractHashtags(text);
      const merged = Array.from(
        new Set([
          ...extracted,
          ...(hashtags ?? []).filter((t) => !extracted.includes(t)),
        ]),
      );
      const unchanged =
        merged.length === (hashtags?.length ?? 0) &&
        merged.every((tag, i) => tag === hashtags?.[i]);
      if (unchanged) return;
      onHashtagsChange(merged);
    },
    [hashtags, onHashtagsChange],
  );

  useEffect(() => {
    if (onHashtagsChange) syncHashtagsFromCaption(caption);
  }, [caption, syncHashtagsFromCaption, onHashtagsChange]);

  const addHashtag = (tag: string) => {
    if (!onHashtagsChange) return;
    const normalized = normalizeHashtag(tag);
    if (normalized && validateHashtag(normalized) && !hashtags?.includes(normalized)) {
      onHashtagsChange([...(hashtags ?? []), normalized]);
    }
    setInputValue("");
  };

  const removeHashtag = (tag: string) => {
    if (!onHashtagsChange) return;
    onHashtagsChange((hashtags ?? []).filter((t) => t !== tag));
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === " " && inputValue.trim() && !inputValue.trim().startsWith("#")) {
      e.preventDefault();
      addHashtag(inputValue);
    } else if (e.key === "Enter" && inputValue.trim() && !inputValue.trim().startsWith("#")) {
      e.preventDefault();
      addHashtag(inputValue);
    } else if (e.key === "Backspace" && !inputValue && (hashtags?.length ?? 0) > 0) {
      removeHashtag(hashtags![hashtags!.length - 1]);
    }
  };

  return (
    <section className="up-section">
      <h2 className="up-section-label">Your verdict · Caption</h2>
      <p className="up-section-hint">What is the video about? The per-product Good for / Skip if is inside each product.</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <div className="up-field">
          <label className="up-label" htmlFor="up-caption">Caption  -  what is this video?</label>
          <textarea
            id="up-caption"
            value={caption}
            onChange={(e) => onCaptionChange(e.target.value)}
            placeholder="Name it plainly  -  what did you test, and what should viewers know?"
            maxLength={280}
            rows={3}
            aria-label="Caption"
            className="up-textarea"
          />
          <div className="up-counter">{caption.length}/280</div>
        </div>

        {onHashtagsChange && (
          <div className="up-field">
            <label className="up-label" htmlFor="up-hashtags">Hashtags</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              {(hashtags ?? []).map((tag) => (
                <span key={tag} className="up-hashtag-chip" style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "4px 10px", background: "var(--up-surface-2)", borderRadius: "var(--radius-full)", fontSize: 13 }}>
                  #{tag}
                  <button
                    type="button"
                    onClick={() => removeHashtag(tag)}
                    aria-label={`Remove #${tag}`}
                    style={{ background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", padding: 0, color: "inherit", opacity: 0.6 }}
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
              <div style={{ position: "relative" }}>
                <input
                  id="up-hashtags"
                  type="text"
                  value={inputValue}
                  onChange={(e) => {
                    const v = e.target.value;
                    setInputValue(v);
                    // Show suggestions when typing after "#"
                    const afterHash = v.match(/^#([\w\u00C0-\u024F\u1E00-\u1EFF]*)$/i);
                    if (afterHash && afterHash[1].length > 0) {
                      setShowSuggestions(true);
                    } else {
                      setShowSuggestions(false);
                    }
                  }}
                  onKeyDown={handleInputKeyDown}
                  onFocus={() => {
                    const v = inputValue;
                    const afterHash = v.match(/^#([\w\u00C0-\u024F\u1E00-\u1EFF]*)$/i);
                    setShowSuggestions(!!afterHash && afterHash[1].length > 0);
                  }}
                  onBlur={() => {
                    // Delay hiding so clicks on suggestions register
                    setTimeout(() => setShowSuggestions(false), 150);
                  }}
                  placeholder="Type # and tag name..."
                  maxLength={100}
                  aria-label="Add hashtag"
                  aria-autocomplete="list"
                  className="up-input"
                  style={{ flex: 1, minWidth: 120, border: "1px solid var(--up-line)", borderRadius: "var(--radius-rmd)", padding: "6px 10px", fontSize: 13, background: "transparent", color: "inherit" }}
                />
                {showSuggestions && (
                  <div
                    ref={suggestionsRef}
                    className="up-hashtag-suggestions"
                    style={{
                      position: "absolute", top: "100%", left: 0, right: 0,
                      zIndex: 10, maxHeight: 240, overflowY: "auto",
                      background: "var(--up-surface)", border: "1px solid var(--up-line)",
                      borderRadius: "var(--radius-rmd)", boxShadow: "0 4px 24px color-mix(in srgb, var(--color-bg) 40%, transparent), inset 0 0 0 1px color-mix(in srgb, var(--color-ink) 5%, transparent)",
                    }}
                  >
                    {(() => {
                      const afterHash = inputValue.match(/^#([\w\u00C0-\u024F\u1E00-\u1EFF]*)$/i);
                      const q = afterHash ? afterHash[1] : "";
                      const suggestions = suggestHashtags(q, LOCAL_SUGGESTIONS, 6).filter(
                        t => !(hashtags ?? []).includes(t)
                      );
                      if (!q) {
                        return <div style={{ padding: "8px 12px", fontSize: 12, color: "var(--up-ink-3)" }}>Type # followed by a tag name</div>;
                      }
                      if (suggestions.length === 0) {
                        return <div style={{ padding: "8px 12px", fontSize: 12, color: "var(--up-ink-3)" }}>No matching hashtags</div>;
                      }
                      return suggestions.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          className="up-hashtag-suggestion-item"
                          onClick={() => {
                            const fullInput = inputValue;
                            // Insert the selected tag at the cursor position
                            const afterHashIdx = fullInput.lastIndexOf("#");
                            const before = fullInput.slice(0, afterHashIdx);
                            const newValue = caption.replace(
                              new RegExp(`(^|\\s)#${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`),
                              `$1#${tag}`
                            );
                            setInputValue(newValue);
                            onCaptionChange(newValue);
                            setShowSuggestions(false);
                            // Also add to hashtags list if not already there
                            if (!hashtags?.includes(tag)) {
                              addHashtag(tag);
                            }
                          }}
                          style={{
                            width: "100%", padding: "8px 12px", textAlign: "left",
                            border: "none", background: "transparent",
                            color: "inherit", cursor: "pointer", fontSize: 13,
                            display: "flex", alignItems: "center", gap: 8,
                          }}
                        >
                          <span style={{ color: "var(--brand)", fontWeight: 600 }}>#</span>
                          <span>{tag}</span>
                        </button>
                      ));
                    })()}
                  </div>
                )}
              </div>
            </div>
            <div className="up-hint" style={{ fontSize: 12, color: "var(--up-ink-3)", marginTop: 4 }}>
              Hashtags from your caption are detected automatically. Add more by typing and pressing space.
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
