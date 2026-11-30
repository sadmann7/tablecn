import { act, fireEvent, render, screen } from "@testing-library/react";
import * as fc from "fast-check";
import { describe, expect, it, vi } from "vitest";

import { ActionBarTooltipItem } from "@/components/action-bar-tooltip-item";
import { DocsLink } from "@/components/layouts/docs-link";
import { SiteHeader } from "@/components/layouts/site-header";
import { SkipNav } from "@/components/skip-nav";
import { DEFAULT_BASE } from "@/lib/constants";
import {
  ActionBar,
  ActionBarGroup,
} from "@/registry/bases/radix/ui/action-bar";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@/registry/bases/radix/ui/toggle-group";
import { TooltipProvider } from "@/registry/bases/radix/ui/tooltip";

const navigation = vi.hoisted(() => ({
  segment: null as string | null,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => `/${navigation.segment ?? ""}`,
  useSelectedLayoutSegment: () => navigation.segment,
}));

describe.each(["horizontal", "vertical"] as const)(
  "ToggleGroupItem (%s outline, no spacing)",
  (orientation) => {
    function getItemClasses() {
      render(
        <ToggleGroup
          type="single"
          variant="outline"
          spacing={0}
          orientation={orientation}
        >
          <ToggleGroupItem value="a">A</ToggleGroupItem>
          <ToggleGroupItem value="b">B</ToggleGroupItem>
        </ToggleGroup>,
      );
      return screen
        .getByRole("radio", { name: "B" })
        .className.split(" ")
        .filter((name) =>
          name.startsWith(`group-data-${orientation}/toggle-group:`),
        );
    }

    it("keeps the same margin on hover", () => {
      const hoverMargins = getItemClasses().filter((name) =>
        /:hover:-?m[setb]?-/.test(name),
      );

      expect(hoverMargins).toEqual([]);
    });

    it("draws the divider on the hovered item's own start edge", () => {
      const side = orientation === "horizontal" ? "s" : "t";
      const classes = getItemClasses();

      expect(classes).toContainEqual(
        expect.stringMatching(new RegExp(`:not-first:-m${side}-px$`)),
      );
      expect(classes).toContainEqual(
        expect.stringMatching(
          new RegExp(`:not-first:hover:border-${side}-(?!transparent)`),
        ),
      );
    });
  },
);

describe("ActionBarTooltipItem", () => {
  function renderItem() {
    render(
      <TooltipProvider>
        <button type="button">Before</button>
        <ActionBar open>
          <ActionBarGroup>
            <ActionBarTooltipItem label="Export" icon={<span />} />
          </ActionBarGroup>
        </ActionBar>
      </TooltipProvider>,
    );
    return screen.getByRole("button", { name: "Export" });
  }

  it("keeps the tooltip shut when focus returns from a closed menu", () => {
    const item = renderItem();

    act(() => {
      fireEvent.focus(item, { relatedTarget: null });
    });

    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("opens the tooltip when focus moves in from another element", () => {
    const item = renderItem();

    act(() => {
      fireEvent.focus(item, {
        relatedTarget: screen.getByRole("button", { name: "Before" }),
      });
    });

    expect(screen.getByRole("tooltip").textContent).toBe("Export");
  });
});

describe("SkipNav", () => {
  it("stacks above the sticky site header when focused", () => {
    render(
      <>
        <SkipNav />
        <SiteHeader />
      </>,
    );

    const skipNavZ = getZIndex(
      screen.getByRole("link", { name: "Skip to content" }),
      "focus-visible:",
    );
    const headerZ = getZIndex(screen.getByRole("banner"), "");

    expect(skipNavZ).toBeGreaterThan(headerZ);
  });
});

describe("DocsLink", () => {
  it("points at the default base's docs page for the current demo", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(
          null,
          "bases",
          "data-grid",
          "data-grid-doom",
          "data-grid-multiplayer",
          "data-grid-rapid",
          "data-table-launch",
        ),
        (segment) => {
          navigation.segment = segment;
          const { unmount } = render(<DocsLink />);
          const component = segment?.startsWith("data-grid")
            ? "data-grid"
            : "data-table";

          expect(
            screen.getByRole("link", { name: "Docs" }).getAttribute("href"),
          ).toBe(
            `https://diceui.com/docs/components/${DEFAULT_BASE}/${component}`,
          );
          unmount();
        },
      ),
      { numRuns: 20 },
    );
  });
});

function getZIndex(element: HTMLElement, variant: string) {
  const match = element.className
    .split(" ")
    .map((name) => name.match(new RegExp(`^${variant}z-(\\d+)$`))?.[1])
    .find(Boolean);
  if (!match) throw new Error(`No ${variant}z-* class on the element`);
  return Number(match);
}
