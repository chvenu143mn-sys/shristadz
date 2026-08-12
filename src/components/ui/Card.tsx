import { cn } from "@/utils/cn";

type CardProps = React.HTMLAttributes<HTMLDivElement>;

export function Card({ className, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-rlg border border-line bg-surface transition-colors duration-state ease-calm hover:border-line-strong",
        className
      )}
      {...rest}
    />
  );
}