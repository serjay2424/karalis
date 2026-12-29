"""Local opening hours, 90-minute table reservations and private vouchers."""
import re
import secrets
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo
from .validation import check


def initialize(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS bookings(
        id INTEGER PRIMARY KEY, owner TEXT, slot TEXT, guests INTEGER,
        seat INTEGER, name TEXT, phone TEXT, cancelled INTEGER DEFAULT 0);
    CREATE INDEX IF NOT EXISTS booking_time ON bookings(slot, cancelled);
    CREATE TABLE IF NOT EXISTS vouchers(
        code TEXT PRIMARY KEY, phone TEXT, rate INTEGER, balance INTEGER,
        currency TEXT, disabled INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS redemptions(
        purchase INTEGER PRIMARY KEY, code TEXT, cents INTEGER);
    """)


def validate(c):
    schedule = c.get("hours", {})
    check(isinstance(schedule, dict) and len(schedule) <= 107, "Проверьте график")
    for key, span in schedule.items():
        if not re.fullmatch("[0-6]", key):
            check(date.fromisoformat(key).isoformat() == key, "Проверьте дату")
        check(isinstance(span, list) and (not span or (
            len(span) == 2 and all(type(n) is int for n in span)
            and 0 <= span[0] < span[1] <= 24)), "Проверьте часы")


def hours(c, day):
    rules = c.get("hours", {})
    return rules.get(day.isoformat(), rules.get(str(day.weekday()), [c["open"], c["close"]]))


def hours_label(c):
    span = hours(c, datetime.now(ZoneInfo(c["timezone"])).date())
    return f"{span[0]}:00–{span[1]}:00" if span else "Выходной"


def check_time(c, slot, duration=0):
    span = hours(c, slot.date())
    check(span, "Выходной. Выберите другую дату")
    minute = slot.hour * 60 + slot.minute
    check(span[0]*60 <= minute < span[1]*60 and minute + duration <= span[1]*60,
          f"Часы работы {span[0]}:00–{span[1]}:00. Выберите предзаказ")


def contact(phone):
    check(isinstance(phone, str) and re.fullmatch(r"[+]?\d{7,15}", phone), "Проверьте телефон")
    return phone.lstrip("+")


def book(db, c, owner, data):
    now = datetime.now(ZoneInfo(c["timezone"])).replace(tzinfo=None)
    try:
        slot = datetime.strptime(data.get("slot"), "%Y-%m-%dT%H:%M")
    except (TypeError, ValueError):
        check(False, "Проверьте дату")
    check(now < slot <= now + timedelta(days=30), "Выберите время в ближайшие 30 дней")
    check_time(c, slot, 90)
    name, phone, guests = (data.get(k) for k in ("name", "phone", "guests"))
    check(isinstance(name, str) and 0 < len(name.strip()) <= 80 and
          type(guests) is int and 1 <= guests <= 6, "Проверьте бронь")
    phone = contact(phone)
    period = timedelta(minutes=90)
    rows = db.execute("SELECT owner,seat,phone FROM bookings WHERE cancelled=0 AND slot>? AND slot<?",
                      ((slot-period).isoformat(timespec="minutes"), (slot+period).isoformat(timespec="minutes"))).fetchall()
    check(all(r["owner"] != owner and r["phone"].lstrip("+") != phone for r in rows), "У вас уже есть бронь на это время")
    free = set(range(1, 13)) - {r["seat"] for r in rows}
    check(free, "Нет свободных столиков")
    return db.execute("INSERT INTO bookings(owner,slot,guests,seat,name,phone) VALUES(?,?,?,?,?,?)",
                      (owner, slot.isoformat(timespec="minutes"), guests, min(free), name.strip(), phone)).lastrowid


def issue(db, c, data):
    amount, kind = data.get("amount"), data.get("kind")
    check(type(amount) is int and kind in ("gift", "personal") and
          1 <= amount <= (100 if kind == "personal" else 100000), "Проверьте номинал")
    phone = contact(data.get("phone")) if kind == "personal" else ""
    code = "K-" + secrets.token_hex(10).upper()
    db.execute("INSERT INTO vouchers(code,phone,rate,balance,currency) VALUES(?,?,?,?,?)",
               (code, phone, amount if phone else 0, 0 if phone else amount*100, c["currency"]))
    return code


def voucher(db, c, code, phone):
    row = db.execute("SELECT * FROM vouchers WHERE code=? AND disabled=0 AND currency=?",
                     (code.upper(), c["currency"])).fetchone()
    check(row and (row["balance"] or (row["rate"] and row["phone"] == contact(phone))),
          "Проверьте промокод")
    return dict(rate=row["rate"], balance=row["balance"])


def redeem(db, n, code, cents):
    db.execute("INSERT INTO redemptions VALUES(?,?,?)", (n, code, cents))
    db.execute("UPDATE vouchers SET balance=balance-?, disabled=(rate>0) WHERE code=?", (cents, code))


def restore(db, n):
    row = db.execute("SELECT code,cents FROM redemptions WHERE purchase=?", (n,)).fetchone()
    if row:
        db.execute("UPDATE vouchers SET balance=balance+?, disabled=CASE WHEN disabled=2 THEN 2 ELSE 0 END WHERE code=?",
                   (row["cents"], row["code"]))
