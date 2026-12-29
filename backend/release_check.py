"""Check the Git index or a Pages build. Never echo matches or secret values."""
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys

PATTERNS = (
    rb"[0-9]{6,19}:[a-zA-Z0-9_-]{30,}",
    rb"(?:gh[pousr]_|github_pat_)[a-zA-Z0-9_]{30,}",
    rb"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----",
    rb"(?im)^\s*(?:export\s+)?(?:ADMIN_KEY|ADMIN_TOTP|BOT_TOKEN)\s*[:=]\s*['\"]?[A-Za-z0-9_+/:-]{18,}",
)
PUBLIC = re.compile(r"(index\.html|sw\.js|manifest\.webmanifest|share\.jpg|icon-(192|512)\.png|static/(?:[0-9]+(?:-small)?|hero(?:-mobile)?|about)\.webp)")


def check(name, content, public=False):
    path = PurePosixPath(name.lower())
    if public and not PUBLIC.fullmatch(name):
        return "unexpected site file"
    if {"secrets", "snapshots"} & set(path.parts) or (
        path.name.startswith(".env") and path.name != ".env.example"
    ) or re.search(r"\.(db|sqlite3?)(?:-.*)?$|\.(pem|key|p12|pfx|partial)$",path.name):
        return "private path"
    if content.startswith(b"SQLite format 3\0"):
        return "database"
    if any(re.search(pattern,content) for pattern in PATTERNS):
        return "possible credential"
    return None


def staged():
    listing = subprocess.check_output(["git","ls-files","--stage","-z"])
    for entry in listing.split(b"\0"):
        if not entry:
            continue
        info, name = entry.split(b"\t",1)
        mode, oid, stage = info.split()
        if mode not in (b"100644",b"100755") or stage != b"0":
            raise SystemExit("Unexpected file type or unresolved index")
        yield name.decode(), subprocess.check_output(["git","cat-file","blob",oid.decode()])


def site(directory):
    if not (directory/"index.html").is_file() or directory.is_symlink():
        raise SystemExit("Missing or unsafe build directory")
    for file in directory.rglob("*"):
        if file.is_symlink():
            raise SystemExit("Unexpected link in public build")
        if file.is_file():
            yield file.relative_to(directory).as_posix(), file.read_bytes()


if __name__ == "__main__":
    public = len(sys.argv) > 1
    files = site(Path(sys.argv[1])) if public else staged()
    failed = False
    for path, content in files:
        issue = check(path, content, public)
        if issue:
            print("Release blocked:", issue, "(value and path withheld)")
            failed = True
    if failed:
        raise SystemExit(1)
    print("Release check passed")
