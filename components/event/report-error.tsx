"use client";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function ReportError() {
  const toast = useToast();
  return (
    <Button variant="ghost" size="sm" onClick={() => toast("Thanks. Error reports open with accounts; for now, email us.")}>
      Report an error
    </Button>
  );
}
