"""Gram-based recipe costing. Prices in currency units per kg."""
from pathlib import Path
from decimal import Decimal, ROUND_HALF_UP
from datetime import date, datetime, timezone
import json
from fastapi import HTTPException

def require(ok):
    if not ok:
        raise HTTPException(400,"Проверьте данные склада")

def load(db):
    return json.loads(db.execute("SELECT data FROM pantry WHERE id=1").fetchone()[0])

def save(db, book):
    book["rev"]+=1
    db.execute("UPDATE pantry SET data=? WHERE id=1",(json.dumps(book,ensure_ascii=False),))

def initialize(db):
    db.executescript("""
    CREATE TABLE IF NOT EXISTS pantry(id INTEGER PRIMARY KEY,data TEXT);
    CREATE TABLE IF NOT EXISTS costing(order_id INTEGER PRIMARY KEY, usage TEXT, cost REAL, posted INTEGER DEFAULT 0);
    """)
    db.execute("BEGIN IMMEDIATE")
    if not db.execute("SELECT 1 FROM pantry WHERE id=1").fetchone():
        book=json.loads(Path("pantry.json").read_text(encoding="utf8"))
        row=db.execute("SELECT value FROM settings WHERE id=1").fetchone()
        if row:
            menu=json.loads(row[0])
            original=json.loads(Path("business.json").read_text(encoding="utf8"))
            by_id={i["id"]:i for i in original["items"]}
            valid={str(i["id"]) for i in menu["items"] if all(
                i[k]==by_id.get(i["id"],{}).get(k) for k in ("name","category","description"))}
            book["recipes"]={k:v for k,v in book["recipes"].items() if k in valid}
        db.execute("INSERT INTO pantry VALUES(1,?)",(json.dumps(book),))

def estimate(book,menu,cart):
    usage={}
    for key,qty in cart.items():
        code,*args=key.rstrip("+").split(":")
        item=next((i for i in menu["items"] if str(i["id"])==code),None)
        if not item or not book["recipes"].get(code):
            return None, None
        size,thin,add,remove=map(int,args[:4]) if args else (30,0,int(key.endswith("+")),0)
        scale={25:70,30:100,35:135}[size]
        omitted={v.strip().capitalize() for j,v in enumerate(item["description"].split(",")) if remove & (1<<j)}
        def use(name,grams):
            usage[name]=usage.get(name,0)+qty*((grams*scale+50)//100)
        recipe = book["recipes"][code]
        if len(args) == 6:
            crust, second = args[4:]
            if second != "0":
                other = book["recipes"].get(second)
                if not other:
                    return None, None
                recipe = {k:(recipe.get(k,0)+other.get(k,0)+1)//2 for k in recipe.keys() | other.keys()}
            if crust == "1":
                if "Моцарелла" not in book["stock"]:
                    return None, None
                use("Моцарелла",60)
        for name,g in recipe.items():
            if name in omitted:
                continue
            use(name,(g*80+50)//100 if thin and name=="Тесто" else g)
        for j,(name,g) in enumerate([(menu["extra"].strip().capitalize(),40),("Грибы",35),("Маслины",25),("Руккола",15)]):
            if add & (1<<j):
                if name not in book["stock"]:
                    return None,None
                use(name,g)
    total=sum(Decimal(str(book["stock"][k]["price"]))*g for k,g in usage.items())
    return usage,float((total/1000).quantize(Decimal(".01"),rounding=ROUND_HALF_UP))

def reserve(db,n,menu,cart):
    usage,cost=estimate(load(db),menu,cart)
    db.execute("INSERT INTO costing(order_id,usage,cost) VALUES(?,?,?)",(n,json.dumps(usage),cost))

def post(db,n):
    row=db.execute("SELECT usage FROM costing WHERE order_id=? AND posted=0",(n,)).fetchone()
    if not row:
        return
    book=load(db)
    usage=json.loads(row[0])
    if usage:
        for name,grams in usage.items():
            book["stock"][name]["qty"]-=grams
        book["moves"].append(dict(at=datetime.now(timezone.utc).isoformat(),label=f"Заказ №{n}",delta={k:-g for k,g in usage.items()}))
        book["moves"]=book["moves"][-100:]
        save(db,book)
    db.execute("UPDATE costing SET posted=1 WHERE order_id=?",(n,))

def update(db,cmd,menu):
    book=load(db)
    if cmd.get("rev")!=book["rev"]:
        raise HTTPException(409,"Данные изменились. Закройте окно и обновите склад")
    action=cmd.get("action")
    def integer(v,minimum=0):
        require(type(v) is int and minimum<=v<=10000000)
        return v
    def money(v):
        require(type(v) in (int,float) and 0<v<=10000000 and round(v,2)==v)
        return v
    def title(v):
        require(isinstance(v,str) and 0<len(v.strip())<=80 and v.strip() not in ('__proto__','constructor','prototype'))
        return v.strip()
    if action=="stock":
        name=title(cmd.get("name"))
        old=book["stock"].get(name,{"qty":0})
        delta=integer(cmd.get("delta"),-10000000)
        book["stock"][name]=dict(qty=old["qty"]+delta,low=integer(cmd.get("low")),price=money(cmd.get("price")))
        book["moves"].append(dict(at=datetime.now(timezone.utc).isoformat(),label=title(cmd.get("reason")),delta={name:delta}))
        book["moves"]=book["moves"][-100:]
    elif action=="recipe":
        code=str(cmd.get("code"))
        require(any(str(i["id"])==code for i in menu["items"]))
        recipe=cmd.get("recipe")
        require(isinstance(recipe,dict) and 0<len(recipe)<=100)
        for name,g in recipe.items():
            require(name in book["stock"])
            integer(g,1)
        book["recipes"][code]=recipe
    elif action=="expense":
        try:
            day=date.fromisoformat(cmd.get("date","")).isoformat()
        except (ValueError,TypeError):
            raise HTTPException(400,"Проверьте дату")
        book["expenses"].append(dict(date=day,label=title(cmd.get("label")),amount=money(cmd.get("amount")),currency=menu["currency"]))
    elif action=="void":
        idx=integer(cmd.get("index"))
        require(idx<len(book["expenses"]))
        book["expenses"][idx]["void"]=True
    else:
        raise HTTPException(400,"Неизвестная операция")
    save(db,book)
    return book


def remaining(db):
    """Subtract active reservations from a disposable copy of on-hand stock."""
    book = load(db)
    for row in db.execute("""
        SELECT usage FROM costing JOIN orders ON orders.id = costing.order_id
        WHERE posted = 0 AND orders.status < 5
    """):
        for name, grams in (json.loads(row[0]) or {}).items():
            book["stock"][name]["qty"] -= grams
    return book


def sufficient(book, menu, cart):
    usage, _ = estimate(book, menu, cart)
    return usage is not None and all(
        book["stock"][name]["qty"] >= grams for name, grams in usage.items()
    )
