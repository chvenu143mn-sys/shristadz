import { cn } from "@/utils/cn";
import "@/features/ui/ui.css";

type CardProps = React.HTMLAttributes<HTMLDivElement>;

export function Card({ className, ...rest }: CardProps) {
  return <div className={cn("ui-card", className)} {...rest} />;
}