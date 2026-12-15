import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  endpoint,
  gateways,
  personalSchema,
  publicIPv4,
  seal,
  unseal,
} from "../src/lib/ai/personal-security";
import { personalProvider } from "../src/lib/ai/personal-provider";

const c = personalSchema.parse({
  provider: "groq",
  model: "test-model",
  key: "gsk_example_fake_for_test",
});
test("personal credentials are randomized, authenticated and owner-bound", () => {
  process.env.AI_CONNECTION_KEY = randomBytes(32).toString("base64");
  const first = seal("a", c);
  assert.notEqual(first, seal("a", c));
  assert.deepEqual(unseal("a", first), c);
  assert.throws(() => unseal("b", first));
  const buf = Buffer.from(first, "base64");
  buf[buf.length - 1] ^= 1;
  assert.throws(() => unseal("a", buf.toString("base64")));
  process.env.AI_CONNECTION_KEY = randomBytes(32).toString("base64");
  assert.throws(() => unseal("a", first));
  delete process.env.AI_CONNECTION_KEY;
  assert.throws(() => seal("a", c));
});
test("personal configuration rejects owner injection, endpoint overrides and provider mixups", () => {
  for (const extra of [
    { owner_id: "x" },
    { gateway: "https://example.com" },
    { provider: "openai" },
    { key: "example\r\nX-test: foo" },
    { model: c.key },
    { provider: "litellm", gateway: "https://test.example" },
  ]) {
    assert.equal(personalSchema.safeParse({ ...c, ...extra }).success, false);
  }
  assert.equal(endpoint(c), "https://api.groq.com/openai/v1");
});
test("LiteLLM requires an exact HTTPS origin on every use", async () => {
  process.env.AI_LITELLM_ORIGINS =
    "https://ai.example.com,http://bad.example.com,https://localhost,https://user@bad.com,https://a.com/path";
  assert.deepEqual(gateways(), ["https://ai.example.com"]);
  const connection = personalSchema.parse({
    provider: "litellm",
    gateway: "https://ai.example.com",
    model: "alias",
    key: "test-virtual-key",
  });
  assert.equal(endpoint(connection), "https://ai.example.com/v1");
  assert.throws(() =>
    endpoint({ ...connection, gateway: "https://ai.example.com.attacker.com" }),
  );
  delete process.env.AI_LITELLM_ORIGINS;
  await assert.rejects(
    personalProvider(connection).generateResponse({ messages: [] }),
    {
      message: "Personal AI request failed. Check your connection in Settings.",
    },
  );
});
test("rejects non-public destinations including cloud metadata and IPv6", () => {
  for (const ip of [
    "0.0.0.0",
    "127.0.0.1",
    "10.0.0.4",
    "100.64.0.3",
    "169.254.169.254",
    "168.63.129.16",
    "172.16.10.10",
    "192.168.1.1",
    "::1",
    "::ffff:127.0.0.1",
    "224.0.0.1",
  ])
    assert.equal(publicIPv4(ip), false, ip);
  assert.equal(publicIPv4("8.8.8.8"), true);
});

import {
  scopeSecret,
  signCall,
  verifyCall,
} from "../src/lib/voice/ai-signature";
import { randomUUID } from "node:crypto";
test("live inference signatures bind exact body, service scope and time", () => {
  const root = randomBytes(32).toString("hex"),
    key = scopeSecret(root, "stt"),
    data = '{"audio":"test"}';
  const sig = signCall(key, data);
  assert.equal(sig.length, 115);
  assert.ok(verifyCall(key, data, sig));
  assert.ok(!verifyCall(key, data + " ", sig));
  assert.ok(!verifyCall(scopeSecret(root, "chat"), data, sig));
  assert.ok(
    !verifyCall(
      key,
      data,
      signCall(key, data, Date.now() - 90000 + "." + randomUUID()),
    ),
  );
  assert.ok(!verifyCall(key, data, ""));
});

import { groqConfig } from "../server/groq-config";
import { readLimitedJson } from "../src/lib/read-limited-json";

test("Groq voice only accepts a matching provider credential", () => {
  const env = { NODE_ENV: "production", OPENAI_API_KEY: "test-alias" } as const;
  assert.equal(groqConfig(env).apiKey, undefined);
  const alias = { ...env, OPENAI_BASE_URL: "https://api.groq.com/openai/v1/" };
  assert.equal(groqConfig(alias).apiKey, "test-alias");
  assert.equal(
    groqConfig({ ...alias, GROQ_BASE_URL: "https://other.example/v1" }).apiKey,
    undefined,
  );
  const dedicated = groqConfig({
    ...env,
    GROQ_API_KEY: "test-groq",
    OPENAI_BASE_URL: "https://other.example",
  });
  assert.equal(dedicated.baseUrl, "https://api.groq.com/openai/v1");
  assert.equal(dedicated.apiKey, "test-groq");
  assert.throws(() =>
    groqConfig({
      ...env,
      GROQ_API_KEY: "test",
      GROQ_BASE_URL: "http://other.example",
    }),
  );
});

test("bounded callback parser rejects malformed and oversized JSON with no declared size", async () => {
  const request = (body: string) =>
    new Request("https://example.test/", { method: "POST", body });
  assert.equal(await readLimitedJson(request("{"), 8), null);
  assert.equal(await readLimitedJson(request('{"id":11}'), 8), null);
  assert.deepEqual(await readLimitedJson(request('{"id":1}'), 8), { id: 1 });
});

import {
  liveMinutes,
  practiceMinutes,
  practiceRemaining,
} from "../src/lib/ai/allowances";

test("included and personal time limits honor shorter interviews and preserve owner exemption", () => {
  assert.equal(liveMinutes(null, false, false), 5);
  assert.equal(liveMinutes(90, false, false), 5);
  assert.equal(liveMinutes(3, false, false), 3);
  assert.equal(liveMinutes(15, true, false), 15);
  assert.equal(liveMinutes(null, true, false), 30);
  assert.equal(liveMinutes(90, true, false), 30);
  assert.equal(liveMinutes(90, false, true), 90);
  assert.equal(liveMinutes(null, true, true), 60);
});

test("practice time uses the original start across reconnects", () => {
  const start = new Date("2026-12-15T04:00:00Z");
  assert.equal(practiceMinutes(false), 5);
  assert.equal(practiceMinutes(true), 60);
  for (const cap of [5, 15, 30, 60]) {
    const end = start.getTime() + cap * 60000;
    assert.equal(practiceRemaining(start, cap, end - 100), 1);
    assert.equal(practiceRemaining(start.toISOString(), cap, end), 0);
    assert.equal(practiceRemaining(start, cap, end + 30000), -30);
  }
  assert.equal(practiceRemaining(start, 999, start.getTime()), 300);
});
