import type { ColumnDef } from "@tanstack/react-table";

import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { DataGridFeatures } from "@/lib/data-grid-features";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/registry/bases/radix/ui/direction", () => ({
  useDirection: () => "ltr",
}));

const originalTimeZone = process.env.TZ;
let unmount: (() => void) | undefined;

describe("DataGrid locale hydration", () => {
  beforeAll(() => loadGrid(), 30_000);

  afterEach(() => {
    unmount?.();
    unmount = undefined;
    document.body.innerHTML = "";
    process.env.TZ = originalTimeZone;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("hydrates number and date cells when the browser's locale and timezone differ from the server's", async () => {
    const { html, container, onRecoverableError } =
      await renderOnServerAndHydrate();

    expect(html).toContain("$1,234,567.89");
    expect(html).toContain("1/15/2024");
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(getCellText(container, "salary")).toBe("1.234.567,89 $");
    expect(getCellText(container, "startDate")).toBe("15.1.2024");
    expect(getCellText(container, "lastSeen")).toBe("16.1.2024");
  });

  it("formats cells in the locale passed to useDataGrid on the server and in the browser", async () => {
    const { html, container, onRecoverableError } =
      await renderOnServerAndHydrate("fr-FR");

    expect(html.replace(/\s/g, " ")).toContain("1 234 567,89 $US");
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(getCellText(container, "salary")).toBe("1 234 567,89 $US");
    expect(getCellText(container, "startDate")).toBe("15/01/2024");
  });
});

interface Employee {
  id: string;
  salary: number;
  startDate: string;
  lastSeen: Date;
}

async function renderOnServerAndHydrate(locale?: string) {
  process.env.TZ = "UTC";
  const server = await loadGrid();
  const { renderToString } = await import("react-dom/server");
  const html = renderToString(<server.Grid locale={locale} />);

  vi.resetModules();
  emulateBrowser("de-DE", "Pacific/Kiritimati");
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    DOMRect.fromRect({ width: 1200, height: 600 }),
  );
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(1200);

  const client = await loadGrid();
  const { hydrateRoot } = await import("react-dom/client");
  const container = document.createElement("div");
  container.innerHTML = html;
  document.body.append(container);

  const onRecoverableError = vi.fn();
  const root = await client.React.act(async () =>
    hydrateRoot(container, <client.Grid locale={locale} />, {
      onRecoverableError,
    }),
  );
  unmount = () => client.React.act(() => root.unmount());

  return { html, container, onRecoverableError };
}

const data: Employee[] = Array.from({ length: 20 }, (_, index) => ({
  id: String(index),
  salary: 1234567.89,
  startDate: "2024-01-15",
  lastSeen: new Date("2024-01-15T12:00:00Z"),
}));

const columns: ColumnDef<DataGridFeatures, Employee>[] = [
  {
    id: "salary",
    accessorKey: "salary",
    header: "Salary",
    meta: {
      label: "Salary",
      variant: "number",
      format: { style: "currency", currency: "USD" },
    },
  },
  {
    id: "startDate",
    accessorKey: "startDate",
    header: "Start date",
    meta: { label: "Start date", variant: "date" },
  },
  {
    id: "lastSeen",
    accessorKey: "lastSeen",
    header: "Last seen",
    meta: { label: "Last seen", variant: "date" },
  },
];

async function loadGrid() {
  const [React, { DataGrid }, { useDataGrid }, { TooltipProvider }] =
    await Promise.all([
      import("react"),
      import("@/registry/bases/radix/components/data-grid/data-grid"),
      import("@/registry/bases/radix/hooks/use-data-grid"),
      import("@/registry/bases/radix/ui/tooltip"),
    ]);

  function Grid({ locale }: { locale?: string }) {
    const dataGrid = useDataGrid({
      data,
      columns,
      getRowId: (row) => row.id,
      locale,
    });
    return (
      <TooltipProvider>
        <DataGrid {...dataGrid} height={600} />
      </TooltipProvider>
    );
  }

  return { React, Grid };
}

const OriginalNumberFormat = Intl.NumberFormat;
const OriginalDateTimeFormat = Intl.DateTimeFormat;

function emulateBrowser(locale: string, timeZone: string) {
  process.env.TZ = timeZone;
  vi.stubGlobal(
    "Intl",
    Object.assign(Object.create(Intl), {
      NumberFormat: function NumberFormat(
        locales?: Intl.LocalesArgument,
        options?: Intl.NumberFormatOptions,
      ) {
        return new OriginalNumberFormat(locales ?? locale, options);
      },
      DateTimeFormat: function DateTimeFormat(
        locales?: Intl.LocalesArgument,
        options?: Intl.DateTimeFormatOptions,
      ) {
        return new OriginalDateTimeFormat(locales ?? locale, {
          timeZone,
          ...options,
        });
      },
    }),
  );
  const toLocaleDateString = Date.prototype.toLocaleDateString;
  vi.spyOn(Date.prototype, "toLocaleDateString").mockImplementation(function (
    this: Date,
    locales?: Intl.LocalesArgument,
    options?: Intl.DateTimeFormatOptions,
  ) {
    return toLocaleDateString.call(this, locales ?? locale, {
      timeZone,
      ...options,
    });
  });
}

function getCellText(container: HTMLElement, columnId: string) {
  return container
    .querySelector(`[role="gridcell"][data-column-id="${columnId}"]`)
    ?.textContent?.replace(/\s/g, " ");
}
