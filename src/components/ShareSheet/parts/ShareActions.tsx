"use client";

import { Download, Bookmark, EyeOff, Flag } from "lucide-react";

type ShareActionsProps = {
  videoId?: string | null;
  playbackUrl?: string | null;
  downloading: boolean;
  onWatermarkDownload: () => void;
  onSave: () => void;
  onNotInterested: () => void;
  onReportAction: () => void;
  onCancel: () => void;
};

export function ShareActions({ videoId, playbackUrl, downloading, onWatermarkDownload, onSave, onNotInterested, onReportAction, onCancel }: ShareActionsProps) {
  return (
    <>
      <div className="share-group">
        {videoId && playbackUrl && (
          <button type="button" onClick={onWatermarkDownload} disabled={downloading} className="share-row" style={{ opacity: downloading ? 0.5 : 1 }}>
            <span className="share-row__ic">
              <Download size={18} strokeWidth={1.9} />
            </span>
            <span className="share-row__id">
              <b>{downloading ? "Preparing…" : "Save with watermark"}</b>
              <span>Download keeps the Getnayi credit attached</span>
            </span>
          </button>
        )}
        <button type="button" onClick={onSave} className="share-row">
          <span className="share-row__ic">
            <Bookmark size={18} strokeWidth={1.9} />
          </span>
          <span className="share-row__id">
            <b>Save video</b>
            <span>Keep it in your saved tab</span>
          </span>
        </button>
        <button type="button" onClick={onNotInterested} className="share-row">
          <span className="share-row__ic">
            <EyeOff size={18} strokeWidth={1.9} />
          </span>
          <span className="share-row__id">
            <b>Not interested</b>
            <span>See fewer videos like this</span>
          </span>
        </button>
        <button type="button" onClick={onReportAction} className="share-row">
          <span className="share-row__ic">
            <Flag size={18} strokeWidth={1.9} />
          </span>
          <span className="share-row__id">
            <b>Report</b>
            <span>Flag this video for review</span>
          </span>
        </button>
      </div>

      <button type="button" onClick={onCancel} className="share-cancel">
        Cancel
      </button>
    </>
  );
}
