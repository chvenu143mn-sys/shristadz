import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { Field, textareaClass, selectClass, Toggle } from "@/components/admin/form";

type LoginEntry = {
  id: string;
  device: string;
  location: string;
  time: string;
  current?: boolean;
};

const loginHistory: LoginEntry[] = [];

export default function SecurityPage() {
  return (
    <>
      <PageHeader title="Security" description="Admin account and access security" />

      <section className="rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-4 text-body font-semibold text-ink">Access control</h2>
        <div className="flex flex-col gap-4">
          <label className="flex items-center justify-between rounded-rsm border border-line bg-surface-2 px-3 py-2.5">
            <div>
              <p className="text-label text-ink">Two-factor authentication</p>
              <p className="text-micro text-ink-3">Required for all admin accounts</p>
            </div>
            <Toggle defaultChecked />
          </label>
          <Field label="Session timeout">
            <select className={selectClass} defaultValue="30 minutes">
              <option>15 minutes</option>
              <option>30 minutes</option>
              <option>1 hour</option>
              <option>8 hours</option>
            </select>
          </Field>
          <Field label="Allowed IPs" hint="One per line. Leave empty to allow all.">
            <textarea rows={3} placeholder="103.21.44.8&#10;49.36.12.90" className={textareaClass} />
          </Field>
          <div>
            <Button size="sm">Save security settings</Button>
          </div>
        </div>
      </section>

      <section className="mt-4 rounded-rmd border border-line bg-surface p-5">
        <h2 className="pb-3 text-body font-semibold text-ink">Recent admin logins</h2>
        <ul className="flex flex-col">
          {loginHistory.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-3 border-b border-line py-3 last:border-0">
              <div className="min-w-0 flex-1">
                <p className="text-label text-ink">{l.device}</p>
                <p className="text-micro text-ink-3">{l.location} · {l.time}</p>
              </div>
              {l.current && (
                <span className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-micro font-medium text-emerald-400">This session</span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
