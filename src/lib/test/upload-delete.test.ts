// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  deleteFiles: vi.fn(),
  env: { UPLOADTHING_TOKEN: "test-secret" } as { UPLOADTHING_TOKEN?: string },
}));

vi.mock("@/env", () => ({ env: mocks.env }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: () => Promise.resolve({ success: true }),
  rateLimitResponse: vi.fn(),
}));
vi.mock("uploadthing/server", () => ({
  UTApi: class {
    deleteFiles = mocks.deleteFiles;
  },
}));

const { POST } = await import("@/app/api/uploadthing/delete/route");
const { createUploadDeleteToken } = await import("@/lib/upload-delete-token");

beforeEach(() => {
  mocks.env.UPLOADTHING_TOKEN = "test-secret";
  mocks.deleteFiles.mockReset().mockResolvedValue({ success: true });
});

describe("deleting an upload", () => {
  it("deletes files sent with the tokens from their upload", async () => {
    const response = await send({ files: [getFile("one"), getFile("two")] });

    expect(response.status).toBe(200);
    expect(mocks.deleteFiles).toHaveBeenCalledExactlyOnceWith(["one", "two"]);
  });

  it.each([
    ["a made-up token", { key: "one", token: "nope" }],
    ["another file's token", { ...getFile("two"), key: "one" }],
    ["a cut token", { key: "one", token: getFile("one").token.slice(0, -4) }],
  ])("deletes nothing when one file has %s", async (_name, file) => {
    const response = await send({ files: [getFile("three"), file] });

    expect(response.status).toBe(403);
    expect(mocks.deleteFiles).not.toHaveBeenCalled();
  });

  it("rejects a token signed with an older secret", async () => {
    const file = getFile("one");
    mocks.env.UPLOADTHING_TOKEN = "rotated-secret";

    expect((await send({ files: [file] })).status).toBe(403);
    expect(mocks.deleteFiles).not.toHaveBeenCalled();
  });

  it("deletes nothing without a secret", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const file = getFile("one");
    mocks.env.UPLOADTHING_TOKEN = undefined;

    expect((await send({ files: [file] })).status).toBe(500);
    expect(mocks.deleteFiles).not.toHaveBeenCalled();
  });

  it.each([
    ["keys without tokens", { fileKeys: ["one"] }],
    ["no files", { files: [] }],
    ["a missing token", { files: [{ key: "one" }] }],
    ["a key that isn't text", { files: [{ key: ["one"], token: "a" }] }],
    [
      "too many files",
      { files: Array.from({ length: 101 }, () => getFile("one")) },
    ],
    ["null", null],
  ])("rejects a body with %s", async (_name, body) => {
    expect((await send(body)).status).toBe(400);
    expect(mocks.deleteFiles).not.toHaveBeenCalled();
  });

  it("rejects a body that isn't JSON", async () => {
    const response = await POST(
      new Request("http://localhost/", { method: "POST", body: "{" }),
    );

    expect(response.status).toBe(400);
    expect(mocks.deleteFiles).not.toHaveBeenCalled();
  });
});

function getFile(key: string) {
  return { key, token: createUploadDeleteToken(key) };
}

function send(body: unknown) {
  return POST(
    new Request("http://localhost/", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
}
