from . import pantry, protection, venue, pricing
from .pricing import Order, quote
from .validation import check
from .operations import secret
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.twofactor.totp import TOTP
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
import base64, hashlib, json, os, re, secrets, sqlite3, time
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import parse_qsl
from zoneinfo import ZoneInfo

from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

DB = os.getenv("DB", "orders.db")
# Telegram production public key from https://core.telegram.org/bots/webapps
TELEGRAM_KEY = Ed25519PublicKey.from_public_bytes(bytes.fromhex(
    "e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d"))
BOT_ID = os.getenv("BOT_ID", "")
if BOT_ID and not re.fullmatch(r"[1-9][0-9]{0,18}", BOT_ID):
    raise RuntimeError("BOT_ID must be the numeric bot identifier")
ADMIN = secret("ADMIN_KEY")
OTP = secret("ADMIN_TOTP")
if os.getenv("REQUIRE_OWNER_OTP","0") != "0" and not OTP:
    raise RuntimeError("Owner two-factor authentication is required but not configured")
if OTP and (not ADMIN or not re.fullmatch("[A-Z2-7]{32}",OTP)):
    raise RuntimeError("Set an owner key and a 32-character Base32 TOTP secret")
CHAT = os.getenv("ADMIN_CHAT", "")
if ADMIN and (len(ADMIN) < 32 or len(set(ADMIN)) < 8 or not ADMIN.isascii()
              or not ADMIN.isprintable() or ADMIN != ADMIN.strip()):
    raise RuntimeError("Set ADMIN_KEY to a random token of at least 32 ASCII characters")
if CHAT and not re.fullmatch(r"[1-9][0-9]{0,18}", CHAT):
    raise RuntimeError("ADMIN_CHAT must be a positive private chat ID")
protection.trusted_peers(os.getenv("FORWARDED_ALLOW_IPS", ""))
app = FastAPI(title="OrderFlow", docs_url=None, redoc_url=None, openapi_url=None)
protection.install(app)
app.mount("/static", StaticFiles(directory="static"))
app.mount("/frontend", StaticFiles(directory="frontend"))
statuses = ["Новый", "Принят", "Готовится", "Готов", "В пути", "Выполнен", "Отменён"]


@contextmanager
def connect():
    db = sqlite3.connect(DB, timeout=10)
    db.row_factory = sqlite3.Row
    try:
        with db:
            yield db
    finally:
        db.close()


with connect() as db:
    db.executescript("""
    CREATE TABLE IF NOT EXISTS owner_logins(digest TEXT PRIMARY KEY, expires INTEGER);
    CREATE TABLE IF NOT EXISTS otp_clock(id INTEGER PRIMARY KEY, counter INTEGER);
    CREATE TABLE IF NOT EXISTS intake_events(action TEXT, subject TEXT, expires INTEGER);
    CREATE INDEX IF NOT EXISTS intake_subject ON intake_events(action, subject);
    CREATE INDEX IF NOT EXISTS intake_expiry ON intake_events(expires);
    CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT, request TEXT, body TEXT,
      status INTEGER DEFAULT 0, created TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(owner,request));
    CREATE TABLE IF NOT EXISTS dispatch (order_id INTEGER PRIMARY KEY, employee INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
      role TEXT NOT NULL, digest TEXT UNIQUE NOT NULL, active INTEGER DEFAULT 1);
    CREATE TABLE IF NOT EXISTS transitions (
      id INTEGER PRIMARY KEY, order_id INTEGER, actor TEXT, status INTEGER,
      created TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, data TEXT);
    CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, target TEXT, message TEXT, buttons TEXT);
    """)
    db.execute("BEGIN IMMEDIATE")
    columns = {row["name"] for row in db.execute("PRAGMA table_info(outbox)")}
    for field in ("attempts", "retry_at"):
        if field not in columns:
            db.execute(f"ALTER TABLE outbox ADD COLUMN {field} INTEGER NOT NULL DEFAULT 0")
    db.execute("CREATE INDEX IF NOT EXISTS order_stage ON transitions(order_id,status,id)")
    db.execute("CREATE INDEX IF NOT EXISTS outbox_target ON outbox(target,id)")
    db.commit()
    venue.initialize(db)
    pantry.initialize(db)
    db.execute(
        "INSERT OR IGNORE INTO settings VALUES(1,?)",
        (Path("business.json").read_text(encoding="utf8"),),
    )


def identity(key, init):
    if not init:
        check(re.fullmatch(r"[a-f0-9]{32,64}", key), "Нет сессии", 401)
        return "web" + hashlib.sha256(key.encode()).hexdigest()
    try:
        if len(init)>8192:
            raise ValueError()
        parts=parse_qsl(init,keep_blank_values=True,max_num_fields=40,strict_parsing=True,errors="strict")
        params=dict(parts)
        if len(params)!=len(parts) or any(
            not re.fullmatch("[A-Za-z0-9_]+", k) or "\n" in v or "\r" in v for k,v in parts
        ):
            raise ValueError()
        signature = params.pop("signature")
        params.pop("hash", None)
        if not BOT_ID or not re.fullmatch(r"[A-Za-z0-9_-]{86}(?:==)?", signature):
            raise ValueError()
        data = BOT_ID + ":WebAppData\n" + "\n".join(f"{k}={params[k]}" for k in sorted(params))
        TELEGRAM_KEY.verify(base64.urlsafe_b64decode(signature.rstrip("=")+"=="), data.encode())
        if 0 <= time.time() - int(params["auth_date"]) < 3600:
            uid = json.loads(params["user"])["id"]
            if type(uid) is int and 0 < uid < 2**53:
                return str(uid)
    except (InvalidSignature, ValueError, KeyError, TypeError, OverflowError, RecursionError):
        pass
    raise HTTPException(401, "Откройте приложение заново")


def config(db):
    return json.loads(db.execute("SELECT value FROM settings WHERE id=1").fetchone()[0])


def invalid_key():
    raise HTTPException(403, "Неверный ключ", headers={"X-Internal-Invalid-Key":"1"})


def owner_digest(key):
    # Rotation of either credential also invalidates all previously issued sessions.
    return hashlib.sha256((ADMIN+"\0"+OTP+"\0"+key).encode()).hexdigest()


def is_owner(key, db):
    if not ADMIN or not key:
        return False
    if not OTP:
        return secrets.compare_digest(key.encode(), ADMIN.encode())
    return bool(db.execute("SELECT 1 FROM owner_logins WHERE digest=? AND expires>?",
                           (owner_digest(key), int(time.time()))).fetchone())


def admin(key):
    with connect() as db:
        if not is_owner(key, db):
            invalid_key()


@app.post("/api/login")
def login(data: dict, x_admin: str = Header("")):
    if not ADMIN or not x_admin:
        invalid_key()
    with connect() as db:
        if not OTP or not secrets.compare_digest(x_admin.encode(), ADMIN.encode()):
            return {"member":authorize(db,x_admin)}
        code = data.get("otp")
        if not isinstance(code,str) or not re.fullmatch("[0-9]{6}", code):
            invalid_key()
        db.execute("BEGIN IMMEDIATE")
        now = int(time.time())
        totp = TOTP(base64.b32decode(OTP),6,hashes.SHA1(),30)
        row = db.execute("SELECT counter FROM otp_clock WHERE id=1").fetchone()
        for step in (now//30,now//30-1):
            if (not row or step > row[0]) and secrets.compare_digest(totp.generate(step*30),code.encode()):
                db.execute("INSERT OR REPLACE INTO otp_clock VALUES(1,?)",(step,))
                db.execute("DELETE FROM owner_logins WHERE expires<=?",(now,))
                token = secrets.token_urlsafe(32)
                db.execute("INSERT INTO owner_logins VALUES(?,?)",(owner_digest(token),now+3600))
                return {"member":authorize(db,token),"session":token}
    invalid_key()


@app.post("/api/logout")
def logout(x_admin: str = Header("")):
    with connect() as db:
        db.execute("DELETE FROM owner_logins WHERE digest=?",(owner_digest(x_admin),))
    return True


class Employee(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    role: str = Field(pattern="^(operator|kitchen|courier)$")


def digest(key):
    return hashlib.sha256(key.encode()).hexdigest()


def authorize(db, key):
    if is_owner(key, db):
        return {"role": "owner", "name": "Владелец", "id": 0}
    row = db.execute(
        "SELECT id,name,role FROM employees WHERE digest=? AND active=1", (digest(key),)
    ).fetchone()
    if not ADMIN or not row:
        invalid_key()
    return dict(row)


@app.get("/api/me")
def me(x_admin: str = Header("")):
    with connect() as db:
        return authorize(db, x_admin)


@app.get("/api/team")
def team(x_admin: str = Header("")):
    admin(x_admin)
    with connect() as db:
        return [dict(r) for r in db.execute(
            "SELECT id,name,role FROM employees WHERE active=1 ORDER BY id"
        )]


@app.post("/api/team")
def issue(employee: Employee, x_admin: str = Header("")):
    admin(x_admin)
    check(employee.name.strip(), "Укажите имя")
    key = secrets.token_urlsafe(32)
    with connect() as db:
        n = db.execute(
            "INSERT INTO employees(name,role,digest) VALUES(?,?,?)",
            (employee.name.strip(),employee.role,digest(key))
        ).lastrowid
    return {"id": n, "key": key}


@app.delete("/api/team/{employee_id}")
def revoke(employee_id: int, x_admin: str = Header("")):
    admin(x_admin)
    with connect() as db:
        db.execute("DELETE FROM dispatch WHERE employee=? AND order_id IN (SELECT id FROM orders WHERE status<5)",(employee_id,))
        db.execute("UPDATE employees SET active=0 WHERE id=?", (employee_id,))
    return True


@app.get("/api/log")
def log(x_admin: str = Header("")):
    admin(x_admin)
    with connect() as db:
        return [dict(r) for r in db.execute(
            "SELECT * FROM transitions ORDER BY id DESC LIMIT 100"
        )]


@app.get("/")
@app.get("/admin")
def index():
    return FileResponse("frontend/index.html")


def intake(db, c):
    if c.get("paused"):
        return "Приём заказов приостановлен"
    limit = c.get("kitchenLimit", 0)
    if limit and db.execute("SELECT COUNT(*) FROM orders WHERE status < 3").fetchone()[0] >= limit:
        return "Кухня загружена. Попробуйте позже"
    return ""


def storefront(db, c):
    book = pantry.remaining(db) if c.get("autoStop") else None
    items = [i for i in c["items"] if not i.get("hidden") and not i.get("stopped")
             and (book is None or pantry.sufficient(book, c, {str(i["id"]): 1}))]
    return {**c, "items": items}, book


@app.get("/api/menu")
def menu():
    with connect() as db:
        db.execute("BEGIN")
        c = config(db)
        c, _ = storefront(db, c)
        reason = intake(db, c)
        if reason:
            c["intakeNotice"] = reason
        return c


@app.get("/api/manage")
def manage(x_admin: str = Header("")):
    admin(x_admin)
    with connect() as db:
        return config(db)


@app.put("/api/menu")
def edit(c: dict, x_admin: str = Header("")):
    admin(x_admin)
    try:
        ZoneInfo(c["timezone"])
        venue.validate(c)
        check(not c["promo"].strip().upper().startswith("K-"), "Reserved prefix")
        check(protection.validate_profile(c), "Invalid profile")
        check(type(c.get("removalDiscounts", True)) is bool, "Invalid discount setting")
        check(set(c) <= set(json.loads(Path("business.json").read_text(encoding="utf8"))) |
              {"removalDiscounts","country","kind","tagline","about","language","accent","secondary",
               "phonePrefix","logo","cover","revision","paused","autoStop","kitchenLimit","hours"}, "Invalid fields")
        check(
            set(json.loads(Path("business.json").read_text(encoding="utf8"))) <= set(c),
            "Invalid settings",
        )
        check(
            all(
                (
                    type(c[k]) is int and 0 <= c[k] <= 100000
                    for k in (
                        "open",
                        "close",
                        "fee",
                        "minimum",
                        "free",
                        "percent",
                        "surcharge",
                    )
                )
            ),
            "Invalid settings",
        )
        check(c["open"] < c["close"] <= 24 and c["percent"] <= 100, "Invalid settings")
        check(
            all(
                (
                    isinstance(c[k], str)
                    for k in (
                        "name",
                        "city",
                        "address",
                        "extra",
                        "currency",
                        "promo",
                        "headline",
                        "subtitle",
                    )
                )
            ),
            "Invalid settings",
        )
        check(len({i["id"] for i in c["items"]}) == len(c["items"]), "Invalid settings")
        check(all(type(c.get(k, False)) is bool for k in ("paused", "autoStop"))
              and type(c.get("kitchenLimit", 0)) is int and 0 <= c.get("kitchenLimit", 0) <= 500,
              "Invalid intake settings")
        for i in c["items"]:
            check(type(i.get("stopped", False)) is bool and protection.valid_picture(i.get("image", "")),
                  "Invalid item settings")
            check(set(i) <= {"id","name","price","description","category","hidden","photo","image","stopped","removalCredits"},
                  "Invalid item")
            credits = i.get("removalCredits", {})
            names = {v.strip() for v in i["description"].split(",")[:8]}
            check(isinstance(credits, dict) and all(
                name and name in names and type(value) is int and 0 <= value <= 100000
                for name, value in credits.items()), "Invalid ingredient credits")
            check(type(i.get("hidden",False)) is bool and type(i.get("photo",1)) is int
                  and 0<=i.get("photo",1)<=31 and len(i["name"])<=80 and len(i["category"])<=60
                  and len(i["description"])<=500 and i["name"].strip(),"Invalid item")
            check(
                type(i["id"]) is int
                and i["id"] > 0
                and (type(i["price"]) is int)
                and (0 < i["price"] <= 100000),
                "Invalid settings",
            )
            check(
                all(
                    (isinstance(i[k], str) for k in ("name", "description", "category"))
                ),
                "Invalid settings",
            )
    except Exception:
        raise HTTPException(400, "Проверьте настройки и цены")
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        current = config(db)
        check(current.get("revision",0)==c.get("revision",0),"Настройки уже обновлены. Откройте их заново",409)
        if current["currency"] != c["currency"]:
            check(not db.execute("SELECT 1 FROM orders WHERE status<5 LIMIT 1").fetchone(),
                  "Сначала завершите активные заказы")
        c["revision"]=current.get("revision",0)+1
        db.execute("UPDATE settings SET value=?", (json.dumps(c),))
    return c


def enqueue(db, target, msg, buttons=None):
    if BOT_ID and target and re.fullmatch(r"[1-9][0-9]{0,18}",str(target)):
        db.execute(
            "INSERT INTO outbox(target,message,buttons) VALUES(?,?,?)",
            (target, msg, json.dumps(buttons)),
        )


def choices(n, status, delivery):
    nxt = 5 if status == 3 and not delivery else status + 1
    return [
        (statuses[v], f"s:{n}:{v}")
        for v in ([nxt, 6] if status < 3 else [nxt] if status < 5 else [])
    ]


def place(owner, o):
    if not o.delivery:
        o = o.model_copy(update={"address": ""})
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            "SELECT id, body FROM orders WHERE owner=? AND request=?", (owner, o.request)
        ).fetchone()
        if row:
            saved = json.loads(row["body"])
            # Ignore computed totals and reviews, compare the submitted fields only.
            check(
                all(saved.get(k) == v for k, v in o.model_dump().items()
                    if k != "menuRevision" and (o.delivery or k != "address")),
                "Заказ уже принят с другими данными. Проверьте историю заказов.",
                409,
            )
            return row["id"]
        c = config(db)
        protection.quota(db, "order", owner, 8)
        reason = intake(db, c)
        check(not reason, reason, 423)
        check(o.menuRevision is None or o.menuRevision == c.get("revision", 0),
              "Меню изменилось. Обновите меню и проверьте заказ.", 412)
        check(
            o.name.strip() and re.fullmatch(r"\+?\d{7,15}", o.phone),
            "Проверьте имя и телефон",
        )
        check(not o.delivery or o.address.strip(), "Введите адрес")
        now = datetime.now(ZoneInfo(c["timezone"])).replace(tzinfo=None)
        try:
            slot = datetime.fromisoformat(o.slot) if o.slot else now
            check(
                now <= slot <= now + timedelta(days=7),
                "Выберите время в ближайшие 7 дней",
            )
        except (ValueError, TypeError):
            raise HTTPException(400, "Проверьте время")
        venue.check_time(c, slot)
        c, book = storefront(db, c)
        code = o.promo.upper()
        special = venue.voucher(db, c, code, o.phone) if code.startswith("K-") else None
        body = dict(**o.model_dump(), **quote(c, o, rewards(db,owner)["discount"], special))
        costing_book = book or pantry.load(db)
        body["dishSales"] = []
        for k, qty in o.cart.items():
            name, price = pricing.product(c, k)
            _, cost = pantry.estimate(costing_book, c, {k: qty})
            body["dishSales"].append(dict(name=name, qty=qty, gross=price*qty, cost=cost))
        if book is not None:
            check(pantry.sufficient(book, c, o.cart), "Недостаточно ингредиентов. Измените заказ", 423)
        n = db.execute(
            "INSERT INTO orders(owner,request,body) VALUES(?,?,?)",
            (owner, o.request, json.dumps(body)),
        ).lastrowid
        if special:
            venue.redeem(db, n, code, body["giftCents"])
        pantry.reserve(db,n,c,o.cart)
        msg = "\n".join(
            [
                f"#{n} · {o.name} {o.phone}",
                *body["lines"],
                o.address if o.delivery else "Самовывоз",
                o.slot or "Ближайшее время",
                o.comment,
                f'{body["total"]} {c["currency"]} · '
                + ("Карта" if o.card else "Наличные"),
            ]
        )
        enqueue(db, CHAT, msg, choices(n, 0, o.delivery))
        enqueue(db, owner, f"Заказ №{n} получен")
        return n


@app.post("/api/orders")
def create(o: Order, x_key: str = Header(""), x_init: str = Header("")):
    return place(identity(x_key, x_init), o)


def history(owner):
    check(bool(owner), "Нет сессии", 401)
    with connect() as db:
        rows = db.execute(
            "SELECT * FROM orders WHERE owner=? ORDER BY id DESC LIMIT 200",
            (owner,),
        )
        return [
            dict(
                **{k:v for k,v in json.loads(r["body"]).items() if k not in ("dishSales", "promo")},
                id=r["id"],
                status=r["status"],
                created=r["created"],
            )
            for r in rows
        ]


def dispatcher(db, key):
    actor = authorize(db, key)
    check(actor["role"] in ("owner", "operator"), "Недостаточно прав", 403)
    return actor


@app.get("/api/couriers")
def couriers(x_admin: str = Header("")):
    with connect() as db:
        dispatcher(db, x_admin)
        return [dict(row) for row in db.execute(
            "SELECT id,name FROM employees WHERE role='courier' AND active=1 ORDER BY name"
        )]


class Assignment(BaseModel):
    courier: int = Field(ge=0)
    previous: int = Field(ge=0)


@app.put("/api/dispatch/{n}")
def assign(n: int, assignment: Assignment, x_admin: str = Header("")):
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        actor = dispatcher(db, x_admin)
        row = db.execute("SELECT * FROM orders WHERE id=?", (n,)).fetchone()
        check(row and row["status"] < 5 and json.loads(row["body"])["delivery"],
              "Нужен активный заказ с доставкой")
        current = db.execute("SELECT employee FROM dispatch WHERE order_id=?", (n,)).fetchone()
        check((current[0] if current else 0) == assignment.previous,
              "Назначение изменилось. Обновите список", 409)
        name = "снято"
        if assignment.courier:
            person = db.execute(
                "SELECT name FROM employees WHERE id=? AND active=1 AND role='courier'",
                (assignment.courier,)
            ).fetchone()
            check(person, "Курьер недоступен")
            name = person[0]
            db.execute("INSERT OR REPLACE INTO dispatch VALUES(?,?)",(n,assignment.courier))
        else:
            db.execute("DELETE FROM dispatch WHERE order_id=?", (n,))
        db.execute("INSERT INTO transitions(order_id,actor,status) VALUES(?,?,?)",
                   (n, f'{actor["name"]} · назначение: {name}',row["status"]))
    return True


@app.get("/api/records")
def records(x_admin: str = Header("")):
    admin(x_admin)
    fields = ("phone", "name", "total", "currency", "card", "delivery", "fee", "lines", "review", "dishSales", "giftCents")
    with connect() as db:
        result = []
        for row in db.execute("SELECT id,status,created,body,cost FROM orders LEFT JOIN costing ON orders.id=costing.order_id ORDER BY id DESC"):
            body = json.loads(row["body"])
            result.append(dict(id=row["id"], status=row["status"], created=row["created"], cost=row["cost"],
                               **{k: body.get(k) for k in fields}))
        return result


def staff_queue(key):
    with connect() as db:
        db.execute("BEGIN")
        member = authorize(db, key)
        role = member["role"]
        query = """SELECT o.*, d.employee,
                   (SELECT t.created FROM transitions t WHERE t.order_id=o.id
                    AND t.status=o.status ORDER BY t.id LIMIT 1) AS stage_at
                   FROM orders o
                   LEFT JOIN dispatch d ON d.order_id=o.id """
        args = ()
        if role == "kitchen":
            query += "WHERE o.status IN (1,2)"
        elif role == "courier":
            query += "WHERE d.employee=? AND o.status IN (3,4)"
            args = (member["id"],)
        else:
            query += """WHERE o.status<5 OR o.id IN
                       (SELECT id FROM orders WHERE status>=5 ORDER BY id DESC LIMIT 200)"""
        result = []
        for row in db.execute(query+" ORDER BY o.id DESC",args):
            body = json.loads(row["body"])
            view = dict(id=row["id"], status=row["status"], created=row["created"],
                        lines=body["lines"], slot=body["slot"], comment=body["comment"])
            if row["status"] in (1, 2):
                view.update(stageAt=row["stage_at"] or row["created"], delivery=body["delivery"])
            if role != "kitchen":
                for field in ("address","delivery","name","phone","total","currency","card"):
                    view[field] = body[field]
            if role in ("owner","operator"):
                view.update(courier=row["employee"] or 0,review=body.get("review"))
            result.append(view)
        return result


@app.get("/api/orders")
def orders(
    x_admin: str = Header(""), x_key: str = Header(""), x_init: str = Header("")
):
    if x_admin:
        return staff_queue(x_admin)
    return history(identity(x_key, x_init))


def change(n, s, owner=None, staff_key=None, *, telegram_actor=None):
    if telegram_actor is not None:
        check(CHAT and telegram_actor == CHAT, "Недостаточно прав", 403)
    else:
        check(bool(owner) or bool(staff_key), "Недостаточно прав", 403)
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        r = db.execute("SELECT * FROM orders WHERE id=?", (n,)).fetchone()
        check(
            r and (not owner or (r["owner"] == owner and s == 6 and r["status"] == 0)),
            "Изменение недоступно",
            403,
        )
        actor = "Покупатель" if owner else "Telegram · владелец"
        if staff_key is not None:
            member = authorize(db, staff_key)
            if member["role"] == "courier":
                assigned = db.execute("SELECT 1 FROM dispatch WHERE order_id=? AND employee=?",
                                      (n,member["id"])).fetchone()
                check(assigned and (r["status"],s) in ((3,4),(4,5)), "Недостаточно прав",403)
            check(member["role"] != "kitchen" or s in (2,3), "Недостаточно прав", 403)
            actor = f'{member["name"]} · {member["id"]}'
        delivery = json.loads(r["body"])["delivery"]
        check(
            f"s:{n}:{s}" in dict(choices(n, r["status"], delivery)).values(),
            "Статус уже изменён",
        )
        if s == 6:
            venue.restore(db, n)
        if s==5:
            pantry.post(db,n)
        db.execute("UPDATE orders SET status=? WHERE id=?", (s, n))
        db.execute("INSERT INTO transitions(order_id,actor,status) VALUES(?,?,?)", (n,actor,s))
        msg = f"№{n} · {statuses[s]}"
        enqueue(db, r["owner"], msg)
        enqueue(db, CHAT, msg, choices(n, s, delivery))
        return msg


@app.post("/api/orders/{n}/{s}")
def update(
    n: int,
    s: int,
    x_admin: str = Header(""),
    x_key: str = Header(""),
    x_init: str = Header(""),
):
    if x_admin:
        return change(n, s, staff_key=x_admin)
    return change(n, s, identity(x_key, x_init))


def rewards(db, owner):
    count = db.execute(
        "SELECT COUNT(*) FROM orders WHERE owner=? AND status=5", (owner,)
    ).fetchone()[0]
    return dict(count=count, discount=10 if count >= 10 else 5 if count >= 3 else 0)


@app.get("/api/rewards")
def loyalty(x_key: str = Header(""), x_init: str = Header("")):
    with connect() as db:
        return rewards(db, identity(x_key, x_init))


class Review(BaseModel):
    rating: int = Field(ge=1, le=5)
    text: str = Field("", max_length=500)


@app.post("/api/orders/{n}/feedback/new")
def feedback(n: int, review: Review, x_key: str = Header(""), x_init: str = Header("")):
    owner = identity(x_key, x_init)
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            "SELECT body FROM orders WHERE owner=? AND id=? AND status=5", (owner,n)
        ).fetchone()
        check(row, "Оценить можно только свой выполненный заказ", 403)
        body = json.loads(row[0])
        check("review" not in body, "Отзыв уже сохранён", 409)
        body["review"] = review.model_dump()
        db.execute("UPDATE orders SET body=? WHERE id=?", (json.dumps(body), n))
        enqueue(db, CHAT, f"Заказ №{n} · {review.rating}/5\n{review.text}")
    return True

@app.get("/api/pantry")
def inventory(x_admin: str = Header(""), available: bool = False):
    admin(x_admin)
    with connect() as db:
        if available:
            db.execute("BEGIN")
            book = pantry.remaining(db)
            return {key: book[key] for key in ("recipes", "stock")}
        return pantry.load(db)

@app.post("/api/pantry")
def inventory_update(cmd: dict, x_admin: str = Header("")):
    admin(x_admin)
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        return pantry.update(db,cmd,config(db))


@app.get("/api/bookings")
def bookings(x_admin: str = Header(""), x_key: str = Header(""), x_init: str = Header("")):
    if x_admin:
        admin(x_admin)
    owner = None if x_admin else identity(x_key, x_init)
    with connect() as db:
        today = datetime.now(ZoneInfo(config(db)["timezone"])).date().isoformat()
        return [dict(row) for row in db.execute(
            """SELECT id,slot,guests,seat,name,phone FROM bookings
               WHERE cancelled=0 AND slot>=? AND (? IS NULL OR owner=?) ORDER BY slot""",
            (today, owner, owner))]


@app.post("/api/bookings")
def reserve_table(data: dict, x_key: str = Header(""), x_init: str = Header("")):
    owner = identity(x_key, x_init)
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        protection.quota(db, "booking", owner, 3, 3600)
        return venue.book(db, config(db), owner, data)


@app.post("/api/bookings/{n}/cancel")
def cancel_booking(n: int, x_admin: str = Header(""), x_key: str = Header(""), x_init: str = Header("")):
    if x_admin:
        admin(x_admin)
    owner = None if x_admin else identity(x_key, x_init)
    with connect() as db:
        check(db.execute("UPDATE bookings SET cancelled=1 WHERE id=? AND cancelled=0 AND (? IS NULL OR owner=?)",
                         (n, owner, owner)).rowcount, "Бронь недоступна", 403)
        return True


@app.get("/api/vouchers")
def vouchers(x_admin: str = Header("")):
    admin(x_admin)
    with connect() as db:
        return [dict(row) for row in db.execute("SELECT * FROM vouchers ORDER BY rowid DESC")]


@app.post("/api/vouchers")
def create_voucher(data: dict, x_admin: str = Header("")):
    admin(x_admin)
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        if "disable" in data:
            check(isinstance(data["disable"], str), "Проверьте промокод")
            db.execute("UPDATE vouchers SET disabled=2 WHERE code=?", (data["disable"],))
            return True
        return venue.issue(db, config(db), data)


@app.post("/api/vouchers/check")
def preview_voucher(data: dict, x_key: str = Header(""), x_init: str = Header("")):
    identity(x_key, x_init)
    check(isinstance(data.get("code"), str), "Проверьте промокод")
    with connect() as db:
        return venue.voucher(db, config(db), data["code"], data.get("phone"))
