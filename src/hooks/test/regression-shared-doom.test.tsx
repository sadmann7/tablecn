import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { DataGridDoomDemo } from "@/app/data-grid-doom/components/data-grid-doom-demo";
import { getDoomParams } from "@/app/data-grid-doom/lib/params";
import { TooltipProvider } from "@/registry/bases/radix/ui/tooltip";

vi.mock("@/app/data-grid-doom/lib/doom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/data-grid-doom/lib/doom")>()),
  loadDoom: () =>
    Promise.resolve({
      pixels: () => null,
      frame: () => 0,
      step: () => {},
      key: () => {},
      mouse: () => {},
      setMuted: () => {},
      setPaused: () => {},
      isMenuOrMapOpen: () => false,
    }),
}));

describe("DataGridDoomDemo", () => {
  it.each([
    [
      "mode=gradient&res=320",
      "Rendered across 200 data grid rows, over 64,000 cells",
    ],
    ["mode=dom&res=40", "Rendered across 1,000 data grid cells"],
  ])("describes what %s renders across", async (search, description) => {
    render(
      <TooltipProvider>
        <DataGridDoomDemo {...getDoomParams(new URLSearchParams(search))} />
      </TooltipProvider>,
    );

    expect(await screen.findByText(description)).toBeTruthy();
  });
});
