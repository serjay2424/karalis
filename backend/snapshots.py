"""Daily verified SQLite snapshots. Run one worker with a separate private volume."""
import os
import sqlite3
import time
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .operations import backup


def verify_restore(path):
    """Restore into an isolated in-memory database without running any workers."""
    if path.is_symlink() or not path.is_file():
        raise RuntimeError("Expected a regular snapshot file")
    with closing(sqlite3.connect(path.resolve().as_uri()+"?mode=ro", uri=True)) as source:
        with closing(sqlite3.connect(":memory:")) as restored:
            source.backup(restored)
            if restored.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise RuntimeError("Invalid snapshot")
            if not restored.execute("SELECT 1 FROM settings WHERE id=1").fetchone():
                raise RuntimeError("Missing application settings")
            for table in ("orders", "pantry", "bookings", "vouchers"):
                restored.execute(f"SELECT 1 FROM {table} LIMIT 1").fetchone()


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
    verify_restore(target)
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
