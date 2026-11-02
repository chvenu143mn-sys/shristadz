import { cn } from "@/utils/cn";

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
        "inline-flex items-center justify-center rounded-full text-ink transition-colors duration-state ease-calm",
        "hover:bg-white/8 active:scale-95 active:bg-white/12",
        "disabled:opacity-40 disabled:pointer-events-none",
        active && "text-accent",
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
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
};

export function Button({
  variant = "primary",
  size = "md",
  fullWidth = false,
  className,
  children,
  ...rest
}: ButtonProps) {
  const sizes = {
    sm: "h-9 px-4 text-label",
    md: "h-11 px-5 text-label",
    lg: "h-12 px-6 text-body",
  };
  const variants = {
    primary: "bg-accent text-accent-ink hover:brightness-110 active:brightness-95",
    secondary: "bg-white/8 text-ink hover:bg-white/12 border border-line",
    ghost: "text-ink-2 hover:text-ink hover:bg-white/8",
  };
  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors duration-state ease-calm active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none",
        sizes[size],
        variants[variant],
        fullWidth && "w-full",
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
