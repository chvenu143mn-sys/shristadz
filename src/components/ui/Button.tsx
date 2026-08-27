import { cn } from "@/utils/cn";
import { Loader2 } from "lucide-react";
import "@/features/ui/ui.css";

type IconButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  active?: boolean;
  size?: number;
};

export function IconButton({ label, active, size = 48, className, children, ...rest }: IconButtonProps) {
  const px = `${size}px`;
  return (
    <button
      type="button"
      aria-label={label}
      className={cn(
        "inline-flex items-center justify-center rounded-full text-ink-2 transition-colors duration-state ease-calm",
        "hover:bg-surface-2 hover:text-ink active:scale-95",
        "disabled:opacity-40 disabled:pointer-events-none",
        active && "text-ink",
        className
      )}
      style={{ width: px, height: px }}
      {...rest}
    >
      {children}
    </button>
  );
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "destructive";
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
  loading?: boolean;
};

export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  loading = false,
  className,
  children,
  disabled,
  ...rest
}: ButtonProps) {
  const sizeCls = { sm: "ui-btn--sm", md: "ui-btn--md", lg: "ui-btn--lg" }[size];
  const variantCls = {
    primary: "ui-btn--primary",
    secondary: "ui-btn--secondary",
    ghost: "ui-btn--ghost",
    destructive: "ui-btn--destructive",
  }[variant];
  return (
    <button
      type="button"
      disabled={disabled || loading}
      data-loading={loading ? "" : undefined}
      className={cn("ui-btn", sizeCls, variantCls, fullWidth && "ui-btn--full", className)}
      {...rest}
    >
      {loading && <Loader2 size={16} strokeWidth={2} className="animate-spin" />}
      {children}
    </button>
  );
}