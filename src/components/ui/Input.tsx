import { cn } from "@/utils/cn";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  helper?: string;
  error?: string;
};

export function Input({ label, helper, error, type, className, id, ...rest }: InputProps) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";
  const resolvedType = isPassword && showPassword ? "text" : type;
  const fieldId = id || rest.name;

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={fieldId} className="text-label text-ink-2">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={fieldId}
          type={resolvedType}
          className={cn(
            "h-11 w-full rounded-rmd border border-line bg-surface px-4 text-body text-ink placeholder:text-ink-3",
            "focus:border-accent focus:ring-2 focus:ring-accent-soft focus:outline-none",
            error && "border-error focus:border-error focus:ring-error/20",
            isPassword && "pr-12",
            className
          )}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword(v => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink"
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {error ? (
        <p className="text-micro text-error">{error}</p>
      ) : helper ? (
        <p className="text-micro text-ink-3">{helper}</p>
      ) : null}
    </div>
  );
}