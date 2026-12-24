import { createHmac, timingSafeEqual } from "node:crypto";

import { env } from "@/env";

export function createUploadDeleteToken(fileKey: string) {
  return getSignature(fileKey).toString("base64url");
}

export function getIsUploadDeleteTokenValid(fileKey: string, token: string) {
  const signature = getSignature(fileKey);
  const received = Buffer.from(token, "base64url");
  return (
    received.length === signature.length && timingSafeEqual(received, signature)
  );
}

function getSignature(fileKey: string) {
  if (!env.UPLOADTHING_TOKEN) throw new Error("UPLOADTHING_TOKEN is not set");
  return createHmac("sha256", env.UPLOADTHING_TOKEN)
    .update(`tablecn:delete-upload:${fileKey}`)
    .digest();
}
