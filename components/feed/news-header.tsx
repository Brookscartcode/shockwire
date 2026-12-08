import { Segmented } from "@/components/ui/segmented";
import { DemoBadge } from "@/components/ui/badges";

export function NewsHeader({ current }: { current: "feed" | "hotspots" | "database" }) {
  return (
    <div className="flex h-14 items-center gap-3 px-3 sm:px-4">
      <Segmented
        label="News views"
        value={current}
        className="w-full max-w-sm"
        options={[
          { value: "feed", label: "Feed", href: "/" },
          { value: "hotspots", label: "Hotspots", href: "/hotspots" },
          { value: "database", label: "Database", href: "/database" },
        ]}
      />
      <DemoBadge className="ml-auto hidden sm:inline-flex" />
    </div>
  );
}
