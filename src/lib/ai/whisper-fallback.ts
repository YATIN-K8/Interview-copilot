import { ModelCooldowns } from "./model-cooldowns";

export const whisperTurbo = "whisper-large-v3-turbo";
const whisper = "whisper-large-v3";
const platform = new ModelCooldowns();

/** Keep audio inside the chosen account. Only the platform Groq key may try a second model. */
export async function transcribeWithFallback(
  form: FormData,
  send: (form: FormData) => Promise<Response>,
  allowPlatformFallback: boolean,
  cooldowns = platform,
) {
  if (!allowPlatformFallback || form.get("model") !== whisperTurbo) return send(form);
  for (const model of [whisperTurbo, whisper]) {
    if (!cooldowns.available(model)) continue;
    form.set("model", model);
    const result = await send(form);
    if (!cooldowns.record(model, result) || model === whisper) return result;
    await result.body?.cancel();
  }
  return new Response(null, {status:429});
}
