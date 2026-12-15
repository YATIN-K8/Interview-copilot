"""Opt-in NVIDIA trial for Antifirm. Only the fixed synthetic scenario is sent."""
import argparse
import getpass
import http.client
import io
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import sys
import time
import wave

import riva.client as riva
from riva.client.asr import streaming_request_generator

LIGHTNING = "nvidia/nemotron-3.5-lightning-30b-a3b"
ULTRA = "nvidia/nemotron-3-ultra-550b-a55b"
MAGPIE = "877104f7-e885-42b9-8de8-f6e4c6303969.invocation.api.nvcf.nvidia.com"
ASR = "bb0837de-8c7b-481f-9ec8-ef5663e9c1fa"
ROLE = "Junior AI engineer intern. Build retrieval systems and evaluate search quality."
QUESTION = "Tell me about a search project and how you tested it."
ANSWER = ("I built a search tool for a fictional library. I compared keyword search with "
          "embeddings on fifty questions. With embeddings the correct book appeared in "
          "the first five results for forty questions. I haven't tested the response time yet.")
OUT = Path(__file__).resolve().parents[1] / "build" / "nvidia-trial"


def post(key, host, path, mime, body):
    conn = http.client.HTTPSConnection(host, timeout=60)
    try:
        conn.request("POST", path, body, {"Authorization": "Bearer " + key, "Content-Type": mime})
        response = conn.getresponse()
        if response.status != 200:
            raise RuntimeError(f"HTTP {response.status}")
        data = response.read(8_000_001)
        if not data or len(data) > 8_000_000:
            raise ValueError("Invalid response size")
        return data
    finally:
        conn.close()


def speak(key, text):
    boundary = secrets.token_hex(24)
    fields = dict(text=text, language="en-US", voice="Magpie-Multilingual.EN-US.Aria",
                  encoding="LINEAR_PCM", sample_rate_hz="44100")
    body = "".join(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'
                   for k, v in fields.items()) + f"--{boundary}--\r\n"
    data = post(key, MAGPIE, "/v1/audio/synthesize", "multipart/form-data; boundary=" + boundary, body.encode())
    with wave.open(io.BytesIO(data)) as audio:
        frames = audio.readframes(44100 * 60)
        if (audio.getsampwidth() != 2 or audio.getnchannels() != 1 or audio.getframerate() != 44100
                or len(frames) != audio.getnframes() * 2 or not any(frames)):
            raise ValueError("Invalid speech")
    return data


def chunks(pcm):
    start = time.monotonic()
    for i in range(0, len(pcm), 3200):
        time.sleep(max(0, start + i / 32000 - time.monotonic()))
        yield pcm[i:i+3200]


def transcribe(key, audio, *, paced=True):
    fmt = "webm" if audio.startswith(bytes.fromhex("1a45dfa3")) else "wav"
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-protocol_whitelist", "pipe", "-f", fmt, "-i", "pipe:0", "-t","90","-ar", "16000",
                          "-ac", "1", "-f", "s16le", "pipe:1"], input=audio, capture_output=True,
                         timeout=15, check=True, env={k:v for k,v in os.environ.items()
                                                    if k.upper() != "NVIDIA_API_KEY"}).stdout
    auth = riva.Auth(uri="grpc.nvcf.nvidia.com:443", use_ssl=True,
                     metadata_args=[["function-id", ASR], ["authorization", "Bearer " + key]])
    config = riva.RecognitionConfig(encoding=riva.AudioEncoding.LINEAR_PCM, sample_rate_hertz=16000,
                                    language_code="en-US", enable_automatic_punctuation=True)
    stream = riva.StreamingRecognitionConfig(config=config, interim_results=True)
    try:
        responses = riva.ASRService(auth).stub.StreamingRecognize(
            streaming_request_generator(chunks(pcm) if paced else (pcm[i:i+3200] for i in range(0,len(pcm),3200)), stream), metadata=auth.get_auth_metadata(), timeout=90 if paced else 6)
        transcript = " ".join(result.alternatives[0].transcript.strip() for response in responses
                              for result in response.results if result.is_final and result.alternatives).strip()
        if not transcript or len(transcript) > 2000:
            raise ValueError("Missing or oversized transcript")
        return transcript
    finally:
        auth.channel.close()


def generate(key, model, prompt):
    payload = dict(model=model, messages=[dict(role="user", content=prompt)], max_tokens=2048,
                   temperature=0.1, chat_template_kwargs={"enable_thinking": False})
    raw = post(key, "integrate.api.nvidia.com", "/v1/chat/completions", "application/json",
               json.dumps(payload).encode())
    return json.loads(raw)["choices"][0]["message"]["content"].strip()


def validate(report, transcript):
    if not isinstance(report, dict) or set(report) != {"retrieval", "evaluation"}:
        raise ValueError("Invalid rubric")
    for item in report.values():
        score, quote = item["score"], item["quote"]
        if (type(score) is not int or not 1 <= score <= 5 or not isinstance(quote, str)
                or len(quote.split()) < 3 or quote not in transcript
                or not isinstance(item["reason"], str) or not item["reason"].strip()):
            raise ValueError("Invalid evidence")
    return report


def run(key):
    timing = {}

    def measure(name, fn, *args):
        print(name, flush=True)
        start = time.monotonic()
        value = fn(key, *args)
        timing[name] = round(time.monotonic() - start, 3)
        return value

    audio = measure("candidate_synthesis", speak, ANSWER)
    transcript = measure("paced_stream_including_audio", transcribe, audio)
    context = f"Role: {ROLE}\nQuestion: {QUESTION}\nCandidate: {transcript}\n"
    questions = {}
    for mode, instruction in [("copilot", "Suggest a private follow-up for the interviewer."),
                              ("interviewer", "Ask the candidate a conversational follow-up.")]:
        q = measure(mode, generate, LIGHTNING, context + instruction +
                    " Probe one specific detail in the answer relevant to this role. Return only one short question.")
        if not q.endswith("?") or q.count("?") != 1 or not 10 <= len(q) <= 400:
            raise ValueError("Invalid follow-up")
        questions[mode] = q
    voice = measure("interviewer_synthesis", speak, questions["interviewer"])
    raw = measure("report", generate, ULTRA, context +
                  'Score only this answer. Return only JSON with keys "retrieval" and "evaluation", each with '
                  '"score" (integer 1 weak to 5 strong), "quote" (exact continuous candidate excerpt of at least '
                  'three words) and "reason" (strength and gap).')
    result = dict(synthetic=True, reference=ANSWER, transcript=transcript, questions=questions,
                  report=validate(json.loads(raw), transcript), elapsed_seconds=timing,
                  models=[LIGHTNING, ULTRA, MAGPIE, ASR])
    OUT.mkdir(parents=True, exist_ok=True)
    folder = OUT / secrets.token_hex(6)
    folder.mkdir()
    (folder / "candidate.wav").write_bytes(audio)
    (folder / "interviewer.wav").write_bytes(voice)
    (folder / "report.json").write_text(json.dumps(result, indent=2), encoding="utf8")
    print(folder)
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--synthetic", required=True, action="store_true")
    parser.add_argument("--prompt-key", action="store_true")
    args = parser.parse_args()
    if args.prompt_key and not sys.stdin.isatty():
        sys.exit("Use an interactive terminal for secure entry.")
    token = getpass.getpass("NVIDIA API key: ") if args.prompt_key else os.environ.get("NVIDIA_API_KEY", "")
    if not re.fullmatch(r"[!-~]{10,512}", token):
        sys.exit("Provide NVIDIA_API_KEY or use --prompt-key.")
    try:
        run(token)
    except Exception as exc:
        status = str(exc) if re.fullmatch(r"HTTP \d{3}", str(exc)) else type(exc).__name__
        sys.exit("Trial failed at the last printed stage: " + status)
