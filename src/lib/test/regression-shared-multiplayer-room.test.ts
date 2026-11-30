import * as fc from "fast-check";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

import type { RowPayload, ServerMessage } from "../../../party/types";

import { createSeedRows } from "../../../party/seeds";

vi.mock("partyserver", () => ({
  routePartykitRequest: vi.fn(),
  Server: class {
    name = "public";
    ctx = { storage: { put: () => Promise.resolve() } };
    broadcasts: string[] = [];
    broadcast(message: string) {
      this.broadcasts.push(message);
    }
    getConnections() {
      return [];
    }
  },
}));

interface Sender {
  id: string;
  state: { userId: string };
  send: (message: string) => void;
}

interface Room {
  rows: RowPayload[];
  broadcasts: string[];
  onMessage: (sender: Sender, message: string) => void;
}

const SkaterRoom = await loadRoom();

describe("SkaterRoom", () => {
  it("acks a resent row insert without adding the rows twice", () => {
    const seeds = createSeedRows();

    fc.assert(
      fc.property(
        fc.subarray(seeds, { minLength: 1, maxLength: 5 }),
        (resent) => {
          const room = new SkaterRoom();
          room.rows = structuredClone(seeds);
          const replies: ServerMessage[] = [];

          room.onMessage(
            createSender(replies),
            JSON.stringify({
              type: "rows-add",
              mutationId: "mutation-1",
              rows: resent,
            }),
          );

          expect(replies).toEqual([{ type: "ack", mutationId: "mutation-1" }]);
          expect(room.rows).toHaveLength(seeds.length);
          expect(room.broadcasts).toEqual([]);
        },
      ),
      { numRuns: 25 },
    );
  });

  it("adds only the new rows when a resent insert mixes in new ones", () => {
    const seeds = createSeedRows();
    const room = new SkaterRoom();
    room.rows = structuredClone(seeds.slice(0, 3));
    const replies: ServerMessage[] = [];

    room.onMessage(
      createSender(replies),
      JSON.stringify({
        type: "rows-add",
        mutationId: "mutation-1",
        rows: seeds.slice(0, 4),
      }),
    );

    expect(replies).toEqual([{ type: "ack", mutationId: "mutation-1" }]);
    expect(room.rows.map((row) => row.id)).toEqual(
      seeds.slice(0, 4).map((row) => row.id),
    );
    expect(room.broadcasts.map((message) => JSON.parse(message))).toEqual([
      { type: "rows-add", rows: [seeds[3]], userId: "user-1" },
    ]);
  });
});

function createSender(replies: ServerMessage[]): Sender {
  return {
    id: "connection-1",
    state: { userId: "user-1" },
    send: (message) => replies.push(JSON.parse(message) as ServerMessage),
  };
}

async function loadRoom() {
  const room = await import(
    /* @vite-ignore */ path.resolve(
      import.meta.dirname,
      "../../../party/index.ts",
    )
  );
  return room.SkaterRoom as new () => Room;
}
