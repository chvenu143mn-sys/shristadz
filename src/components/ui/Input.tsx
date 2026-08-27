import { cn } from "@/utils/cn";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import "@/features/ui/ui.css";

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
    <div className="ui-input-wrap">
      {label && (
        <label htmlFor={fieldId} className="ui-label">
          {label}
        </label>
      )}
      <div style={{ position: "relative" }}>
        <input
          id={fieldId}
          type={resolvedType}
          className={cn("ui-input", error && "ui-input--error", isPassword && "ui-input--withIcon", className)}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword(v => !v)}
            className="ui-eye"
          >
            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {error ? (
        <p className="ui-error">{error}</p>
      ) : helper ? (
        <p className="ui-helper">{helper}</p>
      ) : null}
    </div>
  );
}