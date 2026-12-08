import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export const inputClass =
  "min-h-11 w-full rounded-panel border border-steel bg-glass px-3 text-ice placeholder:text-steel focus:border-signal aria-[invalid=true]:border-sunset";

/** A labeled form field with an optional hint and error, wired up for screen readers. */
export function Field({
  id,
  label,
  hint,
  error,
  children,
  className,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1", className)}>
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-steel">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-sunset">
          {error}
        </p>
      ) : null}
    </div>
  );
}
