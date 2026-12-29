from . import pantry, protection
import hashlib, hmac, json, os, re, secrets, sqlite3, time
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
TOKEN = os.getenv("BOT_TOKEN", "")
ADMIN = os.getenv("ADMIN_KEY", "")
CHAT = os.getenv("ADMIN_CHAT", "")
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
    db.execute("CREATE INDEX IF NOT EXISTS outbox_target ON outbox(target,id)")
    db.commit()
    pantry.initialize(db)
    db.execute(
        "INSERT OR IGNORE INTO settings VALUES(1,?)",
        (Path("business.json").read_text(encoding="utf8"),),
    )


def check(condition, message, code=400):
    if not condition:
        raise HTTPException(code, message)


def identity(key, init):
    if not init:
        check(re.fullmatch(r"[a-f0-9]{32,64}", key), "Нет сессии", 401)
        return "web" + hashlib.sha256(key.encode()).hexdigest()
    try:
        if len(init)>8192:
            raise ValueError()
        parts=parse_qsl(init,keep_blank_values=True,max_num_fields=40)
        params=dict(parts)
        if len(params)!=len(parts):
            raise ValueError()
        signature = params.pop("hash")
        data = "\n".join(f"{k}={params[k]}" for k in sorted(params))
        secret = hmac.digest(b"WebAppData", TOKEN.encode(), "sha256")
        valid = hmac.compare_digest(
            hmac.digest(secret, data.encode(), "sha256").hex(), signature
        )
        if TOKEN and valid and 0 <= time.time() - int(params["auth_date"]) < 86400:
            return str(int(json.loads(params["user"])["id"]))
    except (ValueError, KeyError, TypeError, OverflowError):
        pass
    raise HTTPException(401, "Откройте приложение заново")


def config(db):
    return json.loads(db.execute("SELECT value FROM settings WHERE id=1").fetchone()[0])


def admin(key):
    check(
        ADMIN and secrets.compare_digest(key.encode(), ADMIN.encode()),
        "Неверный ключ",
        403,
    )


class Employee(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    role: str = Field(pattern="^(operator|kitchen|courier)$")


def digest(key):
    return hashlib.sha256(key.encode()).hexdigest()


def authorize(db, key):
    if ADMIN and secrets.compare_digest(key.encode(), ADMIN.encode()):
        return {"role": "owner", "name": "Владелец", "id": 0}
    row = db.execute(
        "SELECT id,name,role FROM employees WHERE digest=? AND active=1", (digest(key),)
    ).fetchone()
    check(ADMIN and row, "Неверный ключ", 403)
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


@app.get("/api/menu")
def menu():
    with connect() as db:
        c = config(db)
        c["items"] = [i for i in c["items"] if not i.get("hidden")]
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
        check(protection.validate_profile(c), "Invalid profile")
        check(set(c) <= set(json.loads(Path("business.json").read_text(encoding="utf8"))) |
              {"country","kind","tagline","about","language","accent","secondary",
               "phonePrefix","logo","cover","revision"}, "Invalid fields")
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
        for i in c["items"]:
            check(set(i) <= {"id","name","price","description","category","hidden","photo"},
                  "Invalid item")
            check(type(i.get("hidden",False)) is bool and type(i.get("photo",1)) is int
                  and 1<=i.get("photo",1)<=30 and len(i["name"])<=80 and len(i["category"])<=60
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


class Order(BaseModel):
    request: str = Field(min_length=8, max_length=80)
    cart: dict[str, int] = Field(min_length=1, max_length=50)
    name: str = Field(min_length=1, max_length=80)
    phone: str = Field(max_length=30)
    delivery: bool
    address: str = Field("", max_length=250)
    comment: str = Field("", max_length=300)
    promo: str = Field("", max_length=40)
    slot: str = Field("",max_length=32)
    card: bool = False
    expected: float | None = Field(None,ge=0,allow_inf_nan=False)


def toppings(c):
    return [(c["extra"], c["surcharge"]), ("Грибы", 2), ("Маслины", 2), ("Руккола", 3)]


def product(c, key):
    match = re.fullmatch(r"([0-9]+)(?:[+]|:(25|30|35):([01]):([0-9]{1,2}):([0-9]{1,3})(?::([01]):([0-9]+))?)?", key)
    check(match, "Некорректный товар")
    code, size, dough, add, remove, crust, second = match.groups()
    item = next((i for i in c["items"] if str(i["id"]) == code), None)
    check(item and not item.get("hidden"), "Позиция недоступна")
    price, name = item["price"], item["name"]
    if item["category"] != "Пицца":
        check(key == code, "Добавка недоступна")
        return name, price
    size = int(size or 30)
    add = int(add or key.endswith("+"))
    remove = int(remove or 0)
    ingredients = [v.strip() for v in item["description"].split(",")][:8]
    check(add < 16 and remove < 2**len(ingredients), "Проверьте состав")
    if second and second != "0":
        other = next((v for v in c["items"] if str(v["id"]) == second), None)
        check(other and other != item and not other.get("hidden") and
              other["category"] == "Пицца" and not remove, "Проверьте половинки")
        price = (price + other["price"] + 1) // 2
        name += " / " + other["name"]
    price += {25: -min(4,price-1),30:0,35:6}[size]
    options = [f"{size} см", "тонкое" if dough=="1" else "классическое"]
    if crust == "1":
        price += 4
        options.append("сырный бортик")
    for j,(title,cost) in enumerate(toppings(c)):
        if add & (1<<j):
            price += cost
            options.append("+ " + title)
    for j,title in enumerate(ingredients):
        if remove & (1<<j):
            options.append("− " + title)
    return name+" ("+", ".join(options)+")",price


def quote(c, o, discount=0):
    lines, amount = [], 0
    for key, q in o.cart.items():
        check(1 <= q <= 50, "Позиция недоступна")
        name, price = product(c, key)
        amount += price * q
        lines.append(f"{name} × {q}")
    check(c["delivery" if o.delivery else "pickup"], "Способ получения недоступен")
    check(
        not o.delivery or amount >= c["minimum"],
        f'Минимум для доставки {c["minimum"]} {c["currency"]}',
    )
    check(
        not o.promo or o.promo.upper() == c["promo"].upper(), "Промокод недействителен"
    )
    fee = c["fee"] if o.delivery and amount < c["free"] else 0
    menu = {i["id"]:i for i in c["items"] if not i.get("hidden")}
    paired = 0
    for a,b,n,m in [(1,6,"Margherita","Limonata"),(2,5,"Diavola","Tiramisù")]:
        if menu.get(a,{}).get("name")==n and menu.get(b,{}).get("name")==m:
            paired += min(o.cart.get(str(a),0),o.cart.get(str(b),0))*(menu[a]["price"]+menu[b]["price"])
    rate = max(discount, c["percent"] if o.promo else 0)
    saved = max(amount*rate, paired*10)
    total = (amount*100-saved)/100 + fee
    check(o.expected is None or total == o.expected, "Цена изменилась. Обновите меню")
    return dict(discount=rate if amount*rate>=paired*10 else 0, savings=saved/100, lines=lines, total=total, fee=fee, currency=c["currency"])


def enqueue(db, target, msg, buttons=None):
    if TOKEN and target and str(target).lstrip("-").isdigit():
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
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            "SELECT id, body FROM orders WHERE owner=? AND request=?", (owner, o.request)
        ).fetchone()
        if row:
            saved = json.loads(row["body"])
            # Ignore computed totals and reviews, compare the submitted fields only.
            check(
                all(saved.get(k) == v for k, v in o.model_dump().items()),
                "Заказ уже принят с другими данными. Проверьте историю заказов.",
                409,
            )
            return row["id"]
        c = config(db)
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
        check(
            c["open"] <= slot.hour < c["close"],
            f'Часы работы {c["open"]}:00–{c["close"]}:00. Выберите предзаказ',
        )
        body = dict(**o.model_dump(), **quote(c, o, rewards(db,owner)["discount"]))
        n = db.execute(
            "INSERT INTO orders(owner,request,body) VALUES(?,?,?)",
            (owner, o.request, json.dumps(body)),
        ).lastrowid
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


def history(owner=None):
    with connect() as db:
        rows = db.execute(
            "SELECT * FROM orders WHERE ? IS NULL OR owner=? ORDER BY id DESC LIMIT 200",
            (owner, owner),
        )
        return [
            dict(
                **json.loads(r["body"]),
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
    fields = ("phone", "name", "total", "currency", "card", "delivery", "fee", "lines", "review")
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
        query = """SELECT o.*, d.employee FROM orders o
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


def change(n, s, owner=None, staff_key=None):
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
def inventory(x_admin: str = Header("")):
    admin(x_admin)
    with connect() as db:
        return pantry.load(db)

@app.post("/api/pantry")
def inventory_update(cmd: dict, x_admin: str = Header("")):
    admin(x_admin)
    with connect() as db:
        db.execute("BEGIN IMMEDIATE")
        return pantry.update(db,cmd,config(db))
