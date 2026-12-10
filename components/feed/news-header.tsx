import { Segmented } from "@/components/ui/segmented";
import { DemoBadge } from "@/components/ui/badges";

export function NewsHeader({ current, demoBadge = true }: { current: "feed" | "hotspots" | "calendar" | "database"; demoBadge?: boolean }) {
  return (
    <div className="flex h-14 items-center gap-3 px-3 sm:px-4">
      <Segmented
        label="News views"
        value={current}
        className="w-full max-w-md"
        options={[
          { value: "feed", label: "Feed", href: "/" },
          { value: "hotspots", label: "Hotspots", href: "/hotspots" },
          { value: "calendar", label: "Calendar", href: "/calendar" },
          { value: "database", label: "Database", href: "/database" },
        ]}
      />
      {demoBadge && (
        <span className="ml-auto hidden sm:block">
          <DemoBadge />
        </span>
      )}
    </div>
  );
}
