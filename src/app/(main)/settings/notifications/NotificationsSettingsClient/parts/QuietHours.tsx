"use client";

import { useCallback, useEffect, useState } from "react";
import { useContent } from "@/lib/use-content";
import "@/features/settings/settings.css";

export type QuietHoursState = {
  enabled: boolean;
  timezone: string;
  startMinute: number;
  endMinute: number;
  days: number[];
  exemptTypes: string[];
};

const DEFAULT_STATE: QuietHoursState = {
  enabled: false,
  timezone: "UTC",
  startMinute: 1320, // 22:00
  endMinute: 480, // 08:00
  days: [0, 1, 2, 3, 4, 5, 6],
  exemptTypes: [],
};

const DAYS = [
  { value: 0, key: "sun" },
  { value: 1, key: "mon" },
  { value: 2, key: "tue" },
  { value: 3, key: "wed" },
  { value: 4, key: "thu" },
  { value: 5, key: "fri" },
  { value: 6, key: "sat" },
];

function toTime(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function fromTime(value: string): number {
  const [h, m] = value.split(":").map((n) => parseInt(n, 10));
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function QuietHoursSection() {
  const [state, setState] = useState<QuietHoursState>(DEFAULT_STATE);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { entries: t } = useContent({
    "settings.quiet_head": "Quiet Hours",
    "settings.quiet_title": "Do not disturb",
    "settings.quiet_sub": "Defer non-essential notifications between the times below.",
    "settings.quiet_on": "On",
    "settings.quiet_off": "Off",
    "settings.quiet_from": "From",
    "settings.quiet_to": "To",
    "settings.quiet_day_sun": "Sun",
    "settings.quiet_day_mon": "Mon",
    "settings.quiet_day_tue": "Tue",
    "settings.quiet_day_wed": "Wed",
    "settings.quiet_day_thu": "Thu",
    "settings.quiet_day_fri": "Fri",
    "settings.quiet_day_sat": "Sat",
    "settings.quiet_never_deferred": "Security and account alerts are never deferred.",
    "settings.quiet_save": "Save quiet hours",
    "settings.quiet_saving": "Saving…",
    "settings.quiet_saved": "Saved",
  });
  const dayLabel: Record<string, string> = {
    sun: t["settings.quiet_day_sun"],
    mon: t["settings.quiet_day_mon"],
    tue: t["settings.quiet_day_tue"],
    wed: t["settings.quiet_day_wed"],
    thu: t["settings.quiet_day_thu"],
    fri: t["settings.quiet_day_fri"],
    sat: t["settings.quiet_day_sat"],
  };

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch("/api/push/quiet-hours", { cache: "no-store", signal });
      if (signal?.aborted) return;
      if (res.ok) {
        const data = await res.json();
        if (signal?.aborted) return;
        setState({
          enabled: !!data.enabled,
          timezone: typeof data.timezone === "string" ? data.timezone : "UTC",
          startMinute: Number.isInteger(data.startMinute) ? data.startMinute : 1320,
          endMinute: Number.isInteger(data.endMinute) ? data.endMinute : 480,
          days: Array.isArray(data.days) ? data.days : [0, 1, 2, 3, 4, 5, 6],
          exemptTypes: Array.isArray(data.exemptTypes) ? data.exemptTypes : [],
        });
      }
    } catch {
      if (signal?.aborted) return;
      setError("Couldn't load quiet hours.");
    } finally {
      if (!signal?.aborted) setLoaded(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const toggleDay = (day: number) => {
    setState((s) => ({
      ...s,
      days: s.days.includes(day) ? s.days.filter((d) => d !== day) : [...s.days, day].sort((a, b) => a - b),
    }));
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/push/quiet-hours", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(state),
      });
      if (!res.ok) throw new Error("save failed");
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {
      setError("Failed to save quiet hours. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="st-section" style={{ marginTop: 0 }}>
      <h2 className="st-section-head st-section-head--upper">{t["settings.quiet_head"]}</h2>
      <div className="st-card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <p className="st-row-title">{t["settings.quiet_title"]}</p>
            <p style={{ fontSize: 12, color: "var(--st-ink-3)" }}>
              {t["settings.quiet_sub"]}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setState((s) => ({ ...s, enabled: !s.enabled }))}
            aria-pressed={state.enabled}
            className={`st-btn st-btn--pill ${state.enabled ? "st-btn--primary" : "st-btn--secondary"}`}
          >
            {state.enabled ? t["settings.quiet_on"] : t["settings.quiet_off"]}
          </button>
        </div>

        {state.enabled && (
          <>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                {t["settings.quiet_from"]}
                <input
                  type="time"
                  value={toTime(state.startMinute)}
                  onChange={(e) => setState((s) => ({ ...s, startMinute: fromTime(e.target.value) }))}
                  className="st-input"
                  style={{ padding: "6px 8px", borderRadius: "var(--radius-rsm)", border: "1px solid var(--st-line)", background: "var(--st-surface)" }}
                />
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                {t["settings.quiet_to"]}
                <input
                  type="time"
                  value={toTime(state.endMinute)}
                  onChange={(e) => setState((s) => ({ ...s, endMinute: fromTime(e.target.value) }))}
                  className="st-input"
                  style={{ padding: "6px 8px", borderRadius: "var(--radius-rsm)", border: "1px solid var(--st-line)", background: "var(--st-surface)" }}
                />
              </label>
            </div>

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {DAYS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  onClick={() => toggleDay(d.value)}
                  aria-pressed={state.days.includes(d.value)}
                  className={`st-btn st-btn--pill ${state.days.includes(d.value) ? "st-btn--primary" : "st-btn--secondary"}`}
                  style={{ minWidth: 46 }}
                >
                  {dayLabel[d.key]}
                </button>
              ))}
            </div>

            <p style={{ fontSize: 12, color: "var(--st-ink-3)" }}>
              {t["settings.quiet_never_deferred"]}
            </p>
          </>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button type="button" onClick={save} disabled={saving} className="st-btn st-btn--primary st-btn--pill">
            {saving ? t["settings.quiet_saving"] : t["settings.quiet_save"]}
          </button>
          {saved && <span style={{ fontSize: 12, color: "var(--st-success)" }}>{t["settings.quiet_saved"]}</span>}
          {error && <span style={{ fontSize: 12, color: "var(--st-error)" }}>{error}</span>}
        </div>
      </div>
    </div>
  );
}
