# Interview operations

## Local restore drill

Use a completed synthetic human interview. Pass the dashboard interview UUID (the Meet creation key) from the saved report URL.

```sh
python scripts/verify-interview-restore.py INTERVIEW_UUID
```

The drill dumps the two running PostgreSQL databases. It restores each into a newly created scratch database with the same installed roles and extensions. It compares the selected report, transcript and ownership identifiers with the source. It also archives the local Supabase Storage mount, extracts it into a temporary directory and compares every file. Scratch databases and temporary files are removed on exit. Run during a quiet storage period so a concurrent upload cannot invalidate the file comparison.

For disaster recovery, keep encrypted off-host database backups, storage object versions, database roles, extensions and the deployment secrets required to start a replacement installation. Exercise a restore from those retained backups in staging. A local drill uses the installed database cluster and current files.

## Alert checks

Have an independent monitor run the following command from the Meet backend. Alert on a nonzero exit status or a missing heartbeat. The JSON output contains aggregate counts only.

```sh
python manage.py check_interview_health
```

The check covers recent capture failures, slow finalization, overdue report work, blocked scoring and repeated dashboard delivery failures. Check the report worker and provider cooldown before retrying a job. Keep transcript text and media out of notifications.

For a hosted environment, configure a recipient in the monitoring service and send a test incident. Configure a spending threshold in each billable provider account and verify the recipient there too. Application usage limits apply to requests passing through this application.
