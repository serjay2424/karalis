"""Order inputs and pricing shared by HTTP checkout and Telegram."""

import re

from pydantic import BaseModel, Field, StrictInt

from .validation import check


class Order(BaseModel):
    request: str = Field(min_length=8, max_length=80)
    cart: dict[str, StrictInt] = Field(min_length=1, max_length=50)
    name: str = Field(min_length=1, max_length=80)
    phone: str = Field(max_length=30)
    delivery: bool = Field(strict=True)
    address: str = Field("", max_length=250)
    comment: str = Field("", max_length=300)
    promo: str = Field("", max_length=40)
    slot: str = Field("",max_length=32)
    card: bool = Field(False, strict=True)
    menuRevision: int | None = Field(None, ge=0)
    expected: float | None = Field(None,ge=0,allow_inf_nan=False)


def toppings(c):
    return [(c["extra"], c["surcharge"]), ("Грибы", 2), ("Маслины", 2), ("Руккола", 3)]


def removal_credit(c, item, size, mask, base):
    """Apply per-ingredient credits before toppings. Keep at least 60% of the sized base."""
    if not mask or not c.get("removalDiscounts", True):
        return 0
    rates = item.get("removalCredits", {})
    scale = {25: 70, 30: 100, 35: 135}[size]
    names = [part.strip() for part in item["description"].split(",")[:8]]
    credit = sum((rates.get(name, 0) * scale + 50) // 100
                 for j, name in enumerate(names) if mask & (1 << j) and names.index(name) == j)
    return min(credit, base * 40 // 100)


def product(c, key):
    match = re.fullmatch(r"([0-9]+)(?:[+]|:(25|30|35):([01]):([0-9]{1,2}):([0-9]{1,3})(?::([01]):([0-9]+))?)?", key)
    check(match and len(key)<=80, "Некорректный товар")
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
    price -= removal_credit(c, item, size, remove, price)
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


def quote(c, o, discount=0, special=None):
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
        special or not o.promo or o.promo.upper() == c["promo"].upper(), "Промокод недействителен"
    )
    fee = c["fee"] if o.delivery and amount < c["free"] else 0
    menu = {i["id"]:i for i in c["items"] if not i.get("hidden")}
    paired = 0
    for a,b,n,m in [(1,6,"Margherita","Limonata"),(2,5,"Diavola","Tiramisù")]:
        if menu.get(a,{}).get("name")==n and menu.get(b,{}).get("name")==m:
            paired += min(o.cart.get(str(a),0),o.cart.get(str(b),0))*(menu[a]["price"]+menu[b]["price"])
    rate = max(discount, special["rate"] if special else c["percent"] if o.promo else 0)
    saved = max(amount*rate, paired*10)
    due = (amount + fee)*100 - saved
    gift = min(due, special["balance"]) if special else 0
    if special and special["rate"]:
        check(special["rate"] > discount and amount*special["rate"] > paired*10,
              "Уже действует более выгодная скидка")
    total = (due - gift)/100
    check(o.expected is None or total == o.expected, "Цена изменилась. Обновите меню")
    return dict(giftCents=gift, discount=rate if amount*rate>=paired*10 else 0, savings=saved/100, lines=lines, total=total, fee=fee, currency=c["currency"])
