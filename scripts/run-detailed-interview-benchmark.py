"""Render role-play turns and exercise hosted human interviews with real audio."""

import argparse
import asyncio
import json
from pathlib import Path
import subprocess
import sys
from uuid import uuid4

import edge_tts


async def render_audio(case, output):
    async def render(index, turn):
        speaker = turn["speaker"]
        voice = "en-US-JennyNeural" if speaker == "Interviewer" else "en-US-GuyNeural"
        mp3 = output / f"turn{index}.mp3"
        await edge_tts.Communicate(turn["text"], voice).save(str(mp3))
        return mp3

    turns = case["turns"]
    for index, turn in enumerate(turns):
        expected = "Interviewer" if index % 2 == 0 else "Candidate"
        if turn["speaker"] != expected:
            raise ValueError(f"Expected {expected} in turn {index + 1}")
    if len(turns) % 2 or not 4 <= len(turns) <= 16:
        raise ValueError("Provide two to eight complete exchange pairs")
    files = []
    for start in range(0, len(turns), 4):
        files.extend(await asyncio.gather(*(render(i, turns[i]) for i in range(start, min(start + 4, len(turns))))))
    return await asyncio.to_thread(normalize_audio, files, output)


def normalize_audio(files, output):
    seconds = sum(float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                                   "-of", "csv=p=0", str(path)], text=True)) for path in files)
    tempo = max(1, seconds / 250)
    for index, mp3 in enumerate(files):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(mp3), "-af", f"atempo={tempo:.4f}",
                        "-ar", "16000", "-ac", "1", str(output / f"turn{index}.wav")], check=True)
    return round(seconds / tempo, 2), round(tempo, 3)


async def run_case(args, index, case):
    output = args.output / f"case-{index}"
    output.mkdir(parents=True, exist_ok=False)
    fixture = output / "meet-fixture.json"
    fixture.write_text(json.dumps({"brief": case["title"] + "\n" + case["jd"],
                                   "baseline_questions": case["questions"]}), encoding="utf8")
    audio_seconds, tempo = await render_audio(case, output)
    (output / "audio-metadata.json").write_text(json.dumps({"audio_seconds": audio_seconds, "tempo": tempo}), encoding="utf8")
    print(f"Case {index} audio ready, {audio_seconds}s", flush=True)
    with (output / "hosted-run.log").open("w", encoding="utf8") as log:
        runner = Path(__file__).with_name("benchmark-hosted-meet.py")
        proc = await asyncio.create_subprocess_exec(sys.executable, str(runner), "--gateway", args.gateway,
            "--origin", args.origin, "--key", str(uuid4()), "--host", args.host,
            "--fixture", str(fixture), "--audio", str(output), "--turn-pairs", str(len(case["turns"]) // 2),
            "--report-deadline", "660", "--report-output", str(output / "saved-report.json"),
            stdout=log, stderr=asyncio.subprocess.STDOUT)
        return await proc.wait()


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fixtures", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--gateway", required=True)
    parser.add_argument("--origin", required=True)
    parser.add_argument("--host", default=str(uuid4()))
    args = parser.parse_args()
    cases = json.loads(args.fixtures.read_text(encoding="utf-8-sig"))
    status = await asyncio.gather(*(run_case(args, i, case) for i, case in enumerate(cases, 1)))
    print(f"Case exit codes: {status}", flush=True)
    return int(any(status))


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
