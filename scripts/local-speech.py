"""Private pipe for synthetic speech. No listener or command-line credentials."""
import base64
import json
import subprocess
import sys
from nvidia_trial import speak, transcribe, ANSWER

def convert(audio, rate, fmt):
    return subprocess.run(["ffmpeg","-v","error","-f","wav","-i","pipe:0","-ac","1",
                           "-ar",str(rate),"-f",fmt,"pipe:1"],input=audio,
                          capture_output=True,timeout=8,check=True).stdout

def main():
    args = json.load(sys.stdin)
    action = args["action"]
    if action == "asr":
        print(transcribe(args["key"],base64.b64decode(args["data"],validate=True),paced=False))
    elif action == "candidate":
        sys.stdout.buffer.write(convert(speak(args["key"],ANSWER),16000,"s16le"))
    elif action == "tts":
        sys.stdout.buffer.write(convert(speak(args["key"],args["data"]),24000,"wav"))
    else:
        raise ValueError()

if __name__=="__main__":
    try:
        main()
    except Exception:
        sys.exit(1)
