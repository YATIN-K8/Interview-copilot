"""Server-side calls to Antifirm for rooms with a personal provider."""
import hashlib
import hmac
import json
import time
from uuid import uuid4

URL = "https://intcopilot.vercel.app/api/voice/personal"


def scoped(ticket, action):
    return hmac.new(ticket.encode(), ("antifirm:live:v1:"+action).encode(), hashlib.sha256).hexdigest()


def signed(key, room, action, **fields):
    body = json.dumps({"kind":"meet", "id":str(room), "action":action, **fields}).encode()
    stamp = f"{int(time.time()*1000)}.{uuid4()}"
    mac = hmac.new(key.encode(), stamp.encode()+b"."+body, hashlib.sha256).hexdigest()
    return {"headers":{"X-AI-Signature":stamp+"."+mac,"Content-Type":"application/json"},
            "data":body, "allow_redirects":False}
