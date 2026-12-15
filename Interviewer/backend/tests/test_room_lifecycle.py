"""Offline checks for participant permissions and interview artifacts."""
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException, UploadFile

from app.routers import interview, jd, meeting, resume


class RoomLifecycle(IsolatedAsyncioTestCase):
    async def test_recording_fallback_rewinds_after_cloud_read(self):
        data = b"video" * 230000
        file = UploadFile(BytesIO(data), filename="test.webm", size=len(data))
        db = SimpleNamespace(get=AsyncMock(return_value=SimpleNamespace()), commit=AsyncMock())

        def failed_upload(bucket, name, stream):
            self.assertEqual(stream.read(5), b"video")
            return None

        with TemporaryDirectory() as folder, patch.object(interview, "Path", return_value=Path(folder)), \
                patch.object(interview, "upload_file_to_gcs", side_effect=failed_upload):
            result = await interview.upload_recording("fixture", file, db)
            self.assertEqual(result["size_bytes"], len(data))
            self.assertEqual(Path(result["path"]).read_bytes(), data)
            db.commit.assert_awaited_once()

    async def test_resume_fallback_and_claims(self):
        candidate = SimpleNamespace()
        db = SimpleNamespace(get=AsyncMock(return_value=candidate), commit=AsyncMock())
        claim = SimpleNamespace(claim_id="c1", text="Built a tool", category="project",
                                confidence=0.7, evidence_present=True)
        parsed = SimpleNamespace(claims=[claim], candidate_name="QA", model_dump=lambda: {})
        with TemporaryDirectory() as folder, patch.object(resume, "Path", return_value=Path(folder)), \
                patch.object(resume, "parse_resume", AsyncMock(return_value=parsed)), \
                patch.object(resume, "upload_file_to_gcs", return_value=None):
            result = await resume.upload_resume("fixture", UploadFile(BytesIO(b"cv"), filename="cv.pdf"), db)
            self.assertEqual(Path(candidate.resume_gcs_path).read_bytes(), b"cv")
            self.assertEqual(result["claims_with_evidence"], 1)
            self.assertIsNone(candidate.claim_graph["c1"]["evidence_sources"]["interview"])
            db.commit.assert_awaited_once()

    async def test_job_description_encoding_and_size(self):
        for encoding in ("utf-8", "latin-1"):
            text = "Attach a résumé"
            result = await jd.parse_jd_file(UploadFile(BytesIO(text.encode(encoding)), filename="brief.txt"))
            self.assertEqual(result["text"], text)
        file = SimpleNamespace(filename="brief.txt", read=AsyncMock(return_value=b"x" * (10 * 1024**2 + 1)))
        with self.assertRaises(HTTPException) as error:
            await jd.parse_jd_file(file)
        self.assertEqual(error.exception.status_code, 413)
        file.read.assert_awaited_once_with(10 * 1024**2 + 1)

    async def test_invitation_and_room(self):
        db = SimpleNamespace(info={"owner_id": "owner"}, get=AsyncMock(), scalar=AsyncMock())
        config = SimpleNamespace(
            app_env="test", api_token_secret="fixture-only-" * 4,
            livekit_api_key="qa", livekit_api_secret="fixture-only-" * 4,
            livekit_url="ws://localhost:7880",
        )
        with patch.object(meeting, "settings", config):
            db.get.return_value = None
            with self.assertRaises(HTTPException) as missing:
                await meeting.invite("fixture", db)
            self.assertEqual(missing.exception.status_code, 404)
            db.get.return_value = object()
            invitation = await meeting.invite("fixture", db)
            self.assertTrue(invitation["invite"])
            request = SimpleNamespace(state=SimpleNamespace(user_claims={
                "scope": "candidate", "room": "fixture",
            }))
            for room, moderator in [("other", False), ("fixture", True)]:
                body = meeting.TokenRequest(room_name=room, participant_name="QA", is_moderator=moderator)
                with self.assertRaises(HTTPException) as denied:
                    await meeting.create_meeting_token(body, request, db)
                self.assertEqual(denied.exception.status_code, 403)
            db.scalar.assert_not_awaited()
            body = meeting.TokenRequest(room_name="fixture", participant_name="QA")
            db.scalar.return_value = None
            with self.assertRaises(HTTPException) as ended:
                await meeting.create_meeting_token(body, request, db)
            self.assertEqual(ended.exception.status_code, 404)
            db.scalar.return_value = "active"
            result = await meeting.create_meeting_token(body, request, db)
            self.assertTrue(result.token)
            self.assertEqual(result.livekit_url, config.livekit_url)
            config.livekit_api_secret = ""
            with self.assertRaises(HTTPException) as unavailable:
                await meeting.create_meeting_token(body, request, db)
            self.assertEqual(unavailable.exception.status_code, 500)

    async def test_artifact_retrieval(self):
        cases = [
            (resume, resume.download_candidate_resume, "resume_gcs_path", "cv.pdf", "application/pdf"),
            (interview, interview.get_recording, "recording_gcs_path", "call.webm", "video/webm"),
        ]
        for module, download, field, name, mime in cases:
            with self.subTest(name=name), TemporaryDirectory() as folder:
                db = SimpleNamespace(get=AsyncMock(return_value=None))
                path = Path(folder) / name
                for record in [None, SimpleNamespace(**{field: str(path)})]:
                    db.get.return_value = record
                    with self.assertRaises(HTTPException) as missing:
                        await download("fixture", db)
                    self.assertEqual(missing.exception.status_code, 404)
                path.write_bytes(b"test")
                local = await download("fixture", db)
                self.assertEqual(Path(local.path), path)
                self.assertEqual(local.media_type, mime)
                db.get.return_value = SimpleNamespace(**{field: "gs://fixture/" + name})
                with patch.object(module, "download_file_from_gcs", side_effect=[None, b"test"]):
                    with self.assertRaises(HTTPException) as missing:
                        await download("fixture", db)
                    self.assertEqual(missing.exception.status_code, 404)
                    remote = await download("fixture", db)
                    self.assertEqual(remote.body, b"test")
                    self.assertEqual(remote.media_type, mime)
