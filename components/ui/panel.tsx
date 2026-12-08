import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

/** Flat cyan-tinted surface. 2px radius, hairline border, never a drop shadow. */
export function Panel({
  className,
  raised,
  as: As = "div",
  ...rest
}: HTMLAttributes<HTMLElement> & { raised?: boolean; as?: "div" | "section" | "article" | "aside" }) {
  return (
    <As
      className={cn(
        "rounded-panel border border-gridline",
        raised ? "bg-glass-raised" : "bg-glass",
        className,
      )}
      {...rest}
    />
  );
}

export function SectionTitle({ children, className, as: As = "h2", id }: { children: React.ReactNode; className?: string; as?: "h2" | "h3"; id?: string }) {
  return (
    <As id={id} className={cn("font-display text-lg font-semibold text-ice", className)}>
      {children}
    </As>
  );
}
