"use client";

import { useState } from "react";
import { Calendar, Clock, X } from "lucide-react";
import "@/features/upload/upload.css";

type SchedulePickerProps = {
  value: string | null;
  onChange: (v: string | null) => void;
};

function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatTime(date: Date): string {
  const h = String(date.getHours()).padStart(2, "0");
  const m = String(date.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

export function SchedulePicker({ value, onChange }: SchedulePickerProps) {
  const [showPicker, setShowPicker] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");

  const scheduled = value ? new Date(value) : null;

  const toggle = () => {
    if (value) {
      onChange(null);
    } else {
      setShowPicker(true);
      const now = new Date();
      setDate(formatDate(now));
      // Default to next hour
      const nextHour = new Date(now.getTime() + 60 * 60 * 1000);
      setTime(formatTime(nextHour));
    }
  };

  const confirm = () => {
    if (!date || !time) return;
    const dt = new Date(`${date}T${time}`);
    if (dt.getTime() < Date.now()) {
      onChange(null);
      setShowPicker(false);
      return;
    }
    onChange(dt.toISOString());
    setShowPicker(false);
  };

  const clear = () => {
    onChange(null);
    setShowPicker(false);
  };

  return (
    <div className="up-section">
      <h2 className="up-section-label">Schedule for later</h2>
      <p className="up-section-hint">
        Post at a specific time instead of publishing now. Scheduled posts appear in your queue.
      </p>

      {!value && !showPicker && (
        <button
          type="button"
          onClick={toggle}
          className="up-btn up-btn--secondary up-btn--full"
          style={{ height: 44, justifyContent: "flex-start", gap: 8 }}
        >
          <Calendar size={18} /> Schedule post
        </button>
      )}

      {!value && showPicker && (
        <div className="up-field" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label className="up-label" htmlFor="up-schedule-date">Date</label>
          <input
            id="up-schedule-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="up-input"
          />
          <label className="up-label" htmlFor="up-schedule-time">Time</label>
          <input
            id="up-schedule-time"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="up-input"
          />
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" onClick={confirm} className="up-btn up-btn--primary" style={{ flex: 1, height: 40 }}>
              Set schedule
            </button>
            <button type="button" onClick={() => setShowPicker(false)} className="up-btn up-btn--secondary" style={{ flex: 1, height: 40 }}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {value && (
        <div
          className="up-row"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "10px 12px",
            background: "var(--up-surface-2)",
            borderRadius: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Clock size={16} className="text-ink-3" />
            <span className="text-sm">
              Scheduled for {scheduled?.toLocaleString("en-IN", {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "Asia/Kolkata",
              })}
            </span>
          </div>
          <button type="button" onClick={clear} aria-label="Remove schedule">
            <X size={16} className="text-ink-3" />
          </button>
        </div>
      )}
    </div>
  );
}