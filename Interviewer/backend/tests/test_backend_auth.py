import base64
import hashlib
import hmac
import json
import time
from unittest import IsolatedAsyncioTestCase
from unittest.mock import patch

from starlette.requests import Request
from starlette.responses import Response
from app.main import verify_backend_token, settings


def make_token(secret, **claims):
    def encode(data):
        return base64.urlsafe_b64encode(data).decode().rstrip("=")
    message = encode(b'{"alg":"HS256"}') + "." + encode(json.dumps(claims).encode())
    return message + "." + encode(hmac.new(secret.encode(), message.encode(), hashlib.sha256).digest())


class BackendAuth(IsolatedAsyncioTestCase):
    async def test_without_secret_and_expired_or_missing_identity(self):
        key = "synthetic-test-only-" * 3

        async def handle(request):
            self.assertEqual(request.state.user_claims["uid"], "test-user")
            return Response(status_code=204)

        async def request(token="", secret=key):
            headers = [(b"authorization", ("Bearer " + token).encode())] if token else []
            req = Request({"type": "http", "method": "GET", "path": "/api/v1/jd/projects", "headers": headers})
            with patch.object(settings, "api_token_secret", secret):
                return (await verify_backend_token(req, handle)).status_code

        end = int(time.time()) + 60
        self.assertEqual(await request(secret=""), 503)
        self.assertEqual(await request(), 401)
        self.assertEqual(await request(make_token(key, exp=end)), 401)
        self.assertEqual(await request(make_token(key, exp=1, uid="test-user")), 401)
        self.assertEqual(await request(make_token(key, exp=end, uid="test-user")), 204)
        invite = make_token(key, exp=end, uid="test-user", scope="candidate", room="a")
        self.assertEqual(await request(invite), 403)

    async def test_candidate_invitation_cannot_change_rooms_or_join_as_host(self):
        from app.routers.meeting import create_meeting_token, TokenRequest
        from fastapi import HTTPException

        request = Request({"type": "http"})
        request.state.user_claims = {"scope": "candidate", "room": "a"}
        for room, moderator in [("b", False), ("a", True)]:
            with self.assertRaises(HTTPException) as error:
                await create_meeting_token(TokenRequest(room_name=room, participant_name="Test",
                                                        is_moderator=moderator), request, None)
            self.assertEqual(error.exception.status_code, 403)
