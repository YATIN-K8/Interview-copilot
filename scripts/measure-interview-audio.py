"""Measure synthetic AI turns from a synchronized two-channel WAV capture."""

import argparse
import array
import json
import math
import sys
import wave
from pathlib import Path


def speech_blocks(samples, channel, rate, window, threshold):
    step = rate // 100
    active = []
    for start in range(0, len(samples) // 2 - step + 1, step):
        block_ms = 1000 * start / rate
        if not window[0] <= block_ms < window[1]:
            continue
        amplitudes = samples[2 * start + channel:2 * (start + step):2]
        rms = math.sqrt(sum(sample * sample for sample in amplitudes) / step)
        if rms >= threshold:
            active.append(block_ms)
    # Require three consecutive voiced blocks to reject clicks and transients.
    block_duration = 1000 * step / rate
    return [start for left, start, right in zip(active, active[1:], active[2:])
            if math.isclose(right - left, 2 * block_duration)]


def validate_window(window, duration):
    if len(window) != 2 or not 0 <= window[0] < window[1] <= duration:
        raise ValueError(f"Invalid audio window: {window}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("wav", help="PCM 16-bit stereo WAV, candidate left and AI right")
    parser.add_argument("annotations", type=Path, help="JSON with sessionId and labeled turns")
    parser.add_argument("--threshold-dbfs", type=float, default=-42)
    args = parser.parse_args()
    with wave.open(args.wav, "rb") as audio:
        rate = audio.getframerate()
        if audio.getnchannels() != 2 or audio.getsampwidth() != 2 or rate < 100:
            raise ValueError("Expected synchronized 16-bit stereo PCM")
        samples = array.array("h", audio.readframes(audio.getnframes()))
    if sys.byteorder == "big":
        samples.byteswap()
    duration = 1000 * len(samples) / (2 * rate)
    threshold = 32768 * 10 ** (args.threshold_dbfs / 20)
    annotations = json.loads(args.annotations.read_text(encoding="utf-8"))
    for turn in annotations["turns"]:
        candidate = turn["candidateWindowMs"]
        reply = turn["replyWindowMs"]
        validate_window(candidate, duration)
        validate_window(reply, duration)
        voiced = speech_blocks(samples, 0, rate, candidate, threshold)
        if not voiced:
            raise ValueError(f"Could not identify candidate speech for {turn['turnId']}")
        speech_end = voiced[-1] + 2 * (1000 * (rate // 100) / rate)
        voiced_reply = speech_blocks(samples, 1, rate, reply, threshold)
        playback_start = voiced_reply[0] - 1000 * (rate // 100) / rate if voiced_reply else None
        if playback_start is not None and playback_start < speech_end:
            raise ValueError(f"Reply overlaps candidate speech for {turn['turnId']}")
        print(json.dumps({"kind": "turn", "sessionId": annotations["sessionId"],
                          "turnId": turn["turnId"], "speechEndMs": round(speech_end, 2),
                          "responseMs": round(playback_start, 2) if playback_start is not None else None}))


if __name__ == "__main__":
    main()
