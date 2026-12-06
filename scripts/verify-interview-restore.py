"""Restore both local databases and media to scratch locations and verify one saved report."""
import argparse
import subprocess
import uuid


def docker(container, *args):
    return subprocess.check_output(["docker", "exec", container, *args], text=True).strip()


def restore(container, user, database, query):
    scratch = "interview_restore_" + uuid.uuid4().hex
    def digest(db):
        return docker(container, "psql", "-v", "ON_ERROR_STOP=1", "-At", "-U", user, "-d", db, "-c", query)
    before = digest(database)
    if not before:
        raise ValueError("Select a completed interview with a saved report")
    docker(container, "createdb", "-U", user, "-T", "template0", scratch)
    try:
        docker(container, "sh", "-ec",
               'f=$(mktemp); trap \'rm -f "$f"\' EXIT; pg_dump -Fc -U "$1" -d "$2" -f "$f"; '
               'pg_restore --exit-on-error -U "$1" -d "$3" "$f"', "restore", user, database, scratch)
        if digest(scratch) != before:
            raise RuntimeError("Restored report, transcript or ownership differs")
    finally:
        docker(container, "dropdb", "-U", user, scratch)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("interview", type=uuid.UUID, help="Completed dashboard human-interview UUID")
    interview = parser.parse_args().interview
    restore("supabase_db_aural", "supabase_admin", "postgres",
            f"SELECT md5(row(meet_report,transcript,meet_host_user_id)::text) FROM interviewer_interviews "
            f"WHERE id='{interview}' AND meet_report IS NOT NULL")
    container = "meet_alternative-postgresql-1"
    restore(container, docker(container, "printenv", "POSTGRES_USER"), docker(container, "printenv", "POSTGRES_DB"),
            f"SELECT md5(row(report,report_assessment,transcript,creator_id)::text) FROM core_interview "
            f"WHERE creation_key='{interview}' AND report<>''")
    docker("supabase_storage_aural", "sh", "-ec",
           'd=$(mktemp -d); trap \'rm -rf "$d"\' EXIT; mkdir "$d/restored"; '
           'tar -C /mnt -cf "$d/media.tar" .; tar -C "$d/restored" -xf "$d/media.tar"; diff -qr /mnt "$d/restored"')
    print("Restored dashboard report, Meet evidence, host identifiers and media bytes verified.")


if __name__ == "__main__":
    main()
