import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });

async function start() {
  const provider = process.env.INTERVIEW_VOICE_PROVIDER ||
    (process.env.GROQ_API_KEY || /(^|\.)groq\.com$/i.test(
      new URL(process.env.OPENAI_BASE_URL || "https://api.openai.com").hostname,
    ) ? "groq" : "openai");
  if (provider === "groq") await import("./groq-voice-relay");
  else if (provider === "openai") await import("./openai-voice-relay");
  else throw new Error("INTERVIEW_VOICE_PROVIDER must be groq or openai.");
}

void start().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
