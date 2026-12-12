"use client";
import { ArrowLeft } from "lucide-react";

export function UploadTopbar({
  onDiscard,
  onPublish,
  publishing,
  canPublish,
}: {
  onDiscard: () => void;
  onPublish: () => void;
  publishing: boolean;
  canPublish: boolean;
}) {
  return (
    <header className="up-masthead">
      <button type="button" onClick={onDiscard} aria-label="Back" className="up-masthead__back">
        <ArrowLeft size={20} strokeWidth={2} />
      </button>
      <h1 className="up-masthead__title">New review</h1>
      <button
        type="button"
        className="up-publish"
        data-busy={publishing || undefined}
        aria-disabled={!canPublish || publishing}
        onClick={onPublish}
      >
        {publishing ? "Posting…" : "Post"}
      </button>
    </header>
  );
}
