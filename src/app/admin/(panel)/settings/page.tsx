import Link from "next/link";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { Field, inputClass, selectClass, Toggle } from "@/components/admin/form";
import { Wrench, Trash2 } from "lucide-react";

export default function AdminSettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="App-wide configuration" />

      <section className="rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">General</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="App name">
            <input type="text" defaultValue="Getnayi" className={inputClass} />
          </Field>
          <Field label="Support email">
            <input type="email" defaultValue="support@getnayi.com" className={inputClass} />
          </Field>
        </div>
        <div className="pt-4">
          <Button size="sm">Save changes</Button>
        </div>
      </section>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">Defaults</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Default language">
            <select className={selectClass} defaultValue="English">
              <option>English</option>
              <option>Hindi</option>
              <option>Tamil</option>
              <option>Telugu</option>
            </select>
          </Field>
          <label className="flex items-center justify-between rounded-rsm border border-line bg-surface-2 px-3 py-2.5">
            <span className="text-label text-ink">Autoplay videos</span>
            <Toggle defaultChecked />
          </label>
          <label className="flex items-center justify-between rounded-rsm border border-line bg-surface-2 px-3 py-2.5">
            <span className="text-label text-ink">Show view counts</span>
            <Toggle defaultChecked />
          </label>
          <label className="flex items-center justify-between rounded-rsm border border-line bg-surface-2 px-3 py-2.5">
            <span className="text-label text-ink">New signups open</span>
            <Toggle defaultChecked />
          </label>
        </div>
      </section>

      <section className="mt-4 rounded-rmd border border-like/30 bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">Danger zone</h2>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/maintenance">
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
