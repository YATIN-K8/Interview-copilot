import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import ipaddr from "ipaddr.js";
import { z } from "zod";

export const personalSchema = z
  .object({
    provider: z.enum(["groq", "openai", "gemini", "litellm"]),
    model: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,119}$/),
    key: z.string().regex(/^[!-~]{12,2048}$/),
    gateway: z.string().max(255).optional(),
    live: z.boolean().default(false),
    speech: z.boolean().default(false),
  })
  .strict()
  .refine((x) => !x.model.includes(x.key) && !x.gateway?.includes(x.key))
  .refine((x) => !x.key.startsWith("gsk_") || x.provider === "groq")
  .refine((x) => !x.key.startsWith("AIza") || x.provider === "gemini")
  .refine((x) => !x.key.startsWith("sk-proj-") || x.provider === "openai")
  .refine((x) =>
    x.provider === "litellm" ? !!x.gateway : x.gateway === undefined,
  )
  .refine((x) => !x.speech || x.provider === "groq");
export type Connection = z.infer<typeof personalSchema>;
const endpoints = {
  groq: "https://api.groq.com/openai/v1",
  openai: "https://api.openai.com/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
};
export function gateways() {
  return (process.env.AI_LITELLM_ORIGINS || "")
    .split(",")
    .map((x) => x.trim())
    .filter((x) => {
      if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,63}$/.test(x)) return false;
      try {
        return new URL(x).origin === x;
      } catch {
        return false;
      }
    });
}
export function endpoint(c: Connection) {
  if (c.provider !== "litellm") return endpoints[c.provider];
  if (!c.gateway || !gateways().includes(c.gateway))
    throw Error("Gateway not approved");
  return c.gateway + "/v1";
}
export function publicIPv4(address: string) {
  const ip = ipaddr.parse(address);
  return (
    ip.kind() === "ipv4" &&
    ip.range() === "unicast" &&
    address !== "168.63.129.16"
  );
}
function master() {
  const raw = process.env.AI_CONNECTION_KEY || "";
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32 || key.toString("base64") !== raw)
    throw Error("Invalid AI connection encryption configuration");
  return key;
}
export function seal(owner: string, connection: Connection) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", master(), iv);
  cipher.setAAD(Buffer.from("personal-ai:v1:" + owner));
  const data = Buffer.concat([
    cipher.update(JSON.stringify(connection)),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
}
export function unseal(owner: string, sealed: string) {
  const buf = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    master(),
    buf.subarray(0, 12),
  );
  decipher.setAAD(Buffer.from("personal-ai:v1:" + owner));
  decipher.setAuthTag(buf.subarray(12, 28));
  const plain = Buffer.concat([
    decipher.update(buf.subarray(28)),
    decipher.final(),
  ]);
  return personalSchema.parse(JSON.parse(plain.toString()));
}
