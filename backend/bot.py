"""One long-polling worker per bot. Shares SQLite with the HTTP process."""

import json, os, secrets, time, logging
import httpx, re
from pathlib import Path
from fastapi import HTTPException
from pydantic import ValidationError
from . import server as api
from . import pricing
from .operations import MAX_ATTEMPTS, readiness, secret

TOKEN = secret("BOT_TOKEN")
# HTTP client logs can include request URLs. Bot API URLs contain the token.
for logger in ("httpx", "httpcore"):
    logging.getLogger(logger).setLevel(logging.WARNING)
updates = api.protection.Window()
URL = os.getenv("APP_URL", "")
HOME = [("Меню", "menu"), ("Корзина", "cart"), ("Мои заказы", "history")]


LANGS = {"ru":"Русский","en":"English","uk":"Українська","it":"Italiano","ka":"ქართული"}
WORDS = json.loads(Path(__file__).with_name("bot_locale.json").read_text(encoding="utf8"))


def translate(text, lang):
    if lang not in LANGS or lang == "ru":
        return text
    index = list(LANGS).index(lang)-1
    def line(value):
        if value in WORDS:
            return WORDS[value][index]
        if value.startswith(("Итого ", "Спасибо! №", "Отменить №", "Заказ №", "Часы работы ", "Минимум для доставки ")):
            for term in ("Итого", "Спасибо!", "Отменить", "Заказ", "получен", "Часы работы", "Выберите предзаказ", "Минимум для доставки"):
                value = re.sub(r"(?<!\w)"+re.escape(term)+r"(?!\w)", WORDS[term][index], value)
        return " · ".join(WORDS[part][index] if part in WORDS else part for part in value.split(" · "))
    return "\n".join(line(v) for v in text.split("\n"))


class TelegramError(RuntimeError):
    def __init__(self, retry_after=0):
        super().__init__("Telegram request failed")
        self.retry_after = retry_after


def telegram(method, **data):
    # The transport exception can contain the full URL. Never propagate it.
    delay = 0
    try:
        response = httpx.post(
            f"https://api.telegram.org/bot{TOKEN}/{method}", json=data, timeout=15,
            follow_redirects=False, trust_env=False
        )
        payload = response.json()
        if response.is_success and payload.get("ok") is True:
            return payload["result"]
        if response.status_code == 429:
            delay = max(0, min(86400, int(payload["parameters"]["retry_after"])))
    except (httpx.HTTPError, ValueError, TypeError, KeyError, AttributeError, OverflowError):
        pass
    raise TelegramError(delay)


def send(target, msg, buttons=None):
    with api.connect() as db:
        row = db.execute("SELECT data FROM sessions WHERE id=?", (str(target),)).fetchone()
    lang = json.loads(row[0]).get("lang","ru") if row else "ru"
    rows = [[dict(text=t if k.startswith(("add:","del:")) else translate(t,lang), callback_data=k)] for t,k in buttons or []]
    if buttons and ("Меню","menu") in buttons:
        rows.append([dict(text="🌐 Language",callback_data="language")])
    if str(target) != api.CHAT or not msg.startswith("#"):
        msg = translate(msg,lang)
    if URL and buttons == HOME:
        rows.insert(0, [dict(text=translate("Открыть магазин",lang), web_app={"url": URL})])
    telegram(
        "sendMessage",
        chat_id=target,
        text=msg[:4096],
        reply_markup={"inline_keyboard": rows},
    )


def flow(user, state, action, text, name):
    if action == "language" or text == "/language":
        return "🌐 Language", [(v,"lang:"+k) for k,v in LANGS.items()]
    if action.startswith("lang:") and action[5:] in LANGS:
        state["lang"] = action[5:]
        return "Выберите действие", HOME
    c = api.menu()
    cart = state.setdefault("cart", {})
    step = state.get("step")
    if action.startswith("s:"):
        api.check(re.fullmatch(r"s:[1-9][0-9]{0,17}:[0-6]",action), "Недостаточно прав")
        _, n, s = action.split(":")
        if user == api.CHAT:
            api.change(int(n), int(s), telegram_actor=user)
        else:
            api.change(int(n), int(s), owner=user)
        return "Статус обновлён", HOME
    if text == "/id":
        return user, HOME
    if action == "history":
        rows = api.history(user)[:8]
        return (
            "\n".join(
                f'№{r["id"]} · {api.statuses[r["status"]]} · {r["total"]} {r["currency"]}'
                for r in rows
            )
            or "Заказов пока нет",
            [
                (f'Отменить №{r["id"]}', f's:{r["id"]}:6')
                for r in rows
                if not r["status"]
            ]
            + HOME,
        )
    if c.get("intakeNotice"):
        return c["intakeNotice"], HOME
    if text == "/start" or action == "menu":
        state["step"] = ""
        if not c["items"]:
            return "Нет доступных блюд", HOME
        items = [
            (f'{i["name"]} · {i["price"]} {c["currency"]}', ("build:"+str(i["id"])+":30:0:0:0" if i["category"]=="Пицца" else f'add:{i["id"]}'))
            for i in c["items"]
            if not i.get("hidden")
        ]
        welcome = f'{c["name"]} · {c["city"]}\n{c["address"]}\n{api.venue.hours_label(c)}\nВыберите товар для добавления'
        return welcome, items + HOME[1:] if action else HOME
    if action.startswith("build:"):
        code = action.split(":",1)[1]
        title, price = pricing.product(c,code)
        parts = code.split(":")
        api.check(len(parts)==5,"Проверьте состав")
        item = next(i for i in c["items"] if str(i["id"])==parts[0])
        def option(field, value, title):
            updated = parts.copy()
            selected = int(parts[field]) == value
            if field in (3,4):
                selected = int(parts[field]) & value
                value ^= int(parts[field])
            updated[field] = str(value)
            return ("✓ " if selected else "")+title, "build:"+":".join(updated)
        lang = state.get("lang","ru")
        buttons = [option(1,v,f"{v} "+translate("см",lang)) for v in (25,30,35)]
        buttons.extend(option(2,v,translate(t,lang)) for v,t in enumerate(("Классическое","Тонкое")))
        for j,(t,cost) in enumerate(pricing.toppings(c)):
            buttons.append(option(3,1<<j,f"+ {translate(t,lang)} · {cost} {c['currency']}"))
        for j,t in enumerate(item["description"].split(",")[:8]):
            label, callback = option(4, 1 << j, "− " + translate(t.strip().capitalize(), lang))
            amount = abs(price - pricing.product(c, callback.split(":", 1)[1])[1])
            buttons.append((label + (f" · −{amount} {c['currency']}" if amount else ""), callback))
        return f"{title} · {price} {c['currency']}", buttons+[("В корзину","add:"+code)]+HOME
    if action.startswith(("add:", "del:")):
        k = action.split(":",1)[1]
        if action.startswith("add:") and k.endswith(":30:0:0:0"):
            k = k.split(":")[0]
        if action.startswith("add:"):
            pricing.product(c,k)
            api.check(k in cart or len(cart)<30, "Проверьте состав")
        cart[k] = min(50, cart.get(k, 0) + (1 if action.startswith("add") else -1))
        if cart[k] <= 0:
            del cart[k]
        action = "cart"
    if action == "clear":
        lang = state.get("lang","ru")
        state.clear()
        state["lang"] = lang
        return "Корзина очищена", HOME
    if action == "cart":
        state["step"] = ""
        rows = []
        for code in list(cart):
            try:
                title, price = pricing.product(c,code)
            except HTTPException:
                del cart[code]
                continue
            rows.append((code,title,price))
        buttons = [(f"− {j+1} · " + title[:38], "del:"+code) for j,(code,title,price) in enumerate(rows)]
        buttons.extend(
            (label, k)
            for k, label in [("delivery", "Доставка"), ("pickup", "Самовывоз")]
            if c[k]
        )
        lines = [f'{j+1}. {title} × {cart[k]} · {cart[k]*price} {c["currency"]}' for j,(k,title,price) in enumerate(rows)]
        return (
            ("\n".join(lines), buttons + [("Очистить", "clear")] + HOME)
            if cart
            else ("Корзина пуста", HOME)
        )
    if action in ("pickup", "delivery") and cart:
        state.pop("expected", None)
        state.pop("menuRevision", None)
        state.update(
            request=secrets.token_hex(12),
            name=name,
            delivery=action == "delivery",
            address="",
            step="phone",
        )
        return "Ваш телефон с кодом страны", HOME
    if not action and step == "phone":
        phone = text.replace(" ", "")
        if not api.re.fullmatch(r"\+?\d{7,15}", phone):
            return "Введите номер без пробелов", HOME
        state["phone"] = phone
        if state["delivery"]:
            state["step"] = "address"
            return "Укажите адрес доставки", HOME
        step = "payment"
    elif not action and step == "address" and text.strip():
        state["address"] = text
        step = "payment"
    if step == "payment" and action in ("cash", "card"):
        state["card"] = action == "card"
        order = pricing.Order(**state)
        with api.connect() as db:
            q = pricing.quote(c, order, api.rewards(db,user)["discount"])
        state.update(expected=q["total"], menuRevision=c.get("revision", 0), step="confirm")
        return (
            "\n".join(
                q["lines"]
                + [
                    state["address"] or "Самовывоз",
                    f'Итого {q["total"]} {q["currency"]}',
                ]
            ),
            [("Подтвердить", "ok:" + state["request"])] + HOME,
        )
    if step == "payment":
        state["step"] = step
        return "Оплата при получении", [("Наличные", "cash"), ("Карта", "card")] + HOME
    if step == "confirm" and action == "ok:" + state["request"]:
        n = api.place(user, pricing.Order(**state))
        lang = state.get("lang","ru")
        state.clear()
        state["lang"] = lang
        return f"Спасибо! №{n}", HOME
    return "Выберите действие", HOME


def handle(update):
    cb = update.get("callback_query", {})
    msg = cb.get("message") or update.get("message", {})
    if msg.get("chat", {}).get("type") != "private":
        return
    sender = cb.get("from") or msg["from"]
    if sender.get("is_bot") or msg["chat"].get("id") != sender.get("id"):
        return
    user = str(sender["id"])
    if not updates.allowed(user, 90):
        return
    if cb:
        telegram("answerCallbackQuery", callback_query_id=cb["id"])
    with api.connect() as db:
        row = db.execute("SELECT data FROM sessions WHERE id=?", (user,)).fetchone()
        state = json.loads(row[0]) if row else {}
        language = (sender.get("language_code") or api.config(db).get("language","ru")).split("-")[0]
        state.setdefault("lang",language if language in LANGS else "ru")
        try:
            result = flow(
                user,
                state,
                cb.get("data", ""),
                "" if cb else msg.get("text", ""),
                sender["first_name"],
            )
        except HTTPException as e:
            result = e.detail, HOME
        except (ValidationError, ValueError, IndexError):
            result = "Проверьте данные и повторите оформление", HOME
        db.execute(
            "INSERT OR REPLACE INTO sessions VALUES(?,?)", (user, json.dumps(state))
        )
    send(user, *result)




def flush():
    # Preserve status order per chat without holding a write lock during HTTP.
    with api.connect() as db:
        rows = db.execute("""
            SELECT * FROM outbox AS q
            WHERE attempts < ? AND retry_at <= ?
              AND NOT EXISTS (
                SELECT 1 FROM outbox AS prev
                WHERE prev.target=q.target AND prev.id<q.id AND prev.attempts < ?
              )
            ORDER BY retry_at, id LIMIT 25
        """, (MAX_ATTEMPTS, int(time.time()), MAX_ATTEMPTS)).fetchall()
        for r in rows:
            try:
                send(r["target"], r["message"], json.loads(r["buttons"]))
            except (TelegramError, httpx.HTTPError, ValueError, KeyError) as exc:
                attempts = r["attempts"] + 1
                delay = min(3600, 30 * 2 ** (attempts - 1))
                if isinstance(exc, TelegramError):
                    delay = max(delay, exc.retry_after)
                db.execute("UPDATE outbox SET attempts=?, retry_at=? WHERE id=?",
                           (attempts, int(time.time()) + delay, r["id"]))
                print("Notification", r["id"], "attempt", attempts, type(exc).__name__)
            else:
                db.execute("DELETE FROM outbox WHERE id=?", (r["id"],))
            db.commit()


def verify_bot():
    if not api.BOT_ID or not re.fullmatch(re.escape(api.BOT_ID)+r":[A-Za-z0-9_-]{24,128}", TOKEN):
        raise RuntimeError("Check BOT_ID and BOT_TOKEN")
    if URL and "APP_URL" in readiness(os.environ):
        raise RuntimeError("APP_URL must be a private deployment HTTPS URL")
    account = telegram("getMe")
    if not account.get("is_bot") or str(account.get("id")) != api.BOT_ID:
        raise RuntimeError("Unexpected Telegram bot account")
    if telegram("getWebhookInfo").get("url") != "":
        raise RuntimeError("Polling requires a bot without a webhook")
    if api.CHAT:
        target = telegram("getChat", chat_id=api.CHAT)
        if target.get("type") != "private" or str(target.get("id")) != api.CHAT:
            raise RuntimeError("Check ADMIN_CHAT")


if __name__ == "__main__":
    try:
        verify_bot()
    except Exception as exc:
        raise SystemExit("Telegram startup check failed: " + type(exc).__name__) from None
    offset = 0
    while True:
        try:
            flush()
            for event in telegram("getUpdates", offset=offset, timeout=3):
                offset = event["update_id"] + 1
                handle(event)
        except Exception as exc:
            print("Worker retry", type(exc).__name__, flush=True)
            time.sleep(3)
