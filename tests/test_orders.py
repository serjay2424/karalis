import os, tempfile, unittest
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from fastapi.testclient import TestClient

import secrets
TEST_ADMIN = secrets.token_hex(32)
tmp = tempfile.TemporaryDirectory()
os.environ.update(
    ADMIN_KEY_FILE="", ADMIN_TOTP_FILE="", ADMIN_TOTP="", REQUIRE_OWNER_OTP="0",
    BOT_TOKEN="", BOT_TOKEN_FILE="", APP_URL="", FORWARDED_ALLOW_IPS="",
    DB=tmp.name + "/test.db", ADMIN_KEY=TEST_ADMIN, BOT_ID="23456", ADMIN_CHAT="999"
)
from backend import server, bot, pricing

client = TestClient(server.app)
user = {"X-Key": "a" * 32}
admin = {"X-Admin": TEST_ADMIN}
slot = (datetime.now(ZoneInfo("Asia/Tbilisi")) + timedelta(days=1)).strftime(
    "%Y-%m-%dT12:00"
)
data = dict(
    name="Test",
    phone="123456789",
    delivery=True,
    address="Test",
    request="test-123",
    cart={"1": 1},
    promo="karalis10",
    slot=slot,
    expected=24.8,
)


class Tests(unittest.TestCase):
    def setUp(self):
        self.headers = {"X-Key": secrets.token_hex(16)}

    def post(self, **extra):
        return client.post("/api/orders", headers=self.headers, json={**data, **extra})

    def test_conflicting_retry(self):
        request = "retry-after-timeout"
        original = self.post(request=request).json()
        for change in (dict(address="New address"), dict(cart={"1": 2}), dict(card=True)):
            response = self.post(request=request, **change)
            self.assertEqual(response.status_code, 409)
        self.assertEqual(self.post(request=request).json(), original)

    def test_concurrent_retry(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        gate = Barrier(2)
        def submit():
            gate.wait(timeout=5)
            return server.place("retry-user", pricing.Order(**data))
        with ThreadPoolExecutor(max_workers=2) as pool:
            jobs = [pool.submit(submit) for _ in range(2)]
            ids = [job.result(timeout=15) for job in jobs]
        self.assertEqual(ids[0], ids[1])
        self.assertEqual(len(server.history("retry-user")), 1)
        with server.connect() as db:
            count = db.execute("SELECT COUNT(*) FROM outbox WHERE message LIKE ?",
                               (f"#{ids[0]} · %",)).fetchone()[0]
            self.assertEqual(count, 1)

    def test_connection_closed_after_rollback(self):
        import sqlite3
        with self.assertRaises(RuntimeError):
            with server.connect() as db:
                db.execute("INSERT INTO sessions VALUES('rollback-test','{}')")
                raise RuntimeError()
        with self.assertRaises(sqlite3.ProgrammingError):
            db.execute("SELECT 1")
        with server.connect() as fresh:
            self.assertIsNone(fresh.execute("SELECT 1 FROM sessions WHERE id='rollback-test'").fetchone())

    def test_pickup_drops_previous_address(self):
        result = self.post(request="pickup-private", delivery=False, expected=19.8)
        self.assertEqual(result.status_code, 200)
        row = next(o for o in client.get("/api/orders", headers=self.headers).json()
                   if o["id"] == result.json())
        self.assertEqual(row["address"], "")

    def test_stale_menu_and_accepted_retry(self):
        from unittest.mock import patch
        original = server.menu()
        with patch.object(server, "config", return_value={**original, "revision": 9}):
            self.assertEqual(self.post(request="menu-change", menuRevision=8).status_code, 412)
            created = self.post(request="menu-change", menuRevision=9)
            self.assertEqual(created.status_code, 200)
        with patch.object(server, "config", return_value={**original, "revision": 10}):
            retry = self.post(request="menu-change", menuRevision=9)
            self.assertEqual(retry.json(), created.json())

    def test_bot_combo_and_revised_checkout(self):
        state = {}
        def run(action="", text=""):
            return bot.flow("combo-user", state, action, text, "Test")
        _, buttons = run("build:1:30:0:0:0")
        run(dict(buttons)["В корзину"])
        run("add:6")
        run("pickup")
        run(text="123456789")
        run("cash")
        self.assertEqual(state["expected"], 27)
        run("cart")
        run("add:2")
        run("pickup")
        run(text="123456789")
        run("cash")
        self.assertEqual(state["expected"], 52)

    def test_duplicate(self):
        n = self.post().json()
        self.assertIsInstance(n, int)
        self.assertEqual(n, self.post().json())
        self.assertEqual(
            client.get("/api/orders", headers={"X-Key": "b" * 32}).json(), []
        )
        for s in (1, 2, 3, 4, 5):
            self.assertEqual(
                client.post(f"/api/orders/{n}/{s}", headers=admin).status_code, 200
            )
        self.assertEqual(
            client.post(f"/api/orders/{n}/6", headers=self.headers).status_code, 403
        )

    def test_invalid(self):
        for change in [
            dict(expected=1),
            dict(phone="x"),
            dict(cart={"1": -1}),
            dict(promo="x"),
            dict(slot="2000-01-01T12:00"),
            dict(cart={"5": 1}),
            dict(address=""),
        ]:
            self.assertEqual(
                self.post(request="invalid-test", **change).status_code, 400
            )

    def test_auth(self):
        self.assertEqual(
            client.get("/api/orders", headers={"X-Init": "bad"}).status_code, 401
        )
        self.assertEqual(client.put("/api/menu", json={}).status_code, 403)

    def test_bot(self):
        from unittest.mock import patch

        original = server.menu()
        with patch.object(
            server, "config", return_value={**original, "open": 0, "close": 24}
        ):
            state = {}

            def run(a="", t=""):
                return bot.flow("123", state, a, t, "Test")

            run(t="/start")
            run("menu")
            run("add:2")
            run("pickup")
            run(t="123456789")
            _, buttons = run("cash")
            run(buttons[0][1])
            run(buttons[0][1])
            self.assertEqual(len(server.history("123")), 1)
            self.assertEqual(server.history("123")[0]["total"], 25)


class ReturningCustomer(unittest.TestCase):
    def test_loyalty(self):
        owner = {"X-Key":"c"*32}
        for j in range(3):
            n = client.post("/api/orders",headers=owner,json={**data,"request":f"purchase{j}"}).json()
            for s in range(1,6):
                self.assertEqual(client.post(f"/api/orders/{n}/{s}",headers=admin).status_code,200)
        self.assertEqual(client.get("/api/rewards",headers=owner).json()["discount"],5)
        for promo,total in [("",25.9),("karalis10",24.8)]:
            response = client.post("/api/orders",headers=owner,json={**data,"promo":promo,"request":"discount"+promo,"expected":total})
            self.assertEqual(response.status_code,200)

    def test_review(self):
        n=client.post("/api/orders",headers=user,json={**data,"request":"feedback1"}).json()
        url=f"/api/orders/{n}/feedback/new"
        def submit(headers=user,rating=5):
            return client.post(url,headers=headers,json={"rating":rating,"text":"Спасибо"}).status_code
        self.assertEqual(submit(),403)
        for s in range(1,6):
            client.post(f"/api/orders/{n}/{s}",headers=admin)
        self.assertEqual(submit({"X-Key":"b"*32}),403)
        self.assertEqual(submit(rating=6),422)
        self.assertEqual(submit(),200)
        self.assertEqual(submit(),409)


class Team(unittest.TestCase):
    def test_access(self):
        def hire(role):
            response = client.post("/api/team", headers=admin, json={"name":"Leo","role":role})
            data = response.json()
            return {"X-Admin":data["key"]}, data["id"]
        chef, employee_id = hire("kitchen")
        operator, _ = hire("operator")
        n = client.post("/api/orders",headers=user,json={**data,"request":"team-test"}).json()
        def move(key,s):
            return client.post(f"/api/orders/{n}/{s}",headers=key).status_code
        self.assertEqual(move(chef,1),403)
        self.assertEqual(move(operator,1),200)
        kitchen = client.get("/api/orders",headers=chef).json()
        record = next(r for r in kitchen if r["id"]==n)
        self.assertTrue(record["stageAt"])
        self.assertTrue(record["delivery"])
        self.assertFalse(set(record) & {"phone","name","address","total"})
        self.assertEqual(client.get("/api/team",headers=operator).status_code,403)
        self.assertEqual(client.put("/api/menu",headers=operator,json={}).status_code,403)
        self.assertEqual(move(chef,6),403)
        self.assertEqual(move(chef,2),200)
        client.delete(f"/api/team/{employee_id}",headers=admin)
        self.assertEqual(move(chef,3),403)
        self.assertEqual(client.get("/api/orders",headers=chef).status_code,403)
        self.assertEqual(move(operator,3),200)
        self.assertEqual(client.get("/api/log",headers=admin).json()[0]["order_id"],n)


class BotLanguage(unittest.TestCase):
    def test_languages(self):
        from unittest.mock import patch
        state = {}
        for lang in bot.LANGS:
            bot.flow("42",state,"lang:"+lang,"","Demo")
            bot.flow("42",state,"clear","","Demo")
            self.assertEqual(state["lang"],lang)
            self.assertTrue(bot.translate("Итого 20 ₾",lang).endswith("20 ₾"))
        with patch.object(bot,"telegram") as transport:
            message = {"chat":{"type":"private","id":42},"from":{"id":42,"language_code":"it","first_name":"Demo"},"text":"/start"}
            bot.handle({"message":message})
            self.assertIn("Scegli un prodotto",transport.call_args.kwargs["text"])
            self.assertEqual(transport.call_args.kwargs["reply_markup"]["inline_keyboard"][1][0]["text"],"Carrello")
        self.assertEqual(bot.translate("№7 · В пути","en"),"№7 · On the way")
        self.assertEqual(bot.translate("Заказ №7 получен","en"),"Order №7 received")


class Pizza(unittest.TestCase):
    def test_variants(self):
        c=server.menu()
        name,price=pricing.product(c,"1:35:1:3:4")
        self.assertEqual(price,33)
        self.assertIn("− свежий базилик",name)
        self.assertEqual(pricing.product(c,"1+")[1],25)
        for key in ("1:35:0:16:0","1:25:1:0:8","5:30:0:1:0","1:45:0:0:0"):
            with self.assertRaises(server.HTTPException):
                pricing.product(c,key)

    def test_ingredient_credits(self):
        menu = server.menu()
        key = "31:30:0:0:5"
        self.assertEqual(pricing.product(menu, key)[1], 40)
        self.assertEqual(pricing.product(menu, "31:25:0:0:5")[1], 39)
        self.assertEqual(pricing.product(menu, "31:35:0:0:5")[1], 43)
        self.assertEqual(pricing.product(menu, "31:30:0:0:224")[1], 49)
        self.assertEqual(pricing.product({**menu, "removalDiscounts":False}, key)[1], 49)
        dish = next(i for i in menu["items"] if i["id"] == 31)
        dish["removalCredits"]["мидии"] = 1000
        self.assertEqual(pricing.product(menu, "31:30:0:1:5:1:0")[1], 37)
        title, _ = bot.flow("222", {}, "build:"+key, "", "Test")
        self.assertIn("40", title)
        order = dict(cart={key:2}, delivery=False, request="credit-test")
        headers = {"X-Key": secrets.token_hex(16)}
        for expected, status in [(1, 400), (72, 200)]:
            response = client.post("/api/orders", headers=headers, json={**data, **order, "expected":expected})
            self.assertEqual(response.status_code, status, response.text)

    def test_custom_bot_order(self):
        state={}
        def run(action):
            return bot.flow("222",state,action,"","Test")
        _,options=run("build:1:30:0:0:0")
        _,options=run(options[2][1])
        _,options=run(options[4][1])
        _,options=run(options[5][1])
        run(dict(options)["В корзину"])
        run("add:1")
        self.assertEqual(state["cart"],{"1:35:1:1:0":1,"1":1})
        self.assertEqual(pricing.quote(server.menu(),pricing.Order(**{**data,"cart":state["cart"],"promo":"","expected":58}))["total"],58)
        run("del:1:35:1:1:0")
        self.assertEqual(state["cart"],{"1":1})

    def test_kitchen_receives_custom_order(self):
        order = {**data, "request":"custom-36", "cart":{"1:35:1:1:4":1}, "promo":"", "expected":36}
        self.assertEqual(client.post("/api/orders", headers=user, json={**order,"expected":30}).status_code,400)
        n=client.post("/api/orders", headers=user, json=order).json()
        self.assertIsInstance(n,int)
        client.post(f"/api/orders/{n}/1", headers=admin)
        chef=client.post("/api/team",headers=admin,json={"name":"Piero","role":"kitchen"}).json()
        queue=client.get("/api/orders", headers={"X-Admin":chef["key"]}).json()
        ticket=next(row for row in queue if row["id"]==n)
        for term in ["35 см","тонкое","+ Моцарелла","− свежий базилик"]:
            self.assertIn(term,ticket["lines"][0])


class Dispatch(unittest.TestCase):
    def test_delivery(self):
        def hire(name,role="courier"):
            person=client.post("/api/team",headers=admin,json=dict(name=name,role=role)).json()
            return person["id"],{"X-Admin":person["key"]}
        a,first=hire("A")
        b,second=hire("B")
        _,operator=hire("Operator","operator")
        n=client.post("/api/orders",headers=user,json={**data,"request":"dispatch01"}).json()
        def assign(person,prev=0,actor=operator):
            return client.put(f"/api/dispatch/{n}",json=dict(courier=person,previous=prev),headers=actor).status_code
        def move(actor,s):
            return client.post(f"/api/orders/{n}/{s}",headers=actor).status_code
        def queue(actor):
            return client.get("/api/orders",headers=actor).json()
        self.assertEqual(assign(a,actor=second),403)
        self.assertEqual(assign(a),200)
        self.assertEqual(assign(b),409)
        self.assertEqual(queue(first),[])
        for s in (1,2,3):
            self.assertEqual(move(operator,s),200)
        self.assertEqual(queue(second),[])
        self.assertEqual(queue(first)[0]["id"],n)
        self.assertNotIn("request",queue(first)[0])
        self.assertEqual(move(first,5),403)
        self.assertEqual(move(first,4),200)
        self.assertEqual(assign(b,a),200)
        self.assertEqual(move(first,5),403)
        self.assertEqual(move(second,5),200)
        self.assertEqual(queue(second),[])
        self.assertEqual(assign(a,b),400)
        for actor in (first,operator):
            self.assertEqual(client.get("/api/records",headers=actor).status_code,403)
        rows=client.get("/api/records",headers=admin).json()
        self.assertNotIn("address",rows[0])
        self.assertEqual(next(o for o in rows if o["id"]==n)["fee"],5)


class StockTests(unittest.TestCase):
    def stock(self):
        return client.get("/api/pantry",headers=admin).json()

    def test_cost_snapshot(self):
        before=self.stock()
        def qty(k):
            return self.stock()["stock"][k]["qty"]
        n=client.post("/api/orders",headers=user,json={**data,"request":"stock-01","cart":{"1:35:1:1:4":2},"delivery":False,"expected":62,"promo":""}).json()
        self.assertIsInstance(n,int)
        self.assertEqual(qty("Тесто"),before["stock"]["Тесто"]["qty"])
        cmd=dict(rev=before["rev"],action="stock",name="Тесто",price=100,delta=0,low=500,reason="Test")
        self.assertEqual(client.post("/api/pantry",headers=admin,json=cmd).status_code,200)
        self.assertEqual(client.post("/api/pantry",headers=admin,json=cmd).status_code,409)
        for s in [1,2,3,5]:
            self.assertEqual(client.post(f"/api/orders/{n}/{s}",headers=admin).status_code,200)
        self.assertEqual(client.post(f"/api/orders/{n}/5",headers=admin).status_code,400)
        for k,grams in [("Тесто",540),("Свежий базилик",0),("Моцарелла",108)]:
            self.assertEqual(before["stock"][k]["qty"]-qty(k),grams)
        result=next(o for o in client.get("/api/records",headers=admin).json() if o['id']==n)
        self.assertEqual(result["cost"],18.67)
        self.assertNotIn("cost",client.get("/api/orders",headers=user).json()[0])

    def test_cancel(self):
        book=self.stock()
        n=client.post("/api/orders",headers=user,json={**data,"request":"cancel-stock"}).json()
        self.assertEqual(client.post(f"/api/orders/{n}/6",headers=user).status_code,200)
        self.assertEqual(book,self.stock())

    def test_owner_permissions(self):
        key=client.post("/api/team",headers=admin,json=dict(name="O",role="operator")).json()["key"]
        for h in (user,{"X-Admin":key}):
            self.assertEqual(client.get("/api/pantry",headers=h).status_code,403)
            self.assertEqual(client.post("/api/pantry",headers=h,json={}).status_code,403)
        rev=self.stock()["rev"]
        def submit(**kw):
            return client.post("/api/pantry",headers=admin,json=dict(rev=rev,**kw))
        self.assertEqual(submit(action="expense",amount=-10,date="2026-12-01",label="Test").status_code,400)
        self.assertEqual(submit(action="recipe",code="1",recipe={"unknown":20}).status_code,400)
        result=submit(action="expense",amount=10,date="2026-12-01",label="Rent").json()
        rev=result["rev"]
        self.assertTrue(submit(action="void",index=0).json()["expenses"][0]["void"])


class WizardTests(unittest.TestCase):
    def test_owner_settings(self):
        import json
        self.assertIn(client.get("/api/manage").status_code, (401, 403))
        response = client.get("/api/manage", headers=admin)
        self.assertIn("no-store", response.headers["cache-control"])
        original = response.json()
        def save(**changes):
            return client.put("/api/menu", headers=admin, json={**original, **changes})
        try:
            self.assertEqual(save(accent="red").status_code, 400)
            self.assertEqual(save(removalDiscounts="false").status_code, 400)
            for invalid in (-1, 100001, True, 1.5):
                bad = dict(original["items"][0], removalCredits={"Сан-Марцано": invalid})
                self.assertEqual(save(items=[bad, *original["items"][1:]]).status_code, 400)
            self.assertEqual(save(logo="data:image/svg+xml,hello").status_code, 400)
            first, *rest = original["items"]
            self.assertEqual(save(items=[dict(first, hidden=True), *rest]).status_code, 200)
            self.assertEqual(save().status_code, 409)
            public = client.get("/api/menu").json()["items"]
            self.assertNotIn(first["id"], [i["id"] for i in public])
        finally:
            with server.connect() as db:
                db.execute("UPDATE settings SET value=?", (json.dumps(original),))


class OperationsTests(unittest.TestCase):
    def test_retry_isolated_by_chat(self):
        from unittest.mock import patch
        import httpx
        with tempfile.TemporaryDirectory() as folder, patch.object(server, "DB", folder+"/queue.db"):
            with server.connect() as db:
                db.execute("CREATE TABLE outbox(id INTEGER PRIMARY KEY,target TEXT,message TEXT,buttons TEXT,attempts INTEGER DEFAULT 0,retry_at INTEGER DEFAULT 0)")
                db.executemany("INSERT INTO outbox(target,message,buttons) VALUES(?,?,'[]')",
                               [("1","first"),("1","second"),("2","third")])
            with patch.object(bot, "send", side_effect=[httpx.ReadTimeout("timeout"), None]) as send:
                bot.flush()
                self.assertEqual([c.args[1] for c in send.call_args_list], ["first","third"])
                bot.flush()
                self.assertEqual(send.call_count, 2)
            with server.connect() as db:
                db.execute("UPDATE outbox SET retry_at=0, attempts=7 WHERE id=1")
            with patch.object(bot, "send", side_effect=[httpx.ReadTimeout("timeout"), None]) as send:
                bot.flush()
                bot.flush()
                self.assertEqual(send.call_args.args[1], "second")
            with server.connect() as db:
                self.assertEqual(db.execute("SELECT attempts FROM outbox").fetchone()[0], 8)

    def test_backup(self):
        from backend.operations import backup, sqlite3, Path
        with tempfile.TemporaryDirectory() as folder, server.connect() as db:
            path = Path(folder)/"copy.db"
            backup(db, path)
            with sqlite3.connect(path) as copy:
                self.assertEqual(copy.execute("SELECT value FROM settings").fetchone()[0],
                                 db.execute("SELECT value FROM settings").fetchone()[0])
            with self.assertRaises(FileExistsError):
                backup(db, path)

    def test_settings(self):
        from backend.operations import readiness
        self.assertEqual(len(readiness({})), 4)
        env = dict(ADMIN_KEY="abcd1234"*5, BOT_ID="23456", ADMIN_CHAT="123",
                   APP_URL="https://shop.example.org")
        self.assertEqual(readiness(env), [])
        self.assertEqual(readiness(dict(env, APP_URL="https://serjay2424.github.io/karalis/")), ["APP_URL"])


class PizzaTests(unittest.TestCase):
    def test_halves_price_and_stock(self):
        c = server.menu()
        key = "1:30:0:0:0:1:2"
        name, price = pricing.product(c, key)
        self.assertIn("Diavola", name)
        self.assertEqual(price, 28)
        with server.connect() as db:
            usage, cost = server.pantry.estimate(server.pantry.load(db), c, {key: 1})
        self.assertGreater(cost, 0)
        self.assertEqual(usage["Моцарелла"], 105)
        self.assertEqual(usage["Тесто"], 250)
        self.assertEqual(pricing.product(c, "1:35:1:2:0:1:2")[1], 36)
        for invalid in ["1:30:0:0:0:1:1", "1:30:0:0:0:1:5", "1:30:0:0:1:1:2"]:
            with self.assertRaises(server.HTTPException):
                pricing.product(c, invalid)


class OffersTests(unittest.TestCase):
    def test_best_discount_only(self):
        c = server.menu()
        order = pricing.Order(**{**data, "expected":None, "cart":{"1":1,"6":1}, "promo":""})
        self.assertEqual(pricing.quote(c,order,5)["total"],32)
        order.cart["5"] = 1
        self.assertEqual(pricing.quote(c,order,5)["total"],44)
        order.promo = c["promo"]
        self.assertEqual(pricing.quote(c,order,5)["total"],42.8)
        order.promo = ""
        self.assertEqual(pricing.quote(c,order,10)["total"],42.8)

    def test_pairs_and_custom_pizzas(self):
        c = server.menu()
        order = pricing.Order(**{**data, "expected":None, "cart":{"2":2,"5":1,"1":1,"6":1}, "promo":""})
        self.assertEqual(pricing.quote(c,order)["savings"],6.7)
        order.cart={"1:35:0:0:0":1,"6":1}
        self.assertEqual(pricing.quote(c,order)["savings"],0)


class IntakeTests(unittest.TestCase):
    def setUp(self):
        from unittest.mock import patch
        path = tempfile.TemporaryDirectory()
        self.addCleanup(path.cleanup)
        with server.connect() as source:
            import sqlite3
            dest = sqlite3.connect(path.name + "/intake.db")
            source.backup(dest)
            dest.close()
        db_patch = patch.object(server, "DB", path.name + "/intake.db")
        db_patch.start()
        self.addCleanup(db_patch.stop)
        with server.connect() as db:
            db.execute("DELETE FROM orders")
            db.execute("DELETE FROM costing")
            book = server.pantry.load(db)
            for name, grams in book["recipes"]["1"].items():
                book["stock"][name]["qty"] = grams
            server.pantry.save(db, book)
        self.profile = server.manage(TEST_ADMIN)

    def test_capacity_and_pause(self):
        self.profile = server.edit(dict(self.profile, kitchenLimit=1), TEST_ADMIN)
        order = pricing.Order(**data)
        n = server.place("guest1", order)
        self.assertEqual(n, server.place("guest1", order))
        with self.assertRaises(server.HTTPException) as exc:
            server.place("guest2", order)
        self.assertEqual(exc.exception.status_code, 423)
        for status in (1, 2, 3):
            server.change(n, status, staff_key=TEST_ADMIN)
        self.assertNotIn("intakeNotice", server.menu())
        self.profile = server.edit(dict(self.profile, paused=True), TEST_ADMIN)
        self.assertIn("приостановлен", bot.flow("guest2", {}, "menu", "", "")[0])
        with self.assertRaises(server.HTTPException):
            server.place("guest2", order)
        server.edit(dict(self.profile, paused=False), TEST_ADMIN)
        self.assertGreater(server.place("guest2", order), n)

    def test_last_portion(self):
        self.profile = server.edit(dict(self.profile, autoStop=True), TEST_ADMIN)
        def visible():
            return 1 in [i["id"] for i in server.menu()["items"]]
        self.assertTrue(visible())
        with self.assertRaises(server.HTTPException) as exc:
            server.place("guest", pricing.Order(**{**data,"expected":None,"cart":{"1":2}}))
        self.assertEqual(exc.exception.status_code, 423)
        n = server.place("guest", pricing.Order(**data))
        self.assertFalse(visible())
        endpoint = "/api/pantry?available=true"
        self.assertEqual(client.get(endpoint).status_code, 403)
        def remaining():
            return client.get(endpoint, headers=admin).json()["stock"]["Тесто"]["qty"]
        self.assertEqual(remaining(), 0)
        self.assertGreater(server.inventory(TEST_ADMIN)["stock"]["Тесто"]["qty"], 0)
        server.change(n, 6, "guest")
        self.assertEqual(remaining(), server.inventory(TEST_ADMIN)["stock"]["Тесто"]["qty"])
        self.assertTrue(visible())
        self.profile["items"][0]["stopped"] = True
        server.edit(self.profile, TEST_ADMIN)
        self.assertFalse(visible())
        with self.assertRaises(server.HTTPException):
            server.place("other", pricing.Order(**data))

    def test_booking_privacy_capacity_and_cancellation(self):
        request = dict(slot=slot, guests=4, name="Guest", phone="123456789")
        def reserve(headers, **changes):
            return client.post("/api/bookings", headers=headers, json={**request, **changes})
        n = reserve(user).json()
        self.assertEqual(reserve(user).status_code, 400)
        self.assertEqual(reserve(user, guests=7).status_code, 400)
        other = {"X-Key":"b"*32}
        self.assertEqual(client.get("/api/bookings", headers=other).json(), [])
        url = f"/api/bookings/{n}/cancel"
        self.assertEqual(client.post(url,headers=other,json={}).status_code,403)
        for i in range(11):
            self.assertEqual(reserve({"X-Key":f"{i:032x}"},phone=f"5555555{i}").status_code,200)
        self.assertEqual(reserve(other).status_code,400)
        self.assertEqual(reserve(other,slot=slot[:11]+"13:30").status_code,200)
        self.assertEqual(client.post(url,headers=user,json={}).status_code,200)
        self.assertEqual(reserve(other).status_code,200)
        self.assertEqual(len(client.get("/api/bookings",headers=admin).json()),13)

    def test_schedule_exception(self):
        weekday = str(datetime.fromisoformat(slot).weekday())
        profile = server.edit(dict(self.profile,hours={weekday:[]}),TEST_ADMIN)
        with self.assertRaises(server.HTTPException):
            server.place("guest",pricing.Order(**data))
        profile["hours"][slot[:10]] = [12,13]
        server.edit(profile,TEST_ADMIN)
        self.assertTrue(server.place("guest",pricing.Order(**data)))
        with self.assertRaises(server.HTTPException):
            server.reserve_table(dict(slot=slot,guests=1,name="Test",phone="123456789"),user["X-Key"],"")
        self.assertEqual(client.put("/api/menu",headers=admin,json=dict(profile,hours={"1":[23,5]})).status_code,400)

    def test_certificate_balance_retry_and_void(self):
        self.assertEqual(client.get("/api/vouchers").status_code,403)
        code = server.create_voucher(dict(kind="gift",amount=40),TEST_ADMIN)
        self.assertNotIn(code,str(server.menu()))
        order = pricing.Order(**{**data,"promo":code,"expected":0})
        n = server.place("guest",order)
        self.assertEqual(n,server.place("guest",order))
        self.assertEqual(server.vouchers(TEST_ADMIN)[0]["balance"],1300)
        self.assertNotIn("dishSales", server.history("guest")[0])
        self.assertGreater(server.records(TEST_ADMIN)[0]["dishSales"][0]["cost"],0)
        with self.assertRaises(server.HTTPException):
            server.place("other",order)
        server.change(n,6,"guest")
        self.assertEqual(server.vouchers(TEST_ADMIN)[0]["balance"],4000)
        server.create_voucher(dict(disable=code),TEST_ADMIN)
        with self.assertRaises(server.HTTPException):
            server.place("other",order)

    def test_personal_code(self):
        code = server.create_voucher(dict(kind="personal",phone="+123456789",amount=20),TEST_ADMIN)
        order = pricing.Order(**{**data,"promo":code,"expected":22.6})
        with self.assertRaises(server.HTTPException):
            server.place("guest",order.model_copy(update={"phone":"999999999"}))
        n = server.place("guest",order)
        with self.assertRaises(server.HTTPException):
            server.place("other",order)
        server.change(n,6,"guest")
        self.assertGreater(server.place("other",order),n)

    def test_gift_balance_claimed_once(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        code = server.create_voucher(dict(kind="gift",amount=27),TEST_ADMIN)
        order = pricing.Order(**{**data,"promo":code,"expected":0})
        gate = Barrier(2)
        def submit(owner):
            gate.wait(timeout=5)
            try:
                return server.place(owner,order)
            except server.HTTPException as exc:
                self.assertEqual(exc.status_code,400)
                return None
        with ThreadPoolExecutor(max_workers=2) as pool:
            ids = list(pool.map(submit,["guest-a","guest-b"]))
        self.assertEqual(ids.count(None),1)
        self.assertEqual(server.vouchers(TEST_ADMIN)[0]["balance"],0)

    def test_booking_quota_survives_cancellation(self):
        for _ in range(3):
            n = server.reserve_table(dict(slot=slot, name="Test", guests=2, phone="123456789"),
                                     "e"*32, "")
            server.cancel_booking(n, "", "e"*32, "")
        with self.assertRaises(server.HTTPException) as error:
            server.reserve_table(dict(slot=slot, name="Test", guests=2, phone="123456789"),
                                 "e"*32, "")
        self.assertEqual(error.exception.status_code,429)

    def test_order_quota_and_owner_isolation(self):
        for i in range(8):
            order = pricing.Order(**{**data,"request":f"quota-test-{i}"})
            n = server.place("quota-owner",order)
        self.assertEqual(n,server.place("quota-owner",order))
        for kwargs in ({}, {"owner":"unrelated"}, {"telegram_actor":"123"}):
            with self.assertRaises(server.HTTPException):
                server.change(n,6,**kwargs)
        with self.assertRaises(server.HTTPException) as error:
            server.place("quota-owner",pricing.Order(**data))
        self.assertEqual(error.exception.status_code,429)
        self.assertEqual(server.history("unrelated"),[])
        self.assertFalse(any("promo" in o for o in server.history("quota-owner")))

    def test_concurrent_last_table(self):
        from concurrent.futures import ThreadPoolExecutor
        from threading import Barrier
        gate = Barrier(2)
        def book(index):
            if index >= 11:
                gate.wait(timeout=5)
            try:
                return server.reserve_table(dict(slot=slot,name="Test",guests=2,phone=f"1234567{index}"),
                                            f"{index:032x}", "")
            except server.HTTPException as exc:
                self.assertEqual(exc.status_code,400)
                return None
        for i in range(11):
            self.assertIsNotNone(book(i))
        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(list(pool.map(book,[11,12])).count(None),1)
        self.assertEqual(len({r["seat"] for r in server.bookings(TEST_ADMIN,"","")}),12)


class SecurityTests(unittest.TestCase):
    def test_two_processes_initialize(self):
        import subprocess, sys, sqlite3
        with tempfile.TemporaryDirectory() as folder:
            path = folder+"/start.db"
            env = dict(os.environ,DB=path)
            jobs = [subprocess.Popen([sys.executable,"-c","import backend."+module],env=env)
                    for module in ("server","bot")]
            self.assertEqual([j.wait(timeout=30) for j in jobs],[0,0])
            db = sqlite3.connect(path)
            try:
                self.assertEqual(db.execute("SELECT count(*) FROM pantry").fetchone()[0],1)
                self.assertEqual(db.execute("SELECT count(*) FROM settings").fetchone()[0],1)
            finally:
                db.close()

    def test_telegram_init_identity(self):
        import base64, json, time
        from unittest.mock import patch
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
        signing = Ed25519PrivateKey.generate()
        self.enterContext(patch.object(server, "TELEGRAM_KEY", signing.public_key()))
        from urllib.parse import urlencode
        now = int(time.time())
        def signed(uid, stamp=now, bot_id="23456"):
            fields = dict(auth_date=str(stamp),user=json.dumps({"id":uid}),query_id="sample")
            payload = "\n".join(f"{k}={fields[k]}" for k in sorted(fields))
            sig = signing.sign((bot_id+":WebAppData\n"+payload).encode())
            return urlencode({**fields,"signature":base64.urlsafe_b64encode(sig).decode().rstrip("="),"hash":"ignored"})
        valid = signed(123)
        self.assertEqual(server.identity("",valid),"123")
        for value in (signed(123,now-3601),signed(123,now+60),signed(False),signed(0),signed(123,bot_id="123"),
                      valid+"&query_id=sample",valid.replace("sample","other")):
            with self.assertRaises(server.HTTPException) as error:
                server.identity("e"*32,value)
            self.assertEqual(error.exception.status_code,401)

    def test_admin_budget_cross_route(self):
        from backend import protection
        self.assertEqual(protection.network("2001:db8::1"),protection.network("2001:db8::2"))
        self.assertEqual(protection.network("::ffff:192.0.2.3"),"192.0.2.3")
        window = protection.Window()
        for _ in range(20):
            window.allowed(("local","failed-admin"),20)
        self.assertTrue(window.blocked(("local","failed-admin"),20))
        self.assertFalse(window.blocked(("other","failed-admin"),20))

    def test_staff_scope(self):
        staff = server.issue(server.Employee(name="Test",role="kitchen"),TEST_ADMIN)
        h = {"X-Admin":staff["key"]}
        for path in ("bookings","vouchers","records","log","manage","pantry?available=true"):
            self.assertEqual(client.get("/api/"+path,headers=h).status_code,403)
        server.revoke(staff["id"],TEST_ADMIN)
        self.assertEqual(client.get("/api/me",headers=h).status_code,403)

    def test_private_sender(self):
        from unittest.mock import patch
        with patch.object(bot,"telegram") as transport:
            bot.handle({"message":{"chat":{"type":"private","id":10},"from":{"id":42}}})
            transport.assert_not_called()

    def test_auth_errors_share_budget(self):
        isolated = TestClient(server.app, client=("192.0.2.1",4100))
        for i in range(20):
            response = isolated.get("/api/manage" if i%2 else "/api/team",
                                    headers={"X-Admin":"invalid"})
            self.assertEqual(response.status_code,403)
            self.assertNotIn("X-Internal-Invalid-Key",response.headers)
        self.assertEqual(isolated.get("/api/me",headers={"X-Admin":"invalid"}).status_code,429)
        self.assertEqual(client.get("/api/me",headers=admin).status_code,200)

    def test_bot_startup(self):
        from unittest.mock import patch
        self.enterContext(patch.object(bot,"TOKEN",server.BOT_ID+":"+secrets.token_urlsafe(32)))
        self.enterContext(patch.object(bot,"URL","https://shop.example.org"))
        self.enterContext(patch.dict(os.environ,APP_URL=bot.URL))
        transport = self.enterContext(patch.object(bot,"telegram"))
        account = {"id":int(server.BOT_ID),"is_bot":True}
        transport.side_effect = [account,{"url":""},{"id":int(server.CHAT),"type":"private"}]
        bot.verify_bot()
        self.assertEqual([c.args[0] for c in transport.call_args_list],["getMe","getWebhookInfo","getChat"])
        for responses in ([{"id":7,"is_bot":True}],[account,{"url":"https://example.org"}],
                          [account,{"url":""},{"type":"group"}]):
            transport.side_effect = responses
            with self.assertRaises(RuntimeError):
                bot.verify_bot()

    def test_secret_files(self):
        from backend.operations import secret
        from pathlib import Path
        with tempfile.TemporaryDirectory() as folder:
            key = Path(folder)/"value"
            key.write_text("sample\n")
            self.assertEqual(secret("KEY",{"KEY_FILE":str(key)}),"sample")
            with self.assertRaises(RuntimeError):
                secret("KEY",{"KEY_FILE":str(key),"KEY":"other"})

    def test_snapshot_restore(self):
        from backend.snapshots import daily
        from pathlib import Path
        from datetime import date
        import sqlite3
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder)/"source.db"
            with sqlite3.connect(source) as db:
                db.execute("CREATE TABLE settings(id INTEGER PRIMARY KEY)")
                db.execute("INSERT INTO settings VALUES(1)")
                for table in ("orders", "pantry", "bookings", "vouchers"):
                    db.execute(f"CREATE TABLE {table}(id INTEGER PRIMARY KEY)")
            for i in range(9):
                path = daily(source,Path(folder),date(2026,12,1)+timedelta(days=i))
            self.assertEqual(len(list(Path(folder).glob("karalis-*.db"))),7)
            self.assertEqual(path.stat().st_mode & 0o777,0o600)
            with sqlite3.connect(path) as saved, sqlite3.connect(":memory:") as restored:
                saved.backup(restored)
                self.assertEqual(restored.execute("SELECT id FROM settings").fetchone()[0],1)

    def test_second_factor_and_logout(self):
        import base64, time
        from unittest.mock import patch
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.primitives.twofactor.totp import TOTP
        raw = secrets.token_bytes(20)
        with patch.object(server,"OTP",base64.b32encode(raw).decode()):
            otp = TOTP(raw,6,hashes.SHA1(),30).generate(int(time.time())).decode()
            with self.assertRaises(server.HTTPException):
                server.manage(TEST_ADMIN)
            with self.assertRaises(server.HTTPException):
                server.login({}, TEST_ADMIN)
            logged = server.login({"otp":otp}, TEST_ADMIN)
            self.assertEqual(logged["member"]["role"],"owner")
            self.assertTrue(server.manage(logged["session"])["items"])
            with self.assertRaises(server.HTTPException):
                server.login({"otp":otp}, TEST_ADMIN)
            server.logout(logged["session"])
            with self.assertRaises(server.HTTPException):
                server.manage(logged["session"])

    def test_transport_errors_hide_telegram_url(self):
        import httpx
        from unittest.mock import patch
        marker = secrets.token_hex(16)
        with patch.object(bot.httpx,"post",side_effect=httpx.ConnectError(marker)):
            with self.assertRaises(bot.TelegramError) as failure:
                bot.telegram("getMe")
            self.assertNotIn(marker,str(failure.exception))
            self.assertIsNone(failure.exception.__context__)
        with patch.object(bot.httpx,"post",return_value=httpx.Response(429,json={"parameters":{"retry_after":70}})):
            with self.assertRaises(bot.TelegramError) as limited:
                bot.telegram("getMe")
            self.assertEqual(limited.exception.retry_after,70)

    def test_release_checks(self):
        from backend.release_check import check
        self.assertIsNone(check("static/1.webp",b"image",public=True))
        self.assertTrue(check("static/internal.json",b"{}",public=True))
        self.assertTrue(check("secrets/admin_key",b"test"))
        self.assertTrue(check("notes.txt",b"12345678:"+b"A"*36))
        self.assertTrue(check("archive",b"SQLite format 3\0"))

    def test_trusted_proxy_addresses(self):
        from backend.protection import trusted_peers
        self.assertEqual(trusted_peers(""),[])
        self.assertEqual(trusted_peers("192.0.2.1,::1"),["192.0.2.1","::1"])
        for value in ("*", "0.0.0.0/0", "::/0", "0.0.0.0", "192.0.2.1,"):
            with self.assertRaises(RuntimeError):
                trusted_peers(value)
