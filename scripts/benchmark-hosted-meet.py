"""Replay two synthetic participants through an existing hosted Meet fixture."""

import argparse
import asyncio
import hashlib
import hmac
import json
import os
from pathlib import Path
import subprocess
import time
from uuid import uuid4

from livekit import rtc
import requests


def accept(response, stage):
    if not response.ok:
        raise RuntimeError(f"{stage} returned HTTP {response.status_code}")
    return response


def host_client(base, origin, host, key):
    client = requests.Session()
    client.headers.update({"Origin": origin, "X-Antifirm-Gateway": os.environ["MEET_GATEWAY_SECRET"]})
    accept(client.get(base + "config/", timeout=12), "configuration")
    assertion = json.dumps({"host": host, "interview": key, "issued": int(time.time()), "nonce": str(uuid4())})
    signature = hmac.new(os.environ["MEET_HOST_BRIDGE_SECRET"].encode(), assertion.encode(), hashlib.sha256).hexdigest()
    client.headers["X-CSRFToken"] = client.cookies["csrftoken"]
    accept(client.post(base + "local-host-session/", data=assertion, timeout=12,
                       headers={"X-Meet-Assertion": signature, "Content-Type": "application/json"}), "host session")
    client.headers["X-CSRFToken"] = client.cookies["csrftoken"]
    return client


async def connect(config):
    room = rtc.Room()
    await asyncio.wait_for(room.connect(config["url"], config["token"]), 20)
    source = rtc.AudioSource(16000, 1)
    track = rtc.LocalAudioTrack.create_audio_track("synthetic-mic", source)
    await room.local_participant.publish_track(track, rtc.TrackPublishOptions(source=rtc.TrackSource.SOURCE_MICROPHONE))
    return room, source


async def speak(source, path):
    pcm = await asyncio.to_thread(subprocess.check_output, ["ffmpeg", "-v", "error", "-i", str(path), "-f", "s16le", "-ar", "16000", "-ac", "1", "pipe:1"])
    for start in range(0, len(pcm), 640):
        frame = pcm[start:start + 640].ljust(640, b"\0")
        await source.capture_frame(rtc.AudioFrame(frame, 16000, 1, 320))
    for _ in range(55):
        await source.capture_frame(rtc.AudioFrame(bytes(640), 16000, 1, 320))
    await source.wait_for_playout()
    return len(pcm) / 32000


async def poll(load, ready, deadline, phase):
    while time.monotonic() < deadline:
        result = await asyncio.to_thread(load)
        if ready(result):
            return result
        if result.get("state") in {"unanswered", "failed"}:
            raise RuntimeError(f"{phase} ended with {result['state']}")
        await asyncio.sleep(2)
    raise TimeoutError(f"{phase} exceeded its deadline")


async def interview(args):
    base = args.gateway.rstrip("/") + "/api/v1.0/"
    client = await asyncio.to_thread(host_client, base, args.origin, args.host, args.key)
    if args.fixture:
        fixture = json.loads(args.fixture.read_text(encoding="utf-8"))
        host = accept(await asyncio.to_thread(client.post, base + "interviews/", json={**fixture, "creation_key": args.key},
                                  timeout=20), "room creation").json()
    else:
        host = accept(await asyncio.to_thread(client.get, base + "rooms/" + args.slug + "/", timeout=15), "host room").json()
    room_path = base + "rooms/" + host["slug"] + "/"
    guest = accept(await asyncio.to_thread(requests.get, room_path, params={"username": "Synthetic candidate"}, timeout=15,
                   headers={"X-Antifirm-Gateway": os.environ["MEET_GATEWAY_SECRET"]}), "candidate room").json()
    path = base + "interviews/" + host["id"] + "/"

    def progress():
        return accept(client.get(path + "progress/", timeout=12), "capture progress").json()

    def saved():
        return accept(client.get(base + "interviews/saved/" + args.key + "/", timeout=12), "saved report").json()

    organizer, host_audio = await connect(host["livekit"])
    try:
        candidate, candidate_audio = await connect(guest["livekit"])
        try:
            print("Both synthetic participants joined LiveKit", flush=True)
            accept(await asyncio.to_thread(client.post, base + f"rooms/{host['id']}/start-subtitle/", timeout=12,
                               headers={"Authorization": "X-LiveKit-Token " + host["livekit"]["token"]}), "transcription start")
            await poll(progress, lambda data: data.get("state") == "recording", time.monotonic() + 45, "transcriber startup")
            started = time.monotonic()
            speech_seconds = await speak(host_audio, args.audio / "turn0.wav")
            speech_seconds += await speak(candidate_audio, args.audio / "turn1.wav")
            snapshot = await poll(progress, lambda data: {turn["speaker"] for turn in data.get("transcript", [])}
                                  >= {"Interviewer", "Candidate"}, time.monotonic() + 35, "transcript")
            print(f"Both speakers labeled in {len(snapshot['transcript'])} transcript turns", flush=True)
            suggestion = accept(await asyncio.to_thread(client.post, path + "suggestions/", json={"after": 0}, timeout=30), "suggestions").json()
            print(f"Follow-ups returned in first response: {len(suggestion.get('follow_ups', []))}", flush=True)
            for question in range(1, args.turn_pairs):
                speech_seconds += await speak(host_audio, args.audio / f"turn{2 * question}.wav")
                speech_seconds += await speak(candidate_audio, args.audio / f"turn{2 * question + 1}.wav")
            finish = time.monotonic()
            print(json.dumps({"conversation_elapsed_s": round(finish - started, 2),
                              "audio_fixture_s": round(speech_seconds, 2)}), flush=True)
            accept(await asyncio.to_thread(client.post, path + "finalize/", timeout=15), "finish")
            await poll(progress, lambda data: data.get("state") == "sealed", finish + 90, "capture sealing")
            seal_elapsed = time.monotonic() - finish
            accept(await asyncio.to_thread(client.post, path + "complete/", timeout=15), "report queue")
            print("Call finished and transcript sealed", flush=True)
            report = await poll(saved, lambda data: bool(data.get("report")), finish + args.report_deadline, "saved report")
            if args.report_output:
                args.report_output.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf8")
            print(json.dumps({"report_elapsed_s": round(time.monotonic() - finish, 2),
                              "seal_elapsed_s": round(seal_elapsed, 2),
                              "transcript_turns": len(report.get("transcript", [])),
                              "score": (report.get("assessment") or {}).get("score"),
                              "saved_report": True}), flush=True)
        finally:
            await candidate.disconnect()
    finally:
        await organizer.disconnect()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ("gateway", "origin", "key", "host"):
        parser.add_argument(f"--{option}", required=True)
    room = parser.add_mutually_exclusive_group(required=True)
    room.add_argument("--slug")
    room.add_argument("--fixture", type=Path)
    parser.add_argument("--audio", type=Path, required=True)
    parser.add_argument("--report-deadline", type=int, default=240)
    parser.add_argument("--report-output", type=Path)
    parser.add_argument("--turn-pairs", type=int, choices=range(2, 9), default=2)
    asyncio.run(interview(parser.parse_args()))
