"""Local operator commands. Never print credentials or customer data."""
import argparse
import os
import re
import sqlite3
from pathlib import Path
from urllib.parse import urlsplit
MAX_ATTEMPTS = 8


def secret(name, env=None):
    env = os.environ if env is None else env
    filename = env.get(name+"_FILE")
    if not filename:
        return env.get(name, "")
    if env.get(name):
        raise RuntimeError("Configure only one source for " + name)
    try:
        value = Path(filename).read_text(encoding="utf8").rstrip("\r\n")
    except (OSError, UnicodeError):
        raise RuntimeError("Cannot read " + name) from None
    if not value:
        raise RuntimeError("Empty " + name)
    return value


def readiness(env):
    issues = []
    key = secret("ADMIN_KEY",env)
    if len(key) < 32 or len(set(key)) < 8:
        issues.append("ADMIN_KEY")
    if not re.fullmatch(r"[1-9][0-9]{0,18}", env.get("BOT_ID","")):
        issues.append("BOT_ID")
    chat = env.get("ADMIN_CHAT", "")
    if not re.fullmatch(r"[1-9][0-9]{0,18}",chat):
        issues.append("ADMIN_CHAT")
    try:
        url = urlsplit(env.get("APP_URL", ""))
        if (url.scheme != "https" or not url.hostname or url.username is not None
                or url.query or url.fragment or url.hostname.endswith(".github.io") or url.port == 0):
            issues.append("APP_URL")
    except ValueError:
        issues.append("APP_URL")
    return issues


def backup(db, path):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    os.close(fd)
    try:
        copy = sqlite3.connect(path)
        try:
            db.backup(copy)
            if copy.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise RuntimeError("Backup integrity check failed")
        finally:
            copy.close()
    except BaseException:
        path.unlink(missing_ok=True)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["check", "backup", "retry"])
    parser.add_argument("value", nargs="?")
    args = parser.parse_args()
    path = Path(os.getenv("DB", "orders.db")).resolve()
    if not path.is_file():
        parser.error("Start the server first")
    with sqlite3.connect(path.as_uri() + "?mode=rw", uri=True) as db:
        if args.command == "backup":
            if not args.value:
                parser.error("Provide a new backup filename")
            backup(db, Path(args.value))
            print("Backup verified")
        else:
            if args.command == "retry":
                if not args.value or not args.value.isdigit():
                    parser.error("Provide a notification ID")
                changed = db.execute("UPDATE outbox SET attempts=0,retry_at=0 WHERE id=? AND attempts>=?",
                                     (args.value, MAX_ATTEMPTS)).rowcount
                print("Requeued:", changed)
            else:
                issues = readiness(os.environ)
                failed = [r[0] for r in db.execute("SELECT id FROM outbox WHERE attempts>=?", (MAX_ATTEMPTS,))]
                print("Check settings:", ", ".join(issues) or "OK")
                print("Stopped notification IDs:", failed)
                print("Pending:", db.execute("SELECT count(*) FROM outbox WHERE attempts<?", (MAX_ATTEMPTS,)).fetchone()[0])
                raise SystemExit(int(bool(issues or failed)))
