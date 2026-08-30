"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { Field, inputClass, selectClass, Toggle } from "@/components/admin/form";
import { Wrench, Trash2 } from "lucide-react";

export default function AdminSettingsPage() {
  const [s, setS] = useState<any>(null);
  useEffect(() => { fetch("/api/settings", { cache: "no-store" }).then((r) => r.json()).then(setS); }, []);
  const [siteName, setSiteName] = useState("Getnayi");
  const [supportEmail, setSupportEmail] = useState("support@getnayi.com");
  const [language, setLanguage] = useState("English");
  const [autoplay, setAutoplay] = useState(true);
  const [showViews, setShowViews] = useState(true);
  const [signupsOpen, setSignupsOpen] = useState(true);
  useEffect(() => {
    if (!s) return;
    const t = setTimeout(() => {
      setSiteName(s.siteName);
      setSupportEmail(s.supportEmail);
      setLanguage(s.language);
      setAutoplay(s.autoplay);
      setShowViews(s.showViews);
      setSignupsOpen(s.signupsOpen);
    }, 0);
    return () => clearTimeout(t);
  }, [s]);
  async function save() {
    await fetch("/api/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ siteName, supportEmail, language, autoplay, showViews, signupsOpen }) });
  }
  if (!s) return <><PageHeader title="Settings" description="Real AppSetting" /><p className="py-8 text-center text-micro text-ink-3">Loading…</p></>;
  return (
    <>
      <PageHeader title="Settings" description="Real AppSetting — no mock" />

      <section className="rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">General</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="App name">
            <input type="text" value={siteName} onChange={(e) => setSiteName(e.target.value)} className={inputClass} />
          </Field>
          <Field label="Support email">
            <input type="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} className={inputClass} />
          </Field>
        </div>
        <div className="pt-4">
          <Button size="sm" onClick={save}>Save changes</Button>
        </div>
      </section>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">Defaults</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Default language">
            <select className={selectClass} value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option>English</option>
              <option>Hindi</option>
              <option>Tamil</option>
              <option>Telugu</option>
            </select>
          </Field>
          <label className="flex items-center justify-between rounded-rsm border border-line bg-surface-2 px-3 py-2.5">
            <span className="text-label text-ink">Autoplay videos</span>
            <Toggle checked={autoplay} onChange={setAutoplay} />
          </label>
          <label className="flex items-center justify-between rounded-rsm border border-line bg-surface-2 px-3 py-2.5">
            <span className="text-label text-ink">Show view counts</span>
            <Toggle checked={showViews} onChange={setShowViews} />
          </label>
          <label className="flex items-center justify-between rounded-rsm border border-line bg-surface-2 px-3 py-2.5">
            <span className="text-label text-ink">New signups open</span>
            <Toggle checked={signupsOpen} onChange={setSignupsOpen} />
          </label>
        </div>
      </section>

      <section className="mt-4 rounded-rmd border border-like/30 bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">Danger zone</h2>
        <div className="flex flex-wrap gap-2">
          <Link href="/maintenance">
            <Button variant="secondary" size="sm">
              <Wrench size={15} /> Maintenance mode
            </Button>
          </Link>
          <Button variant="ghost" size="sm" className="text-like hover:text-like">
            <Trash2 size={15} /> Clear CDN cache
          </Button>
        </div>
      </section>
    </>
  );
}
