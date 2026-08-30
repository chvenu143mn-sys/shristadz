"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Trash2 } from "lucide-react";
import { useToast } from "@/components/ui/Toast";
import "@/features/settings/settings.css";

export function AccountDataClient() {
  const router = useRouter();
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirm, setConfirm] = useState("");

  async function onExport() {
    setExporting(true);
    try {
      const res = await fetch("/api/me/export", { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error ?? "Export failed");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "getnayi-data.json";
      a.click();
      URL.revokeObjectURL(url);
      toast("Download started");
    } catch (err) {
      toast("Couldn't export — try again");
      console.error(err);
    } finally {
      setExporting(false);
    }
  }

  async function onDelete() {
    if (confirm.trim().toLowerCase() !== "delete") {
      toast("Type 'delete' to confirm");
      return;
    }
    if (!window.confirm("This permanently removes your account data. This cannot be undone.")) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/me/delete", { method: "DELETE" });
      if (!res.ok) throw new Error("delete failed");
      toast("Account deleted");
      router.replace("/");
    } catch (err) {
      toast("Couldn't delete — try again");
      console.error(err);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="st-card">
        <p className="st-cardTitle">Download your data</p>
        <p className="st-cardBody">
          Get a copy of everything associated with your account — profile, content, comments, likes, saves, and
          activity. The download is a single JSON file.
        </p>
        <div className="pt-3">
          <button type="button" onClick={onExport} disabled={exporting} className="st-btn">
            <Download size={15} /> {exporting ? "Preparing…" : "Export my data"}
          </button>
        </div>
      </section>

      <section className="st-card">
        <p className="st-cardTitle">Delete account</p>
        <p className="st-cardBody">
          This permanently removes your profile, videos, comments, likes, saves, and preferences. Your data cannot be
          recovered. This action is irreversible.
        </p>
        <div className="flex flex-col gap-2 pt-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Type delete to confirm"
            aria-label="Type delete to confirm"
            className="st-input sm:max-w-56"
          />
          <button type="button" onClick={onDelete} disabled={deleting} className="st-btn st-btn--danger">
            <Trash2 size={15} /> {deleting ? "Deleting…" : "Delete my account"}
          </button>
        </div>
      </section>
    </div>
  );
}
