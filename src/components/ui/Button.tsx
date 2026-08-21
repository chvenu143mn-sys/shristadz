import { cn } from "@/utils/cn";
import { Loader2 } from "lucide-react";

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
  const sizes = {
    sm: "h-9 px-4 text-label",
    md: "h-11 px-5 text-label",
    lg: "h-12 px-6 text-body",
  };
  const variants = {
    primary: "bg-accent text-accent-ink hover:bg-accent-hover active:brightness-95 rounded-rmd font-semibold",
    secondary: "bg-surface text-ink hover:bg-surface-2 border border-line rounded-rmd font-semibold",
    ghost: "text-ink-2 hover:text-ink hover:bg-surface-2 rounded-rmd font-semibold",
    destructive: "bg-error text-white hover:opacity-90 rounded-rmd font-semibold",
  };
  return (
    <button
      type="button"
      disabled={disabled || loading}
      data-loading={loading ? "" : undefined}
      className={cn(
        "inline-flex items-center justify-center gap-2 transition-all duration-state ease-calm active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none",
        sizes[size],
        variants[variant],
        fullWidth && "w-full",
        className
      )}
      {...rest}
    >
      {loading && <Loader2 size={16} strokeWidth={2} className="animate-spin" />}
      {children}
    </button>
  );
}