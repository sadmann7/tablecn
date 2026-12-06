import { RuleTester } from "oxlint/plugins-dev";

import { noCrossBaseImports } from "./no-cross-base-imports.ts";

const ruleTester = new RuleTester();

ruleTester.run("no-cross-base-imports", noCrossBaseImports, {
  valid: [
    {
      code: 'import { Calendar } from "@/registry/bases/base/ui/calendar";',
      filename:
        "/workspace/src/registry/bases/base/components/data-table/data-table-date-filter.tsx",
    },
    {
      code: 'import { Button } from "@/registry/bases/aria/ui/button";',
      filename: "/workspace/src/registry/bases/aria/ui/dialog.tsx",
    },
    {
      code: 'import { formatDate } from "@/lib/format";',
      filename:
        "/workspace/src/registry/bases/base/components/data-table/data-table-date-filter.tsx",
    },
    {
      code: 'import { IconPlaceholder } from "@/registry/icons/icon-placeholder";',
      filename:
        "/workspace/src/registry/bases/base/components/data-table/data-table-date-filter.tsx",
    },
    {
      code: 'import { Button } from "./button";',
      filename: "/workspace/src/registry/bases/base/ui/dialog.tsx",
    },
    {
      code: 'import { DataTable } from "@/registry/bases/radix/components/data-table/data-table";',
      filename: "/workspace/src/app/bases/components/radix-data-table-demo.tsx",
    },
  ],
  invalid: [
    {
      code: 'import { Calendar } from "@/registry/bases/radix/ui/calendar";',
      filename:
        "/workspace/src/registry/bases/base/components/data-table/data-table-date-filter.tsx",
      errors: [
        "Import from `@/registry/bases/base/ui/calendar` instead of `@/registry/bases/radix/ui/calendar`; files under `base` must not import from `radix`.",
      ],
    },
    {
      code: 'import { Kbd, KbdGroup } from "@/registry/bases/radix/ui/kbd";',
      filename:
        "/workspace/src/registry/bases/base/components/data-grid/data-grid-keyboard-shortcuts.tsx",
      errors: [
        "Import from `@/registry/bases/base/ui/kbd` instead of `@/registry/bases/radix/ui/kbd`; files under `base` must not import from `radix`.",
      ],
    },
    {
      code: 'export { Button } from "@/registry/bases/base/ui/button";',
      filename: "/workspace/src/registry/bases/aria/ui/dialog.tsx",
      errors: [
        "Import from `@/registry/bases/aria/ui/button` instead of `@/registry/bases/base/ui/button`; files under `aria` must not import from `base`.",
      ],
    },
    {
      code: 'export * from "@/registry/bases/radix/ui/select";',
      filename: "/workspace/src/registry/bases/aria/ui/calendar.tsx",
      errors: [
        "Import from `@/registry/bases/aria/ui/select` instead of `@/registry/bases/radix/ui/select`; files under `aria` must not import from `radix`.",
      ],
    },
    {
      code: 'import { Calendar } from "../../../radix/ui/calendar";',
      filename:
        "/workspace/src/registry/bases/base/components/data-table/data-table-date-filter.tsx",
      errors: [
        "Import from `@/registry/bases/base/ui/calendar` instead of `../../../radix/ui/calendar`; files under `base` must not import from `radix`.",
      ],
    },
    {
      code: 'const mod = import("@/registry/bases/radix/ui/popover");',
      filename:
        "/workspace/src/registry/bases/base/components/data-table/data-table-filter-menu.tsx",
      errors: [
        "Import from `@/registry/bases/base/ui/popover` instead of `@/registry/bases/radix/ui/popover`; files under `base` must not import from `radix`.",
      ],
    },
  ],
});
