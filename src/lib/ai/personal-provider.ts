import { request } from "node:https";
import { resolve4 } from "node:dns/promises";
import type { IncomingMessage } from "node:http";
import { endpoint, publicIPv4, type Connection } from "./personal-security";
import type { GenerationParams, LLMProvider } from "./types";

async function* complete(
  c: Connection,
  params: GenerationParams,
  stream: boolean,
) {
  const url = new URL(endpoint(c) + "/chat/completions");
  const body = JSON.stringify({
    model: c.model,
    messages: params.messages,
    stream,
    ...(params.json ? { response_format: { type: "json_object" } } : {}),
    ...(params.json &&
    c.provider === "groq" &&
    c.model.startsWith("openai/gpt-oss")
      ? { reasoning_effort: "low" }
      : {}),
    temperature: params.temperature ?? 0.7,
    max_tokens: params.maxTokens ?? 2048,
  });
  if (Buffer.byteLength(body) > 2_000_000) throw Error("Request too large");
  const [address] = await resolve4(url.hostname);
  if (!address || !publicIPv4(address)) throw Error("Unreachable provider");
  // Pin the checked address, retaining the hostname for TLS verification. No redirects or connection reuse.
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    const req = request(
      url,
      {
        method: "POST",
        family: 4,
        agent: false,
        lookup: (_host, _opts, cb) => cb(null, address, 4),
        signal: AbortSignal.timeout(45000),
        headers: {
          "content-type": "application/json",
          authorization: "Bearer " + c.key,
        },
      },
      resolve,
    );
    req.on("error", reject);
    req.end(body);
  });
  try {
    if (response.statusCode !== 200) throw Error("Provider rejected request");
    let buffer = "",
      size = 0;
    response.setEncoding("utf8");
    for await (const part of response) {
      size += part.length;
      if (size > 2_000_000) throw Error("Response too large");
      buffer += part;
      if (!stream) continue;
      const lines = buffer.split("\n");
      buffer = lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") return;
        const value = JSON.parse(data);
        if (value.error) throw Error("Provider stream failed");
        const token = value.choices?.[0]?.delta?.content;
        if (typeof token === "string" && token) yield token;
      }
    }
    if (!stream) {
      const content = JSON.parse(buffer).choices[0].message.content;
      if (typeof content !== "string" || !content.trim())
        throw Error("No completion");
      yield content;
    }
  } finally {
    response.destroy();
  }
}

export function personalProvider(c: Connection): LLMProvider {
  async function* run(params: GenerationParams, stream: boolean) {
    try {
      let seen = false;
      for await (const chunk of complete(c, params, stream)) {
        seen = true;
        yield chunk;
      }
      if (!seen) throw Error();
    } catch {
      // Never propagate request objects, provider error bodies or headers.
      throw Error(
        "Personal AI request failed. Check your connection in Settings.",
      );
    }
  }
  return {
    id: c.provider,
    name: c.provider,
    models: [c.model],
    defaultModel: c.model,
    async generateResponse(params) {
      let content = "";
      for await (const chunk of run(params, false)) content += chunk;
      return { content, finishReason: "stop" };
    },
    streamResponse(params) {
      return run(params, true);
    },
  };
}
