"""Build a checked overlay from the existing Meet sources."""
from pathlib import Path
import hashlib
import sys

source = Path(sys.argv[1])
out = Path('build/meet-personal')
api = Path('backend/core/api')
agent = Path('agents')
seen = []


def patch(path,*changes):
    data=(source/path).read_text(encoding='utf8')
    seen.append(hashlib.sha256(data.encode()).hexdigest()+'  '+path.as_posix())
    for old,new in changes:
        assert data.count(old)==1,old
        data=data.replace(old,new)
    compile(data,str(path),'exec')
    (out/path).parent.mkdir(exist_ok=True,parents=True)
    (out/path).write_bytes(data.encode())


patch(api/'interviews.py',
('    creation_key = serializers.UUIDField()', '''    creation_key = serializers.UUIDField()
    personal_ai = serializers.DictField(child=serializers.BooleanField(), required=False, write_only=True)'''),
('            if interview.report_delivery != delivery:', '''            if "personal_ai" in data:
                delivery["personal"] = True
                delivery["speech"] = data["personal_ai"].get("speech", False)
            if interview.report_delivery != delivery:'''),
('    if not base or not api_key:', '''    delivery = getattr(interview, "report_delivery", None) or {}
    personal = delivery.get("personal") is True
    if not personal and (not base or not api_key):'''),
('    uses_groq = urlsplit(base).hostname == "api.groq.com"\n    if uses_groq:', '''    uses_groq = not personal and urlsplit(base).hostname == "api.groq.com"
    if personal:
        models = ("personal",)
    elif uses_groq:'''),
('''            response = requests.post(
                f"{base}/chat/completions",
                headers={"Authorization": f"Bearer {api_key}"},
                json={**payload, "model": model},
                timeout=timeout,
            )''','''            if personal:
                from core.api import personal_client as client
                params = client.signed(client.scoped(delivery["ticket"], "chat"),
                    interview.creation_key, "chat", tokens=900 if follow_up else 3500, messages=payload["messages"])
                response = requests.post(client.URL, timeout=(4, 20 if follow_up else 55), **params)
            else:
                response = requests.post(
                    f"{base}/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}"},
                    json={**payload, "model": model},
                    timeout=timeout, allow_redirects=False,
                )'''))
patch(api/'interview_capture.py',('    return Response({"state": state["state"], "host": str(x.creator.sub), "expired": state.get("expired", False)})','''    result = {"state": state["state"], "host": str(x.creator.sub), "expired": state.get("expired", False)}
    if event == "start" and x.report_delivery.get("speech"):
        from core.api.personal_client import scoped
        result["speech"] = {"id":str(x.creation_key), "key":scoped(x.report_delivery["ticket"], "stt")}
    return Response(result)'''))
patch(agent/'interview_capture.py',('            state = await self.update("start")','''            state = await self.update("start")
            if state.get("speech"):
                if not hasattr(self.recognizer, "personal_speech"):
                    raise RuntimeError("Personal speech unavailable")
                self.recognizer.personal_speech = state["speech"]'''))
patch(agent/'groq_stt.py',('        self.capacity_update = None','        self.capacity_update = None\n        self.personal_speech = None'),('        seconds = math.ceil(frame.samples_per_channel / frame.sample_rate)','''        if self.personal_speech:
            import base64
            import personal_client as client
            params = client.signed(self.personal_speech["key"], self.personal_speech["id"], "stt",
                language="en", audio=base64.b64encode(frame.to_wav_bytes()).decode())
            async with utils.http_context.http_session().post(client.URL, timeout=aiohttp.ClientTimeout(total=25),
                    **params) as response:
                if response.status != 200:
                    raise APIStatusError("Personal transcription unavailable", status_code=response.status)
                result = await response.json()
            return stt.SpeechEvent(type=stt.SpeechEventType.FINAL_TRANSCRIPT,
                alternatives=[stt.SpeechData(language="en", text=result["text"].strip())])
        seconds = math.ceil(frame.samples_per_channel / frame.sample_rate)'''))
for folder in (agent,api):
    (out/folder/'personal_client.py').write_bytes(Path('scripts/meet-ai-client.py').read_bytes())
(out/'baseline.sha256').write_bytes(('\n'.join(seen)+'\n').encode())
