"""Daily verified SQLite snapshots. Run one worker with a separate private volume."""
import os
import sqlite3
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .operations import backup


def daily(source, directory, day):
    target = directory / f"karalis-{day.isoformat()}.db"
    if not target.exists():
        staging = target.with_suffix(".partial")
        staging.unlink(missing_ok=True)
        with sqlite3.connect(source.resolve().as_uri()+"?mode=ro", uri=True, timeout=30) as db:
            if not db.execute("SELECT 1 FROM settings WHERE id=1").fetchone():
                raise RuntimeError("Database not ready")
            backup(db, staging)
        staging.replace(target)
    # Only rotate files created by this worker after checking today's snapshot.
    with sqlite3.connect(target.resolve().as_uri()+"?mode=ro", uri=True) as db:
        if not db.execute("SELECT 1 FROM settings WHERE id=1").fetchone():
            raise RuntimeError("Invalid snapshot")
    for old in directory.glob("karalis-????-??-??.db"):
        try:
            stamp = datetime.strptime(old.stem[8:], "%Y-%m-%d").date()
        except ValueError:
            continue
        if stamp <= day - timedelta(days=7) and not old.is_symlink():
            old.unlink()
    return target


if __name__ == "__main__":
    while True:
        try:
            daily(Path(os.environ["DB"]), Path("/snapshots"), datetime.now(timezone.utc).date())
            print("Daily snapshot ready")
            time.sleep(3600)
        except (OSError, sqlite3.Error, RuntimeError) as exc:
            print("Snapshot unavailable", type(exc).__name__)
            time.sleep(300)
