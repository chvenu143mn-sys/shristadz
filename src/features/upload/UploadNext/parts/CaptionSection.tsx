"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { X } from "lucide-react";
import { extractHashtags, validateHashtag, normalizeHashtag, suggestHashtags } from "@/lib/hashtags";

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
      <h2 className="up-section-label">Your verdict</h2>
      <p className="up-section-hint">What did you test, and what should viewers know? Good for / Skip if lives inside each product.</p>
      <div className="up-field">
        <label className="up-field__label" htmlFor="up-caption">Caption</label>
        <textarea
          id="up-caption"
          value={caption}
          onChange={(e) => onCaptionChange(e.target.value)}
          placeholder="Name it plainly — what did you test, and what should viewers know?"
          maxLength={280}
          rows={3}
          aria-label="Caption"
          className="up-caption-input"
        />
        <span className="up-field__count">{caption.length}/280</span>
      </div>

      {onHashtagsChange && (
        <div className="up-field up-field--static">
          <label className="up-field__label" htmlFor="up-hashtags">Hashtags</label>
          <div className="up-hashtags">
            {(hashtags ?? []).map((tag) => (
              <span key={tag} className="up-hashtag-chip">
                #{tag}
                <button type="button" onClick={() => removeHashtag(tag)} aria-label={`Remove #${tag}`}>
                  <X size={11} strokeWidth={2.4} aria-hidden />
                </button>
              </span>
            ))}
            <div className="up-hashtag-wrap">
              <input
                id="up-hashtags"
                type="text"
                value={inputValue}
                onChange={(e) => {
                  const v = e.target.value;
                  setInputValue(v);
                  const afterHash = v.match(/^#([\w\u00C0-\u024F\u1E00-\u1EFF]*)$/i);
                  setShowSuggestions(Boolean(afterHash && afterHash[1].length > 0));
                }}
                onKeyDown={handleInputKeyDown}
                onFocus={() => {
                  const afterHash = inputValue.match(/^#([\w\u00C0-\u024F\u1E00-\u1EFF]*)$/i);
                  setShowSuggestions(Boolean(afterHash && afterHash[1].length > 0));
                }}
                onBlur={() => {
                  setTimeout(() => setShowSuggestions(false), 150);
                }}
                placeholder="Type # and tag name..."
                maxLength={100}
                aria-label="Add hashtag"
                aria-autocomplete="list"
                className="up-hashtag-input"
              />
              {showSuggestions && (
                <div ref={suggestionsRef} className="up-hashtag-menu">
                  {(() => {
                    const afterHash = inputValue.match(/^#([\w\u00C0-\u024F\u1E00-\u1EFF]*)$/i);
                    const q = afterHash ? afterHash[1] : "";
                    const suggestions = suggestHashtags(q, LOCAL_SUGGESTIONS, 6).filter(
                      (t) => !(hashtags ?? []).includes(t),
                    );
                    if (!q) {
                      return <div className="up-hashtag-menu__empty">Type # followed by a tag name</div>;
                    }
                    if (suggestions.length === 0) {
                      return <div className="up-hashtag-menu__empty">No matching hashtags</div>;
                    }
                    return suggestions.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        className="up-hashtag-menu__item"
                        onClick={() => {
                          const newValue = caption.replace(
                            new RegExp(`(^|\\s)#${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`),
                            `$1#${tag}`,
                          );
                          setInputValue(newValue);
                          onCaptionChange(newValue);
                          setShowSuggestions(false);
                          if (!hashtags?.includes(tag)) {
                            addHashtag(tag);
                          }
                        }}
                      >
                        <b>#</b>
                        <span>{tag}</span>
                      </button>
                    ));
                  })()}
                </div>
              )}
            </div>
          </div>
          <p className="up-hint">
            Hashtags from your caption are detected automatically. Add more by typing and pressing space.
          </p>
        </div>
      )}
    </section>
  );
}
