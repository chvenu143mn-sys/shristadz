import { cn } from "@/utils/cn";

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  error?: string;
};

export function Textarea({ label, error, className, id, ...rest }: TextareaProps) {
  const fieldId = id || rest.name;
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={fieldId} className="text-label text-ink-2">
          {label}
        </label>
      )}
      <textarea
        id={fieldId}
        className={cn(
          "min-h-[96px] w-full resize-y rounded-rmd border border-line bg-surface p-4 text-body text-ink placeholder:text-ink-3",
          "focus:border-accent focus:ring-2 focus:ring-accent-soft focus:outline-none",
          error && "border-error focus:border-error focus:ring-error/20",
          className
        )}
        {...rest}
      />
      {error && <p className="text-micro text-error">{error}</p>}
    </div>
  );
}