import { cn } from "@/utils/cn";

export function AdminBrand({ height = 26 }: { height?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/getnayi-wordmark-tight.svg"
      alt="Getnayi"
      className="mx-auto mb-5 block"
      style={{ height }}
    />
  );
}

type FieldProps = {
  label: string;
  children: React.ReactNode;
  hint?: string;
};

export function Field({ label, children, hint }: FieldProps) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-label font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-micro text-ink-3">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "h-10 w-full rounded-rsm border border-line bg-surface px-3 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none";

export const textareaClass =
  "w-full rounded-rsm border border-line bg-surface px-3 py-2.5 text-label text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none";

export const selectClass = cn(inputClass, "appearance-none pr-8");

export function Toggle({ defaultChecked = false, checked, onChange, name }: { defaultChecked?: boolean; checked?: boolean; onChange?: (v: boolean) => void; name?: string }) {
  const isControlled = checked !== undefined;
  return (
    <input
      type="checkbox"
      name={name}
      {...(isControlled ? { checked } : { defaultChecked })}
      onChange={(e) => onChange?.((e.target as HTMLInputElement).checked)}
      className="h-5 w-9 cursor-pointer appearance-none rounded-full bg-white/12 transition-colors duration-state ease-calm checked:bg-accent relative before:absolute before:left-0.5 before:top-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
      aria-label="Toggle"
    />
  );
}
