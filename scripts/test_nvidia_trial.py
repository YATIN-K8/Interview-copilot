import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import wave

from riva.client.proto import riva_asr_pb2 as pb
import nvidia_trial as trial


class TrialTest(unittest.TestCase):
    def setUp(self):
        self.report = {name: dict(score=3, quote="I built a search tool", reason="No latency test.")
                       for name in ("retrieval", "evaluation")}

    def test_bad_evidence(self):
        self.report["evaluation"]["quote"] = "I tested latency"
        with self.assertRaises(ValueError):
            trial.validate(self.report, trial.ANSWER)

    def test_silence(self):
        with patch.object(trial, "post", return_value=self.wav(b"\0\0")):
            with self.assertRaises(ValueError):
                trial.speak("fake", "hello")

    def wav(self, frame):
        buf = io.BytesIO()
        with wave.open(buf, "wb") as f:
            f.setparams((1, 2, 44100, 0, "NONE", "NONE"))
            f.writeframes(frame * 4410)
        return buf.getvalue()

    def test_pipeline(self):
        def recognize(requests, metadata, timeout):
            packets = list(requests)
            self.assertEqual(packets[0].streaming_config.config.sample_rate_hertz, 16000)
            self.assertEqual(sum(len(p.audio_content) for p in packets), 3200)
            for final, text in [(False, "partial"), (True, trial.ANSWER)]:
                response = pb.StreamingRecognizeResponse()
                response.results.add(is_final=final).alternatives.add(transcript=text)
                yield response

        answers = iter(["How did you compare methods?", "Which baseline did you use?", json.dumps(self.report)])
        def fake_post(key, host, path, mime, body):
            if host == trial.MAGPIE:
                self.assertNotIn(b"compare methods", body)
                return self.wav(b"\0\x10")
            return json.dumps({"choices":[{"message":{"content":next(answers)}}]}).encode()

        with tempfile.TemporaryDirectory() as d, patch.object(trial, "OUT", Path(d)), \
                patch.object(trial, "post", side_effect=fake_post) as http, \
                patch.object(trial.riva, "ASRService") as service:
            service.return_value.stub.StreamingRecognize.side_effect = recognize
            result = trial.run("fake")
            self.assertEqual(result["transcript"], trial.ANSWER)
            self.assertEqual(http.call_count, 5)
            self.assertEqual(json.loads(next(Path(d).glob("*/report.json")).read_text()), result)
            self.assertEqual(len(list(Path(d).glob("*/*.wav"))), 2)


if __name__ == "__main__":
    unittest.main()
