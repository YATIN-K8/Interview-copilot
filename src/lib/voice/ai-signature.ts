import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
export function scopeSecret(secret: string, scope: string) {
  return createHmac("sha256", secret)
    .update("antifirm:live:v1:" + scope)
    .digest("hex");
}
export function signCall(
  key: string,
  body: string,
  stamp = Date.now() + "." + randomUUID(),
) {
  return (
    stamp +
    "." +
    createHmac("sha256", key)
      .update(stamp + "." + body)
      .digest("hex")
  );
}
export function verifyCall(key: string, body: string, value: string) {
  if (
    !/^\d{13}\.[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(value) ||
    Math.abs(Date.now() - Number(value.split(".")[0])) > 45000
  )
    return false;
  return timingSafeEqual(
    Buffer.from(value),
    Buffer.from(signCall(key, body, value.slice(0, -65))),
  );
}
