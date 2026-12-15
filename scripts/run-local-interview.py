"""Start the fixed local interview with a transient NVIDIA credential."""
import getpass
import os
import subprocess
import sys
from uuid import UUID

if __name__ == "__main__":
    if not sys.stdin.isatty() or os.environ.get("NODE_ENV") == "production":
        sys.exit("Use a local interactive terminal.")
    options = []
    if len(sys.argv) > 1:
        if len(sys.argv)!=3 or sys.argv[1]!="--dashboard":
            sys.exit("Expected --dashboard <synthetic account UUID>")
        options = ["--dashboard",str(UUID(sys.argv[2]))]
    key = os.environ.get("NVIDIA_API_KEY") or getpass.getpass("NVIDIA API key: ")
    if not key.strip():
        sys.exit("No key supplied")
    sys.exit(subprocess.run(["node","--env-file=.env.local","--import","tsx",
                             "scripts/local-interview.ts","--synthetic", *options],
                            input=key.strip().encode()).returncode)
