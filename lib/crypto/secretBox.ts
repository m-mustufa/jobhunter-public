import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// AES-256-GCM. Format: v1.<iv b64>.<tag b64>.<ciphertext b64>
const VERSION = "v1";

function keyFrom(base64Key: string | undefined): Buffer {
  const key = Buffer.from(base64Key ?? "", "base64");
  if (key.length !== 32) {
    throw new Error("SETTINGS_ENCRYPTION_KEY must be 32 bytes, base64 encoded");
  }
  return key;
}

export function encryptSecret(plain: string, base64Key = process.env.SETTINGS_ENCRYPTION_KEY): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(base64Key), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [VERSION, iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(".");
}

export function decryptSecret(token: string, base64Key = process.env.SETTINGS_ENCRYPTION_KEY): string {
  const [v, iv, tag, data] = token.split(".");
  if (v !== VERSION || !iv || !tag || !data) throw new Error("Unsupported secret format");
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(base64Key), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}

/** "sk-ant-abc…wxyz" style display; never reveals more than the last 4 characters. */
export function maskSecret(plain: string): string {
  const last4 = plain.slice(-4);
  return `sk-…${last4}`;
}
