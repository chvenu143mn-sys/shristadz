import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  error?: string;
};

export function Textarea({ label, error, className, id, ...rest }: TextareaProps) {
  const fieldId = id || rest.name;
  return (
    <div className="ui-input-wrap">
      {label && (
        <label htmlFor={fieldId} className="ui-label">
          {label}
        </label>
      )}
      <textarea
        id={fieldId}
        className={cn("ui-textarea", error && "ui-input--error", className)}
        {...rest}
      />
      {error && <p className="ui-error">{error}</p>}
    </div>
  );
}