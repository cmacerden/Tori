import { randomBytes, createHmac } from "node:crypto";
export function digestInviteCode(code: string, secret: string) {
  if (Buffer.byteLength(secret) < 32 || secret.startsWith("replace-")) throw new Error("CLASS_CODE_SECRET requires at least 32 random bytes.");
  return createHmac("sha256", secret).update(code).digest("hex");
}
export function createInviteCode(secret: string) {
  const code = randomBytes(16).toString("base64url");
  return { code, digest: digestInviteCode(code, secret) };
}