"use client";
import { ChevronLeft, X } from "lucide-react";

export function UploadTopbar({ onDiscard }: { onDiscard: () => void }) {
  return (
    <header className="up-topbar">
      <div className="up-topbar-left">
        <button type="button" onClick={onDiscard} aria-label="Back" className="up-backbtn">
          <ChevronLeft size={22} strokeWidth={2} />
        </button>
        <span className="up-topbar-title">Upload</span>
      </div>
      <div className="up-topbar-right">
        <button type="button" onClick={onDiscard} aria-label="Discard" className="up-backbtn">
          <X size={20} strokeWidth={1.75} />
        </button>
      </div>
    </header>
  );
}
