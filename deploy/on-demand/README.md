# Antifirm VM lifecycle

Default is always on. This directory is a local deployment kit. No scheduler, identities or timers are installed by the web build.

## Restore always on

From a Google Cloud CLI authenticated PowerShell window at the repository root run
```powershell
./deploy/on-demand/AlwaysOn.ps1 -ProjectId 'your-project-id' -Apply
```
This pauses the single antifirm-idle scheduler and waits for both instances to stay RUNNING across eight polls. No disk, IP or Docker changes. Verify a coding example and an owner room before removing app controls. For a full rollback set automatic=false in public.vm_activity, remove both ON_DEMAND variables and redeploy the web app. Retain the database table until all older deployments are drained. If rollback is needed during a cloud outage inspect the scheduler and both VMs directly.

## Activation checklist (one service at a time)

1. Apply supabase/migrations/20261216000000_on_demand.sql. Keep automatic=false during setup.
2. On each dedicated VM enable instance metadata enable-guest-attributes=TRUE. Copy activity.py as root to /opt/antifirm-activity/ and copy the two systemd templates to /etc/systemd/system/. Run systemctl daemon-reload and enable --now the matching timer (antifirm-activity@judge.timer or antifirm-activity@meet.timer). Run only the matching timer. Confirm boot restart policies for every required container. Verify the PostgreSQL container name and database, LiveKit room listing and report job stages against the actual host. Confirm the guest attribute antifirm/activity updates every 30s and busy=true during execution, a call and report saving. A broken probe must prevent automatic shutdown.
3. Configure Google Workload Identity Federation with the Vercel production project issuer, audience and exact team, project and production subject. Restrict direct federated IAM bindings to the two named VMs in asia-south1-a with a custom role containing only compute.instances.get, compute.instances.getGuestAttributes, compute.instances.start and compute.instances.stop. Set the server-only ANTIFIRM_COMPUTE_PROJECT to the Google Cloud project ID. Set ANTIFIRM_WIF_PROVIDER to the full //iam.googleapis.com/projects/NUMBER/locations/global/workloadIdentityPools/POOL/providers/PROVIDER audience. Never issue a long-lived Google key.
4. Set ANTIFIRM_ON_DEMAND and NEXT_PUBLIC_ANTIFIRM_ON_DEMAND to the same comma-separated list (judge first, then judge,meet). Set a fresh random server-only ANTIFIRM_IDLE_SECRET of at least 40 characters. Preserve the existing Judge0 client certificate and Meet gateway credentials. Deploy with the same production hostname. Check that the function duration allowance covers cold starts.
5. Configure a single Cloud Scheduler job antifirm-idle in asia-south1 to POST https://intcopilot.vercel.app/api/health/idle every five minutes with the Authorization header set to Bearer followed by the private secret. Use a 60 second deadline and no retries. Restrict job read and edit access. Test the protected endpoint and confirm both services remain on.
6. Enable only the target row via UPDATE public.vm_activity SET automatic=true, touched=now() WHERE service='judge'; repeat for meet after validation. Allow 15 or 20 idle minutes plus the sampling and scheduler intervals. Verify no shutdown during active use, queued reports or unavailable telemetry.
7. For each cold trial record time from editor or project open to first successful run or room load alongside compute readiness elapsed logs. Check concurrent opens, a late guest join, transcript and final report delivery. Compare warm and cold times over multiple trials. Roll back if quality degrades. Exercise the rollback before resuming the scheduler.
