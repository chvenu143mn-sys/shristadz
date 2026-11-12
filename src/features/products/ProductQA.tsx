"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle, Send, Loader2 } from "lucide-react";
import { useToast } from "@/lib/ui/Toast";
import { apiErrorMessage } from "@/lib/api-error";
import { useContent } from "@/lib/use-content";

type QA = {
  id: string;
  productId: string;
  question: string;
  answer: string | null;
  createdAt: string;
  username?: string | null;
};

export function ProductQA({ productId }: { productId: string }) {
  const [questions, setQuestions] = useState<QA[] | null>(null);
  const [value, setValue] = useState("");
  const [posting, setPosting] = useState(false);
  const { toast } = useToast();
  const router = useRouter();
  const { entries: t } = useContent({
    "product.ask_doubt": "Ask your doubt",
    "product.ask_doubt_sub": "Real doubt? Ask here - the creator or community will answer. No checkout here, just honest advice.",
    "product.ask_doubt_placeholder": "How does this shade work on oily skin? Write your question...",
    "product.ask_doubt_empty": "No questions yet - ask the first one!",
    "product.questions_loading": "Loading questions...",
    "product.ask_label": "Ask",
  });

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/products/${encodeURIComponent(productId)}/questions`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { questions: [] }))
      .then((j) => {
        if (!cancelled) setQuestions(Array.isArray(j.questions) ? j.questions : []);
      })
      .catch(() => {
        if (!cancelled) setQuestions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  const submit = async () => {
    const q = value.trim();
    if (q.length < 5) {
      toast("Sawaal thoda lamba likho");
      return;
    }
    setPosting(true);
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(productId)}/questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      if (res.status === 401) {
        toast("Login karke sawaal poocho");
        router.push(`/login?redirect=${encodeURIComponent(`/product/${productId}`)}`);
        return;
      }
      if (!res.ok) {
        const j = await res.json().catch(() => null);
        toast(apiErrorMessage(j?.error, "Failed to post"), "error");
        return;
      }
      const j = await res.json();
      const qa: QA | undefined = j.question ?? j.questions?.[0];
      if (qa) setQuestions((prev) => [qa, ...(prev ?? [])]);
      setValue("");
      toast("Sawaal bhej diya  -  creator jawaab dega");
    } catch {
      toast("Network error", "error");
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="mt-6 px-4">
      <div className="rounded-rmd border border-line bg-surface p-3.5">
        <div className="flex items-center gap-2">
          <MessageCircle size={16} strokeWidth={1.75} className="text-ink-2" />
          <h2 className="text-label font-semibold text-ink-2">{t["product.ask_doubt"]}</h2>
        </div>
        <p className="mt-1 text-caption text-ink-3">
          {t["product.ask_doubt_sub"]}
        </p>

        <div className="mt-3 flex items-center gap-2">
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void submit();
              }
            }}
            placeholder={t["product.ask_doubt_placeholder"]}
            maxLength={500}
            className="flex-1 rounded-rmd border border-line bg-bg px-3 py-2.5 text-body text-ink placeholder:text-ink-3 focus:border-ink-2 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void submit()}
            disabled={posting || value.trim().length < 5}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-rmd bg-accent text-accent-ink transition-colors hover:brightness-110 disabled:opacity-40"
            aria-label={t["product.ask_label"]}
          >
            {posting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} strokeWidth={1.75} />}
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {questions === null ? (
            <p className="py-6 text-center text-caption text-ink-3">{t["product.questions_loading"]}</p>
          ) : questions.length === 0 ? (
            <p className="rounded-rmd bg-surface-2 px-3 py-4 text-center text-caption text-ink-3">{t["product.ask_doubt_empty"]}</p>
          ) : (
            questions.map((q) => (
              <div key={q.id} className="rounded-rmd bg-surface-2 px-3 py-3">
                <p className="text-body leading-snug text-ink">Q: {q.question}</p>
                <p className="mt-1 text-micro text-ink-3">
                  {q.username ? `@${q.username}` : "Anonymous"} · {new Date(q.createdAt).toLocaleDateString("en-IN")}
                </p>
                {q.answer ? (
                  <p className="mt-2 rounded-rmd bg-surface px-2.5 py-2 text-body leading-snug text-ink-2">
                    <span className="font-semibold text-ink">Ans:</span> {q.answer}
                  </p>
                ) : (
                  <p className="mt-2 text-caption text-ink-3">Jawaab ka intezaar hai - creator reply karega</p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
