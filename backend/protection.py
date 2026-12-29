"""Application-level guardrails. Run behind a TLS proxy with trusted client IPs."""
import base64
import re
import ipaddress
import time
from collections import OrderedDict

from fastapi.responses import JSONResponse

class Window:
    def __init__(self):
        self.entries = OrderedDict()

    def blocked(self, key, limit):
        start, count = self.entries.get(key, (0, 0))
        return time.monotonic()-start < 60 and count >= limit

    def allowed(self, key, limit):
        now = time.monotonic()
        start, count = self.entries.pop(key, (now, 0))
        if now - start >= 60:
            start, count = now, 0
        self.entries[key] = start, count + 1
        if len(self.entries) > 8192:
            self.entries.popitem(last=False)
        return count < limit

def trusted_peers(value):
    if not value:
        return []
    try:
        peers = value.split(",")
        for peer in peers:
            address = ipaddress.ip_address(peer)
            if address.is_unspecified or address.is_multicast or "%" in peer:
                raise ValueError()
        return peers
    except ValueError:
        raise RuntimeError("Provide individual trusted proxy addresses separated by commas") from None


def network(host):
    # Only use the peer selected by Uvicorn, never raw forwarding headers.
    try:
        address = ipaddress.ip_address(host)
        if address.version == 6:
            return str(address.ipv4_mapped or ipaddress.ip_network((address, 64), strict=False))
        return str(address)
    except ValueError:
        return host


def install(app):
    window = Window()

    @app.middleware("http")
    async def guard(request, call_next):
        path = request.scope["path"]
        admin_page = path in ("/admin", "/frontend/index.html")
        api = path.startswith("/api/")
        result = None
        def reject(code, text):
            return JSONResponse({"detail":text}, status_code=code)
        if api:
            ip = network(request.client.host if request.client else "local")
            admin_request = bool(request.headers.get("x-admin"))
            if any(len(request.headers.getlist(k))>1 for k in ("x-admin","x-init","x-key","content-length")):
                result = reject(400,"Повторяющийся заголовок")
            elif admin_request and window.blocked((ip,"failed-admin"),20):
                result = reject(429,"Повторите через минуту")
            elif request.headers.get("sec-fetch-site") == "cross-site":
                result = reject(403,"Откройте магазин напрямую")
            elif request.method in ("POST","PUT","PATCH"):
                size = request.headers.get("content-length","0")
                cap = 1_500_000 if path == "/api/menu" else 48_000
                if not size.isdecimal() or len(size)>9 or int(size)>cap or "transfer-encoding" in request.headers:
                    result = reject(413,"Слишком большой запрос")
                elif int(size) and request.headers.get("content-type","").split(";")[0] != "application/json":
                    result = reject(415,"Требуется JSON")
            if not result:
                bucket, limit = ("general", 360)
                if path in ("/api/me","/api/login"):
                    bucket,limit="login",20
                elif path in ("/api/bookings","/api/vouchers/check") and request.method=="POST":
                    bucket,limit=path,30
                elif path=="/api/orders" and request.method=="POST":
                    bucket,limit="checkout",40
                if not window.allowed((ip,bucket),limit):
                    result = reject(429,"Слишком много запросов. Повторите через минуту")
                    result.headers["Retry-After"]="60"
        if result is None:
            result = await call_next(request)
            if "X-Internal-Invalid-Key" in result.headers:
                del result.headers["X-Internal-Invalid-Key"]
                if api and admin_request:
                    window.allowed((ip,"failed-admin"),20)
        headers = result.headers
        headers["X-Content-Type-Options"]="nosniff"
        headers["X-Robots-Tag"]="noindex" if api or admin_page else "all"
        headers["Referrer-Policy"]="no-referrer"
        headers["Permissions-Policy"]="camera=(), microphone=(), geolocation=()"
        if api or admin_page or path == "/":
            headers["Cache-Control"]="no-store"
        if admin_page:
            headers["X-Frame-Options"]="DENY"
        if admin_page or path == "/":
            frames = "'none'" if admin_page else "'self' https://web.telegram.org https://*.telegram.org"
            scripts = "'self'" if admin_page else "'self' https://telegram.org"
            headers["Content-Security-Policy"]=(
                "default-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; "
                "connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
                f"script-src {scripts}; script-src-attr 'unsafe-inline'; frame-ancestors {frames}"
            )
        return result

def valid_picture(value):
    if not isinstance(value,str):
        return False
    if not value:
        return True
    if len(value)>300_000:
        return False
    prefix,sep,data=value.partition(",")
    if not sep or prefix not in ("data:image/webp;base64", "data:image/jpeg;base64"):
        return False
    try:
        raw=base64.b64decode(data,validate=True)
    except ValueError:
        return False
    if prefix == "data:image/jpeg;base64":
        return len(raw) > 20 and raw.startswith(b"\xff\xd8\xff") and raw.endswith(b"\xff\xd9")
    return len(raw)>20 and raw[:4]==b"RIFF" and raw[8:12]==b"WEBP" and int.from_bytes(raw[4:8],"little")==len(raw)-8

def validate_profile(c):
    limits={"name":60,"address":200,"country":60,"city":80,"headline":55,"subtitle":55,
            "tagline":80,"about":1800,"currency":8,"promo":40,"extra":60,"phonePrefix":6}
    if not all(isinstance(c.get(k,""),str) and len(c.get(k,""))<=n for k,n in limits.items()):
        return False
    if not all(c[k].strip() for k in ("name","city","currency")):
        return False
    if not all(type(c[k]) is bool for k in ("delivery","pickup")) or not (c["delivery"] or c["pickup"]):
        return False
    if not re.fullmatch(r"\+[0-9]{1,4}",c.get("phonePrefix","+995")):
        return False
    if not all(re.fullmatch(r"#[0-9A-Fa-f]{6}",c.get(k,"#000000")) for k in ("accent","secondary")):
        return False
    if not all(valid_picture(c.get(k,"")) for k in ("logo","cover")):
        return False
    return c.get("language","ru") in ("ru","uk","it","en","ka") and c.get("kind","pizza") in ("pizza","restaurant","cafe","bakery","burger","sushi","flowers","shop")


def quota(db, action, principal, limit, period=600):
    """Called inside the same IMMEDIATE transaction as the accepted write."""
    from hashlib import sha256
    from fastapi import HTTPException
    now = int(time.time())
    subject = sha256(principal.encode()).hexdigest()
    db.execute("DELETE FROM intake_events WHERE expires<=?", (now,))
    count = db.execute("SELECT COUNT(*) FROM intake_events WHERE action=? AND subject=?",
                       (action, subject)).fetchone()[0]
    if count >= limit:
        raise HTTPException(429, "Слишком много заявок. Попробуйте позже")
    db.execute("INSERT INTO intake_events VALUES(?,?,?)", (action, subject, now + period))
