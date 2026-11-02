"use client";

import { useRouter } from "next/navigation";
import { parseHashtags } from "@/lib/hashtags";

type HashtagTextProps = {
  text: string;
  className?: string;
};

export function HashtagText({ text, className }: HashtagTextProps) {
  const router = useRouter();
  const parts = parseHashtags(text);

  if (parts.length === 1 && parts[0].type === "text") {
    return <span className={className}>{text}</span>;
  }

  return (
    <span className={className}>
      {parts.map((part, i) =>
        part.type === "hashtag" ? (
          <button
            key={`${part.value}-${i}`}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              router.push(`/h/${encodeURIComponent(part.tag!)}`);
            }}
            className="hashtag-link"
            style={{
              color: "var(--color-accent, #E8491D)",
              fontWeight: 600,
              background: "none",
              border: 0,
              padding: 0,
              cursor: "pointer",
              font: "inherit",
            }}
          >
            {part.value}
          </button>
        ) : (
          <span key={`t-${i}`}>{part.value}</span>
        )
      )}
    </span>
  );
}
