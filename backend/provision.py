"""Create deployment credentials locally, never overwrite an existing secret."""
import argparse
import base64
import getpass
import os
from pathlib import Path
import re
import secrets


def write_secret(folder, name, value):
    folder.mkdir(mode=0o700, exist_ok=True)
    if folder.is_symlink() or (os.name == "posix" and folder.stat().st_mode & 0o077):
        raise SystemExit("Private deployment directory must have mode 0700")
    file = folder / name
    # Bind mounts retain host ownership. Only this file is exposed in the container.
    fd = os.open(file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as stream:
        stream.write(value)
    file.chmod(0o444)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("kind", choices=["admin", "bot", "otp"])
    args = parser.parse_args()
    if args.kind == "bot":
        token = getpass.getpass("Bot token (hidden): ").strip()
        if not re.fullmatch(r"[1-9][0-9]{0,18}:[A-Za-z0-9_-]{24,128}",token):
            raise SystemExit("Check the token format")
        write_secret(Path("secrets"), "bot_token", token)
        print("Set BOT_ID=" + token.split(":")[0] + " in .env")
    elif args.kind == "otp":
        write_secret(Path("secrets"), "admin_totp", base64.b32encode(secrets.token_bytes(20)).decode())
    else:
        write_secret(Path("secrets"), "admin_key", secrets.token_hex(32))
