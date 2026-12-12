"use client";
import { Camera } from "lucide-react";

export function CoverSection({
  coverPreview,
  onPickCover,
}: {
  coverPreview: string | null;
  onPickCover: () => void;
}) {
  return (
    <button type="button" onClick={onPickCover} className="up-clip__cover">
      <Camera size={13} strokeWidth={1.9} aria-hidden />
      <span>{coverPreview ? "Change cover" : "Add cover photo"}</span>
      {coverPreview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img loading="lazy" decoding="async" src={coverPreview} alt="" />
      ) : null}
    </button>
  );
}
