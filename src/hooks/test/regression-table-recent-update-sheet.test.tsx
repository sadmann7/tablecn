import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { Task } from "@/db/schema";

import { UpdateTaskSheet } from "@/app/components/update-task-sheet";

vi.mock("@/app/lib/actions", () => ({
  updateTask: vi.fn(async () => ({ data: null, error: null })),
}));

describe("UpdateTaskSheet", () => {
  it("loads the chosen task each time the sheet opens", () => {
    const view = render(<UpdateTaskSheet open task={null} />);

    view.rerender(
      <UpdateTaskSheet open task={createTask("1", "Fix login", 2)} />,
    );
    expect(getFieldValues()).toEqual(["Fix login", "2"]);

    view.rerender(<UpdateTaskSheet open={false} task={null} />);
    view.rerender(
      <UpdateTaskSheet open task={createTask("2", "Write docs", 5)} />,
    );
    expect(getFieldValues()).toEqual(["Write docs", "5"]);

    view.rerender(
      <UpdateTaskSheet open task={createTask("3", "Ship it", 8)} />,
    );
    expect(getFieldValues()).toEqual(["Ship it", "8"]);
  });
});

function getFieldValues() {
  return ["Title", "Estimated Hours"].map(
    (label) => screen.getByLabelText<HTMLInputElement>(label).value,
  );
}

function createTask(id: string, title: string, estimatedHours: number): Task {
  return {
    id,
    code: `TASK-${id}`,
    title,
    status: "todo",
    priority: "low",
    label: "bug",
    estimatedHours,
    archived: false,
    createdAt: new Date(2026, 0, 1),
    updatedAt: null,
  };
}
