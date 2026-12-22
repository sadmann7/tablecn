import { act, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import * as BaseSortable from "@/registry/bases/base/ui/sortable";
import * as RadixSortable from "@/registry/bases/radix/ui/sortable";
import * as UiSdkSortable from "@/registry/bases/ui-sdk/ui/sortable";

const ROW_HEIGHT = 40;
const LIST_HEIGHT = 60;
// happy-dom doesn't resolve transforms to the matrix dnd-kit reads on drop.
const OVERLAY_TRANSFORM = "matrix(1, 0, 0, 1, 0, 0)";

const scrollTo = vi.fn();
const animate = vi.fn(() => ({}));

beforeEach(() => {
  scrollTo.mockClear();
  animate.mockClear();
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return getRect(this);
    },
  );
  Object.defineProperty(Element.prototype, "animate", {
    configurable: true,
    value: animate,
  });
});

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, "animate");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe.each([
  ["base", BaseSortable],
  ["ui-sdk", UiSdkSortable],
  ["radix", RadixSortable],
])("Sortable motion (%s)", (_base, ui) => {
  function Fruits() {
    const [value, setValue] = React.useState(["Apple", "Banana", "Cherry"]);

    return (
      <ui.Sortable value={value} onValueChange={setValue}>
        <ui.SortableContent ref={setListLayout} style={{ overflowY: "auto" }}>
          {value.map((fruit) => (
            <ui.SortableItem key={fruit} value={fruit}>
              <ui.SortableItemHandle aria-label={`Reorder ${fruit}`} />
            </ui.SortableItem>
          ))}
        </ui.SortableContent>
        <ui.SortableOverlay style={{ transform: OVERLAY_TRANSFORM }}>
          <div />
        </ui.SortableOverlay>
      </ui.Sortable>
    );
  }

  test.each([
    { isReduced: true, behavior: "instant", animations: 0 },
    { isReduced: false, behavior: "smooth", animations: 1 },
  ])(
    "scrolls and drops with reduced motion $isReduced",
    async ({ isReduced, behavior, animations }) => {
      vi.stubGlobal("matchMedia", () => ({ matches: isReduced }));
      render(<Fruits />);
      await settle();

      const handle = screen.getByLabelText("Reorder Banana");
      handle.focus();
      await pressKey(handle, "Space");
      await pressKey(handle, "ArrowDown");
      expect(scrollTo).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ behavior }),
      );

      await pressKey(handle, "ArrowUp");
      await pressKey(handle, "Space");
      expect(
        screen
          .getAllByRole("button")
          .map((button) => button.getAttribute("aria-label")),
      ).toEqual(["Reorder Banana", "Reorder Apple", "Reorder Cherry"]);
      expect(animate).toHaveBeenCalledTimes(animations);
    },
  );
});

function setListLayout(list: HTMLDivElement | null) {
  if (!list) return;
  Object.defineProperties(list, {
    clientHeight: { value: LIST_HEIGHT },
    scrollHeight: { value: ROW_HEIGHT * 3 },
    scrollTo: { value: scrollTo },
  });
}

function getRect(element: Element) {
  const item = element.closest("[data-slot=sortable-item]");
  if (item?.parentElement) {
    const index = [...item.parentElement.children].indexOf(item);
    return DOMRect.fromRect({
      y: index * ROW_HEIGHT,
      width: 200,
      height: ROW_HEIGHT,
    });
  }
  if (element.matches("[data-slot=sortable-content]")) {
    return DOMRect.fromRect({ width: 200, height: LIST_HEIGHT });
  }
  return DOMRect.fromRect({ y: ROW_HEIGHT, width: 200, height: ROW_HEIGHT });
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

async function pressKey(element: Element, code: string) {
  fireEvent.keyDown(element, { key: code, code });
  await settle();
}
