import { z } from "zod";

const STORAGE_KEY = "multiplayer-upload-delete-tokens";

interface UploadDeleteToken {
  key: string;
  token: string;
}

export function saveUploadDeleteTokens(files: UploadDeleteToken[]) {
  const tokens = readTokens();
  for (const { key, token } of files) tokens.set(key, token);
  writeTokens(tokens);
}

export function getUploadDeleteTokens(fileKeys: string[]): UploadDeleteToken[] {
  const tokens = readTokens();
  return fileKeys.flatMap((key) => {
    const token = tokens.get(key);
    return token ? [{ key, token }] : [];
  });
}

export function removeUploadDeleteTokens(fileKeys: string[]) {
  const tokens = readTokens();
  for (const key of fileKeys) tokens.delete(key);
  writeTokens(tokens);
}

const tokensSchema = z.record(z.string(), z.string());

function readTokens() {
  try {
    const stored: unknown = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? "{}",
    );
    const result = tokensSchema.safeParse(stored);
    return new Map(result.success ? Object.entries(result.data) : []);
  } catch {
    return new Map<string, string>();
  }
}

function writeTokens(tokens: Map<string, string>) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(Object.fromEntries(tokens)),
    );
  } catch {
    // Without storage, the file can still be removed from its cell.
  }
}
