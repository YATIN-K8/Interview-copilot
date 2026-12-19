"""Run on the VM only. No cloud credentials. Publish counts as a busy bit."""
import json
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

MEET = """
import asyncio
from core.utils import create_livekit_client, ListRoomsRequest
from core.interview_jobs import InterviewReportJob
async def occupied():
    client = create_livekit_client()
    try:
        return bool((await client.room.list_rooms(ListRoomsRequest())).rooms)
    finally:
        await client.aclose()
pending = InterviewReportJob.objects.exclude(stage__in=['done','prepared','blocked']).exists()
print('busy' if pending or asyncio.run(occupied()) else 'idle')
"""

def probe(service):
    if service == 'judge':
        cmd = ['antifirm-practice-demo-db-1','psql','-U','judge0','-At','-c',
               "select case when exists(select 1 from submissions where status_id in (1,2) or created_at >= (now() at time zone 'utc') - interval '1 minute') then 'busy' else 'idle' end"]
    elif service == 'meet':
        cmd = ['antifirm-meet-app-dev-1','python','manage.py','shell','-c',MEET]
    else:
        raise ValueError(service)
    return subprocess.check_output(['docker','exec',*cmd],timeout=18,text=True).strip().splitlines()[-1]!='idle'

def sample(service):
    path = Path('/run/antifirm-activity.json')
    try:
        previous=json.loads(path.read_text())
    except (FileNotFoundError,ValueError):
        previous={}
    now=int(time.time()*1000)
    busy=probe(service)
    since=now
    if not busy and previous.get('busy') is False and 0 < now-previous['at'] < 85000:
        since=previous['idleSince']
    data=json.dumps(dict(at=now,busy=busy,idleSince=since))
    path.write_text(data)
    request=urllib.request.Request('http://169.254.169.254/computeMetadata/v1/instance/guest-attributes/antifirm/activity',
        method='PUT',headers={'Metadata-Flavor':'Google'},data=data.encode())
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request,timeout=4) as response:
        if response.status not in (200,204):
            raise RuntimeError('Guest activity update failed')

if __name__=='__main__':
    sample(sys.argv[1])
