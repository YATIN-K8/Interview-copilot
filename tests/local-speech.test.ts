import assert from "node:assert/strict";
import test from "node:test";
import { createSpeechPreview, localSpeech } from "../src/lib/voice/local-speech";

test("Kokoro prepares only exact planned prompts and never plays a stale follow-up", async (t) => {
  const calls: string[] = [];
  const connection = { saveData: false };
  const device = { deviceMemory: 8, hardwareConcurrency: 8, connection };
  class Renderer {
    onmessage!: (event: { data: { id: number; pcm: ArrayBuffer } }) => void;
    onerror!: () => void;
    closed = false;
    terminate() { this.closed = true; }
    postMessage({ id, text }: { id: number; text: string }) {
      calls.push(text);
      setImmediate(() => {
        if (this.closed) return;
        if (text === "Fail once" && calls.filter(x => x === text).length === 1) return this.onerror();
        this.onmessage({ data: { id, pcm: new Int16Array([text.charCodeAt(0)]).buffer } });
      });
    }
  }
  for (const [name, value] of Object.entries({ Worker: Renderer, navigator: device })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  const preview = createSpeechPreview();
  const read = async (text: string) => new Int16Array(await preview.speak(text, () => {}))[0];
  connection.saveData = true;
  preview.prepare("Skip");
  connection.saveData = false;
  device.deviceMemory = 4;
  preview.prepare("Skip");
  device.deviceMemory = 8;
  preview.prepare("x".repeat(401));
  assert.deepEqual(calls, []);
  preview.prepare("Planned");
  preview.prepare("Planned");
  assert.equal(await read("Planned"), 80);
  assert.deepEqual(calls, ["Planned"]);
  preview.prepare("Original");
  assert.equal(await read("Adaptive"), 65);
  preview.prepare("Fail once");
  assert.equal(await read("Fail once"), 70);
  preview.prepare("Cancel");
  const cancelled = read("Cancel");
  preview.clear();
  await assert.rejects(cancelled, /Interview ended/);
  const question = "What changed when you added keyword search to the retrieval pipeline? How would you check that the improvement also holds for new customers?";
  assert.deepEqual([...new Int16Array(await localSpeech(question))], [87, 72]);

  // Streaming consumers queue the head once, then play only the remaining PCM.
  const chunks: number[] = [];
  const last = await preview.speak(question, pcm => chunks.push(...new Int16Array(pcm)));
  assert.deepEqual(chunks, [87]);
  assert.deepEqual([...new Int16Array(last)], [72]);
  const prompt = "Why did you choose this retrieval model? How would you validate your choice?";
  const result = await preview.speak(prompt, pcm => chunks.push(...new Int16Array(pcm)));
  assert.deepEqual(chunks, [87, 87]);
  assert.deepEqual([...new Int16Array(result)], [72]);

  const skewed = "That is an interesting result. How would you check whether that change also improved retrieval for customers in other regions?";
  const buffered = await preview.speak(skewed, () => assert.fail("short head must stay buffered"));
  assert.deepEqual([...new Int16Array(buffered)], [84, 72]);
});
