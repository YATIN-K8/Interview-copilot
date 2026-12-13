const official = "https://api.groq.com/openai/v1";

function normalize(base: string) {
  let end = base.length;
  while (end && base[end - 1] === "/") end--;
  return base.slice(0, end);
}

export function groqConfig(env: NodeJS.ProcessEnv = process.env) {
  const baseUrl = normalize(env.GROQ_BASE_URL || official);
  const alias = normalize(env.OPENAI_BASE_URL ?? "") === official;
  // Only accept the documented OpenAI-compatible alias for Groq itself.
  const apiKey = env.GROQ_API_KEY || (alias && baseUrl === official ? env.OPENAI_API_KEY : undefined);
  if (apiKey && baseUrl !== official) {
    const url = new URL(baseUrl);
    const local = env.NODE_ENV !== "production" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((!local && url.protocol !== "https:") || url.username || url.password || url.search || url.hash)
      throw new Error("Invalid Groq endpoint");
  }
  return { baseUrl, apiKey };
}
