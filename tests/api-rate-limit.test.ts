import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { checkRateLimit, type ReserveApiUsage } from "../src/lib/api-rate-limit";

function createInMemoryReserve(limit = 60, windowSec = 60): ReserveApiUsage {
  const counts = new Map<string, { count: number; endsAtMs: number }>();
  return async (scope) => {
    const now = Date.now();
    const windowMs = windowSec * 1000;
    const endsAtMs = (Math.floor(now / windowMs) + 1) * windowMs;
    const existing = counts.get(scope);
    if (!existing || existing.endsAtMs !== endsAtMs) {
      counts.set(scope, { count: 1, endsAtMs });
      return 0;
    }
    if (existing.count + 1 > limit) {
      return Math.max(1, Math.ceil((existing.endsAtMs - now) / 1000));
    }
    existing.count += 1;
    return 0;
  };
}

describe("checkRateLimit", () => {
  const originalDateNow = Date.now;

  afterEach(() => {
    Date.now = originalDateNow;
  });

  it("returns null for requests within the per-minute limit", async () => {
    const reserve = createInMemoryReserve();
    for (let i = 0; i < 59; i++) {
      assert.equal(await checkRateLimit("client-1", reserve), null);
    }
    assert.equal(await checkRateLimit("client-1", reserve), null);
  });

  it("returns a 429 Response when the limit (60/min) is exceeded", async () => {
    const reserve = createInMemoryReserve();
    for (let i = 0; i < 60; i++) {
      assert.equal(await checkRateLimit("heavy-client", reserve), null);
    }
    const blocked = await checkRateLimit("heavy-client", reserve);
    assert.ok(blocked instanceof Response);
    assert.equal(blocked.status, 429);
  });

  it("includes Retry-After and X-RateLimit-* headers on 429 responses", async () => {
    const reserve = createInMemoryReserve();
    for (let i = 0; i < 60; i++) {
      await checkRateLimit("hdr-client", reserve);
    }
    const blocked = await checkRateLimit("hdr-client", reserve);
    assert.ok(blocked instanceof Response);
    const retryAfter = blocked.headers.get("Retry-After");
    const limit = blocked.headers.get("X-RateLimit-Limit");
    const remaining = blocked.headers.get("X-RateLimit-Remaining");
    const reset = blocked.headers.get("X-RateLimit-Reset");
    assert.ok(retryAfter && Number(retryAfter) > 0);
    assert.equal(limit, "60");
    assert.equal(remaining, "0");
    assert.ok(reset && Number(reset) > 0);
    const body = (await blocked.json()) as {
      error: { code: string; retry_after: number };
    };
    assert.equal(body.error.code, "RATE_LIMITED");
    assert.equal(body.error.retry_after, Number(retryAfter));
  });

  it("tracks different identifiers independently", async () => {
    const reserve = createInMemoryReserve();
    for (let i = 0; i < 60; i++) {
      assert.equal(await checkRateLimit("tenant-a", reserve), null);
    }
    assert.ok((await checkRateLimit("tenant-a", reserve)) instanceof Response);
    assert.equal(await checkRateLimit("tenant-b", reserve), null);
    assert.equal(await checkRateLimit("tenant-b", reserve), null);
  });

  it("resets the window after expiry so traffic is allowed again", async () => {
    let now = 1_765_000_000_000;
    Date.now = () => now;

    const reserve = createInMemoryReserve();
    for (let i = 0; i < 60; i++) {
      assert.equal(await checkRateLimit("rolling", reserve), null);
    }
    assert.ok((await checkRateLimit("rolling", reserve)) instanceof Response);

    now += 61_000;
    assert.equal(await checkRateLimit("rolling", reserve), null);
    assert.equal(await checkRateLimit("rolling", reserve), null);
  });
});
