import type * as ReactDb from "@tanstack/react-db";

import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SkaterSchema } from "@/app/data-grid-multiplayer/lib/validation";
import type * as DataGridHook from "@/registry/bases/radix/hooks/use-data-grid";

import { TooltipProvider } from "@/registry/bases/radix/ui/tooltip";

import { DataGridMultiplayerDemo } from "../data-grid-multiplayer-demo";

type GridOptions = DataGridHook.UseDataGridProps<SkaterSchema>;

const mocks = vi.hoisted(() => ({
  options: null as unknown,
  startUpload: vi.fn(),
  skaters: [] as unknown[],
  send: vi.fn(),
}));

vi.mock("../data-grid-share-menu", () => ({ DataGridShareMenu: () => null }));
vi.mock("@/lib/uploadthing", () => ({
  useUploadThing: () => ({ startUpload: mocks.startUpload }),
}));
vi.mock("@/hooks/use-multiplayer-room", () => {
  const room = {
    collection: {
      get toArray() {
        return mocks.skaters;
      },
      insert: mocks.send,
      update: mocks.send,
      delete: mocks.send,
    },
    users: {},
    currentUserId: "me",
    sendActiveCell: vi.fn(),
  };
  return { useMultiplayerRoom: () => room };
});
vi.mock("@tanstack/react-db", async (importOriginal) => ({
  ...(await importOriginal<typeof ReactDb>()),
  useLiveQuery: () => ({ data: mocks.skaters, isError: false }),
}));
vi.mock(
  "@/registry/bases/radix/hooks/use-data-grid",
  async (importOriginal) => {
    const actual = await importOriginal<typeof DataGridHook>();
    return {
      ...actual,
      useDataGrid: (options: Parameters<typeof actual.useDataGrid>[0]) => {
        mocks.options = options;
        return actual.useDataGrid(options);
      },
    };
  },
);

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  localStorage.clear();
  mocks.skaters = [];
  mocks.startUpload.mockReset().mockResolvedValue([getUpload("mine")]);
  fetchMock.mockReset().mockResolvedValue(new Response("{}"));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("multiplayer demo uploads", () => {
  it("deletes an upload with its token, even after a reload", async () => {
    renderDemo();
    await upload();
    cleanup();
    renderDemo();
    await deleteFiles(["mine"]);

    expect(getSentFiles()).toEqual([{ key: "mine", token: "mine-token" }]);
  });

  it("keeps the token out of the cell the room shares", async () => {
    renderDemo();

    expect(JSON.stringify(await upload())).not.toContain("token");
  });

  it("doesn't ask to delete files from someone else or from the seed", async () => {
    renderDemo();
    await upload();
    await deleteFiles(["theirs", "seed-1"]);
    expect(fetchMock).not.toHaveBeenCalled();

    await deleteFiles(["theirs", "mine"]);
    expect(getSentFiles()).toEqual([{ key: "mine", token: "mine-token" }]);
  });

  it("keeps a file that a duplicated row still uses", async () => {
    mocks.skaters = [getSkater("row-1"), getSkater("row-2")];
    renderDemo();
    await upload();
    await deleteFiles(["mine"]);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("can retry a delete that failed", async () => {
    renderDemo();
    await upload();
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 500 }));

    await expect(deleteFiles(["mine"])).rejects.toThrow("Couldn't delete");
    await deleteFiles(["mine"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("lets a file leave the cell once its token stops working", async () => {
    renderDemo();
    await upload();
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 403 }));

    await deleteFiles(["mine"]);
    await deleteFiles(["mine"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("leaves files alone when a row is deleted or the grid unmounts", async () => {
    mocks.skaters = [getSkater("row-1")];
    renderDemo();
    await upload();
    const table = getOptions();
    act(() => {
      table.onDataChange?.([], {
        reason: "delete-rows",
        changes: [],
        addedRows: [],
        removedRows: [getSkater("row-1")],
      } as unknown as Parameters<NonNullable<GridOptions["onDataChange"]>>[1]);
    });
    cleanup();

    expect(mocks.send).toHaveBeenCalledWith(["row-1"]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

function renderDemo() {
  return render(<DataGridMultiplayerDemo roomId="lobby" isUploadConfigured />, {
    wrapper: TooltipProvider,
  });
}

function getOptions() {
  return mocks.options as GridOptions;
}

function upload() {
  return getOptions().uploadFiles?.({
    files: [new File(["a"], "a.png", { type: "image/png" })],
    rowId: "row-1",
    columnId: "media",
  });
}

async function deleteFiles(fileIds: string[]) {
  await getOptions().deleteFiles?.({
    fileIds,
    rowId: "row-1",
    columnId: "media",
  });
}

function getSentFiles(): unknown {
  const body = fetchMock.mock.calls.at(-1)?.[1]?.body;
  return (JSON.parse(body as string) as { files: unknown }).files;
}

function getUpload(key: string) {
  return {
    key,
    name: "a.png",
    size: 1,
    type: "image/png",
    ufsUrl: `https://example.com/${key}`,
    serverData: { deleteToken: `${key}-token` },
  };
}

function getSkater(id: string): SkaterSchema {
  const now = new Date(2024, 0, 1);
  return {
    id,
    order: 1,
    name: id,
    email: null,
    stance: null,
    style: null,
    status: null,
    yearsSkating: null,
    startedSkating: null,
    isPro: false,
    tricks: null,
    media: [{ id: "mine", name: "a.png", size: 1, type: "image/png" }],
    createdAt: now,
    updatedAt: now,
  };
}
