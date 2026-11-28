import Link from "next/link";
import { parseHashtags } from "@/lib/hashtags";

type HashtagTextProps = {
  text: string;
  className?: string;
};

export function HashtagText({ text, className }: HashtagTextProps) {
  const parts = parseHashtags(text);

  if (parts.length === 1 && parts[0].type === "text") {
    return <span className={className}>{text}</span>;
  }

  return (
    <span className={className}>
      {parts.map((part, i) =>
        part.type === "hashtag" ? (
          <Link
            key={`${part.value}-${i}`}
            href={`/h/${encodeURIComponent(part.tag!)}`}
            onClick={(e) => e.stopPropagation()}
            className="hashtag-link"
          >
            {part.value}
          </Link>
        ) : (
          <span key={`t-${i}`}>{part.value}</span>
        )
      )}
    </span>
  );
}
