"use client";
import { useState, useEffect, useCallback } from "react";
import { X } from "lucide-react";
import { extractHashtags, validateHashtag, normalizeHashtag } from "@/lib/hashtags";

export function CaptionSection({ caption, onCaptionChange, hashtags, onHashtagsChange }: {
  caption: string;
  onCaptionChange: (v: string) => void;
  hashtags?: string[];
  onHashtagsChange?: (tags: string[]) => void;
}) {
  const [inputValue, setInputValue] = useState("");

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
    if (e.key === " " && inputValue.trim()) {
      e.preventDefault();
      addHashtag(inputValue);
    } else if (e.key === "Enter" && inputValue.trim()) {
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
          <label className="up-label">Caption — what is this video?</label>
          <textarea
            value={caption}
            onChange={(e) => onCaptionChange(e.target.value)}
            placeholder="Name it plainly — what did you test, and what should viewers know?"
            maxLength={280}
            rows={3}
            aria-label="Caption"
            className="up-textarea"
          />
          <div className="up-counter">{caption.length}/280</div>
        </div>

        {onHashtagsChange && (
          <div className="up-field">
            <label className="up-label">Hashtags</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              {(hashtags ?? []).map((tag) => (
                <span key={tag} className="up-hashtag-chip" style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "4px 10px", background: "var(--up-surface-2)", borderRadius: 9999, fontSize: 13 }}>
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
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Type and press space to add..."
                maxLength={100}
                aria-label="Add hashtag"
                className="up-input"
                style={{ flex: 1, minWidth: 120, border: "1px solid var(--up-line)", borderRadius: 12, padding: "6px 10px", fontSize: 13, background: "transparent", color: "inherit" }}
              />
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
