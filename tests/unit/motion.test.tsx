import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RollingNumber } from "@/components/ui/rolling-number";

describe("RollingNumber", () => {
  it("keeps the real text and gives every digit its column position", () => {
    const html = renderToStaticMarkup(<RollingNumber value="1,042.70" />);
    expect(html.replace(/<[^>]+>/g, "")).toBe("1,042.70");
    expect(html.match(/class="roll-digit"/g)).toHaveLength(6);
    expect(html).toContain("--d:4");
  });
});
