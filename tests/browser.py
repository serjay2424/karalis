"""Run from the project root with python -m tests.browser chromium or webkit."""

import os
import base64
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.twofactor.totp import TOTP
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright


@contextmanager
def serve(command, url, **settings):
    proc = subprocess.Popen([sys.executable, "-m", *command], env={**os.environ, **settings})
    try:
        for _ in range(100):
            if proc.poll() is not None:
                raise RuntimeError(f"Server stopped with code {proc.returncode}")
            try:
                with urlopen(url, timeout=1):
                    break
            except URLError:
                time.sleep(0.1)
        else:
            raise RuntimeError(f"Startup timeout at {url}")
        yield url
    finally:
        if proc.poll() is None:
            proc.terminate()
        proc.wait(timeout=10)


def snapshot(page, path):
    page.screenshot(path=path, animations="disabled", timeout=5000)


def check_width(page):
    overflow = page.evaluate("""() => {
      const elements = [document.documentElement, ...document.querySelectorAll('dialog[open], #quick, .storeTools, .checkoutActions')];
      return elements.filter(e => e.scrollWidth > e.clientWidth + 1)
        .map(e => [e.id || e.tagName, e.scrollWidth, e.clientWidth]);
    }""")
    assert not overflow, f"Horizontal overflow: {overflow}"


def check_launch(browser, url):
    page = browser.new_page(viewport={"width": 393, "height": 852}, has_touch=True,
                            is_mobile=True, reduced_motion="no-preference", locale="de-DE")
    try:
        page.add_init_script("""
          Object.defineProperty(navigator,'standalone',{value:true});
          document.addEventListener('animationstart', e => {
            if (e.animationName === 'launchFade') window.sawLaunch = true;
          });
        """)
        page.goto(url)
        page.wait_for_function("() => window.sawLaunch === true", timeout=5000)
        expect(page.locator(".launch")).to_have_count(0)
        page.reload()
        expect(page.locator(".language")).to_have_text("IT")
        expect(page.locator(".launch")).to_have_count(0)
        page.keyboard.press("Tab")
        assert page.evaluate("""() => document.activeElement.matches(':focus-visible') &&
            getComputedStyle(document.activeElement).outlineStyle !== 'none'""")
    finally:
        page.close()


def check_telegram_language(browser, url):
    page = browser.new_page(locale="en-US", reduced_motion="reduce")
    try:
        page.add_init_script("""
          window.Telegram = {WebApp: {
            initDataUnsafe: {user: {language_code: "uk-UA"}},
            ready() {}, expand() {}
          }};
        """)
        page.goto(url)
        expect(page.locator(".language")).to_have_text("UK")
        page.locator(".language").click()
        page.locator('#languageList [lang="ka"]').click()
        expect(page.locator(".language")).to_have_text("KA")
        page.reload()
        expect(page.locator(".language")).to_have_text("KA")
    finally:
        page.close()


def check_marina(browser, url):
    context = browser.new_context(locale="uk-UA", viewport={"width": 360, "height": 780},
                            is_mobile=True, has_touch=True, reduced_motion="reduce")
    page = context.new_page()
    try:
        page.goto(url + "#marina")
        expect(page.locator("dialog h2")).to_have_text("Марина")
        expect(page.locator("#facts")).to_contain_text("молюски")
        expect(page.locator("#buy")).to_contain_text("49")
        page.locator("#removeBox summary").tap()
        rows = page.locator("#removeBox label")
        free_row = rows.nth(6)
        expect(free_row).to_contain_text("Без знижки")
        free_row.tap()
        expect(page.locator("#buy")).to_contain_text("49")
        rows.nth(0).tap()
        expect(page.locator("#buy")).to_contain_text("43")
        rows.nth(2).tap()
        assert page.evaluate("""() => document.querySelector('.dishScroll').getBoundingClientRect().bottom
            <= document.querySelector('.purchase').getBoundingClientRect().top + 1""")
        expect(page.locator("#buy")).to_contain_text("40")
        expect(page.locator("#creditSummary s")).to_contain_text("49")
        page.locator("#more").tap()
        expect(page.locator("#creditSummary b")).to_contain_text("80")
        page.locator("#less").tap()
        page.locator("#half").select_option("1")
        expect(page.locator("#creditSummary")).to_be_hidden()
        page.locator("#half").select_option("0")
        expect(page.locator("#buy")).to_contain_text("40")
        page.wait_for_function("() => document.querySelector('.seaPizza img')?.naturalWidth > 0")
        check_width(page)
        page.locator("#buy").tap()
        expect(page.locator("#quickBag")).to_contain_text("1")
        expect(page.locator("section article").first.locator(".signature")).to_contain_text("Фірмова")
        page.locator("#quickBag").tap()
        expect(page.locator(".basketLine b")).to_contain_text("40")
        expect(page.locator("#subtotal")).to_contain_text("40")
        page.locator("dialog .close").tap()
        owner = context.new_page()
        owner.goto(url + "#admin")
        owner.get_by_role("button", name="Скидки за ингредиенты").click()
        owner.locator('[data-pizza="31"] summary').click()
        owner.locator('[data-pizza="31"] input').first.fill("4")
        owner.locator("#creditEditor button").click()
        expect(owner.locator("dialog")).not_to_be_visible()
        page.bring_to_front()
        page.reload()
        page.locator("#fav31").locator("..").locator("footer button").tap()
        page.locator("#removeBox summary").tap()
        page.locator('[name="minus"][value="1"]').check()
        expect(page.locator("#buy")).to_contain_text("45")
        owner.close()
    finally:
        context.close()


def check_demo(browser, url, out):
    for locale, width in [("ru-RU", 375), ("en-GB", 390), ("uk-UA", 360), ("it-IT", 440), ("ka-GE", 320)]:
        lang = locale.split("-")[0]
        print(f"Demo: {lang} {width}px", flush=True)
        page = browser.new_page(viewport={"width": width, "height": 780}, has_touch=True,
                                is_mobile=True, reduced_motion="reduce", locale=locale)
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        try:
            page.goto(url)
            expect(page.locator(".language")).to_have_text(lang.upper())
            assert page.evaluate("localStorage.getItem('language')") is None
            expect(page.locator("#fav1")).to_be_visible()
            expect(page.locator(".launch, #brandHome.arrive")).to_have_count(0)
            assert page.locator("#quickFav, #theme, #fav1, .language, #brandHome").evaluate_all(
                """els => els.every(el => getComputedStyle(el).webkitTapHighlightColor === 'rgba(0, 0, 0, 0)')""")
            expect(page.locator("#theme")).to_have_attribute("aria-pressed", "false")
            expect(page.locator("#findDish")).to_have_attribute("aria-label", page.locator("#findDish").get_attribute("placeholder"))
            page.wait_for_function("""() => {
              const img = document.querySelector('.hero img');
              return img?.naturalWidth > 0 && img.currentSrc.endsWith('/hero-mobile.webp');
            }""", timeout=5000)
            for theme in ("light", "dark"):
                if theme == "dark":
                    page.locator("#theme").tap()
                    expect(page.locator("#theme")).to_have_attribute("aria-pressed", "true")
                    expect(page.locator("body.night")).to_have_count(1)
                check_width(page)
                for selector in ("#quickFav", "#theme", "#fav1"):
                    box = page.locator(selector).bounding_box()
                    assert box and box["width"] >= 40 and abs(box["width"] - box["height"]) < 1, (selector, box)
                snapshot(page, out / f"{lang}-{width}-{theme}.png")
            page.locator(".language").tap()
            expect(page.locator("#languageList button span:first-of-type")).to_have_text(["Italiano","ქართული","Українська","English","Русский"])
            expect(page.locator("#languageList .on")).to_have_attribute("lang",lang)
            check_width(page)
            page.locator("#languageList .on").tap()
            page.locator("#fav1").tap()
            page.locator("#quickFav").tap()
            expect(page.locator("section article:visible")).to_have_count(1)
            page.locator("#brandHome").tap()
            expect(page.locator("section article:visible")).to_have_count(31)
            expect(page.locator("#fav1")).to_have_attribute("aria-pressed", "true")
            check_width(page)
            assert not errors, errors
        except Exception:
            snapshot(page, out / f"failure-{lang}.png")
            raise
        finally:
            page.close()


def check_order(browser, url, key, out, seed):
    guest = browser.new_page(viewport={"width": 393, "height": 852}, is_mobile=True,
                             has_touch=True, reduced_motion="reduce")
    owner = browser.new_page(viewport={"width": 1280, "height": 900})
    errors = []
    for page in (guest, owner):
        page.set_default_timeout(10000)
        page.on("pageerror", lambda exc: errors.append(str(exc)))
    try:
        guest.goto(url)
        guest.locator("article").filter(has=guest.locator("#fav1")).locator("footer button").tap()
        guest.locator("#buy").tap()
        guest.locator("#quickBag").tap()
        guest.locator(".removeLine").tap()
        guest.locator("#restoreItem").tap()
        guest.locator("#continueOrder").tap()
        guest.locator('[name="method"]').select_option("d")
        for field, value in (("address", "Example 1"), ("name", "Test"), ("phone", "000000000"),
                             ("comment", "Playwright"), ("promo", "KARALIS10")):
            guest.locator(f'#pay [name="{field}"]').fill(value)
        tomorrow = datetime.now(ZoneInfo("Asia/Tbilisi")) + timedelta(days=1)
        guest.locator('[name="slot"]').fill(tomorrow.strftime("%Y-%m-%dT12:00"))
        check_width(guest)
        guest.locator("#stepNext").tap()
        expect(guest.locator("#reviewStep")).to_contain_text("Playwright")
        guest.locator("#stepBack").tap()
        expect(guest.locator('[name="comment"]')).to_have_value("Playwright")
        guest.locator("#stepNext").tap()
        check_width(guest)
        snapshot(guest, out / "review.png")
        guest.locator("#stepNext").tap()
        guest.locator(".orderDone .red").tap()
        expect(guest.locator('.trail [aria-current] span')).to_have_text("1")
        owner.goto(url + "admin")
        owner.locator("#pass").fill(key)
        code = TOTP(seed,6,hashes.SHA1(),30).generate(int(time.time())).decode()
        owner.locator("#ownerOtp").fill(code)
        owner.locator("main button").click()
        expect(owner.locator(".ticket")).to_have_count(1)
        expect(owner.locator(".ticket")).to_contain_text("Playwright")
        owner.locator(".ticket .red").click()
        expect(owner.locator(".ticket .status1")).to_be_visible()
        snapshot(owner, out / "dashboard.png")
        guest.bring_to_front()
        expect(guest.locator('.trail [aria-current] span')).to_have_text("2", timeout=20000)
        check_width(guest)
        snapshot(guest, out / "tracking.png")
        owner.bring_to_front()
        owner.get_by_role("button", name="Кухня", exact=True).click()
        expect(owner.locator(".kdsCard")).to_have_count(1)
        expect(owner.locator(".kdsCard")).not_to_contain_text("Example 1")
        owner.locator(".kdsCard button.red").click()
        expect(owner.locator(".kdsCard button.red")).to_have_text("Готово")
        owner.locator(".kdsCard button.red").click()
        expect(owner.locator(".kdsCard")).to_have_count(0)
        owner.locator("main nav button").first.click()
        expect(owner.locator(".ticket .status3")).to_be_visible()
        for status in (4, 5):
            owner.locator(".ticket .red").click()
            expect(owner.locator(f".ticket .status{status}")).to_be_visible()
        guest.bring_to_front()
        expect(guest.locator('.trail li:last-child[aria-current]')).to_be_visible(timeout=20000)
        guest.locator("dialog .close").click()
        guest.locator(".bookLink").click()
        guest.locator('#bookTable [name="slot"]').fill(tomorrow.strftime("%Y-%m-%dT13:00"))
        guest.locator('#bookTable [name="name"]').fill("Guest")
        guest.locator('#bookTable [name="phone"]').fill("123456789")
        guest.locator("#bookTable button").click()
        expect(guest.locator("dialog .bookingCard")).to_contain_text("Guest")
        owner.bring_to_front()
        owner.get_by_role("button", name="Брони", exact=True).click()
        expect(owner.locator("dialog .bookingCard")).to_contain_text("Guest")
        owner.locator("dialog .close").click()
        owner.get_by_role("button", name="Промокоды и сертификаты").click()
        owner.locator("#issueCode button").click()
        expect(owner.locator("dialog input[readonly]")).to_have_value(re.compile("^K-"))
        owner.locator("dialog .close").click()
        owner.get_by_role("button", name="График", exact=True).click()
        owner.locator("#hoursForm select").first.select_option("off")
        owner.locator("#hoursForm .red").click()
        expect(owner.locator("#hoursForm")).not_to_be_visible()
        owner.get_by_role("button", name="Выйти", exact=True).click()
        expect(owner.locator("#pass")).to_be_visible()
        assert not errors, errors
    except Exception:
        snapshot(guest, out / "failure-guest.png")
        snapshot(owner, out / "failure-owner.png")
        raise
    finally:
        guest.close()
        owner.close()


def check_demo_handoff(browser, url, out):
    """Follow a single demo order from a guest's phone to the operator queue."""
    context = browser.new_context(viewport={"width": 1360, "height": 1060},
                                  reduced_motion="reduce", locale="en-US")
    context.add_init_script("localStorage.language = 'en'")
    guest = context.new_page()
    guest.set_default_timeout(10000)
    try:
        guest.goto(url)
        guest.wait_for_function("""() => document.querySelector('.hero img')?.naturalWidth
            && [...document.querySelectorAll('article img')].filter(img => img.getBoundingClientRect().top < innerHeight)
                .every(img => img.naturalWidth > 0)""")
        snapshot(guest, out / "tour-menu.png")
        guest.set_viewport_size({"width": 414, "height": 876})
        guest.reload()
        guest.locator("article").filter(has=guest.locator("#fav1")).locator("footer button").click()
        guest.locator("#half").select_option("2")
        guest.locator('input[name="crust"][value="1"] + span').click()
        expect(guest.locator("#buy")).to_contain_text("28")
        guest.wait_for_function("() => document.querySelector('#halfPhoto').naturalWidth > 0")
        guest.locator("dialog").evaluate("el => el.scrollTop = 0")
        snapshot(guest, out / "tour-pizza.png")
        guest.locator("#buy").click()
        guest.locator("#quickBag").click()
        guest.locator("#continueOrder").click()
        guest.locator('[name="method"]').select_option("p")
        guest.locator("#stepNext").click()
        expect(guest.locator("#reviewStep")).to_contain_text("Diavola")
        snapshot(guest, out / "tour-review.png")
        guest.locator("#stepNext").click()
        guest.locator(".orderDone .red").click()
        expect(guest.locator(".trail [aria-current] span")).to_have_text("1")

        owner = context.new_page()
        owner.goto(url + "#admin")
        expect(owner.locator(".ticket")).to_have_count(1)
        owner.locator(".ticket .red").click()
        expect(owner.locator(".ticket .status1")).to_be_visible()
        guest.bring_to_front()
        expect(guest.locator(".trail [aria-current] span")).to_have_text("2")
        snapshot(guest, out / "tour-tracking.png")
        owner.bring_to_front()
        owner.locator('button[onclick="samples()"]').click()
        expect(owner.locator(".ticket")).to_have_count(18)
        snapshot(owner, out / "tour-queue.png")
        owner.get_by_role("button", name="Кухня", exact=True).click()
        expect(owner.locator(".kdsCard")).to_have_count(3)
        expect(owner.locator(".kdsCard time").first).to_have_text(re.compile(r"^\d+:\d\d$"))
        snapshot(owner, out / "kitchen.png")
        owner.evaluate("""() => { window.print = () => {
            window.slip = document.querySelector('#prepSlip').textContent
        }}""")
        owner.get_by_role("button", name="Печать чека").first.click()
        assert "Кухня" in owner.evaluate("window.slip")
        expect(owner.locator("#prepSlip")).to_have_count(0)
        owner.get_by_role("button", name="Аналитика").click()
        expect(owner.locator("#report")).to_be_visible()
        expect(owner.locator("#hourly progress").first).to_be_visible()
        snapshot(owner, out / "tour-report.png")
        with owner.expect_download() as downloaded:
            owner.locator("#exportBook").click()
        workbook = ET.parse(downloaded.value.path())
        assert len(workbook.findall("{*}Worksheet")) == 3
        owner.locator(".launchBuilder").click()
        owner.locator('[data-prop="kind"]').select_option("burger")
        owner.locator("#nextStep").click()
        owner.locator("#nextStep").click()
        owner.locator("#applyPreset").click()
        expect(owner.locator(".catalogLine input[data-show]:checked")).to_have_count(5)
        owner.locator("#undoPreset").click()
        owner.locator(".catalogLine summary").first.click()
        owner.locator("[data-dish-file]").first.set_input_files("static/1.webp")
        expect(owner.locator(".dishUpload img").first).to_be_visible()
        owner.locator(".dishUpload button").first.click()
        expect(owner.locator(".dishUpload img").first).to_be_hidden()
        expect(owner.locator(".catalogLine input[data-show]:checked")).to_have_count(31)

        # Keep a checkout open while the owner switches the menu in another tab.
        guest.bring_to_front()
        guest.locator("dialog .close").click()
        guest.locator("article").filter(has=guest.locator("#fav1")).locator("footer button").click()
        guest.locator("#buy").click()
        guest.locator("#quickBag").click()
        guest.locator("#continueOrder").click()
        guest.locator('[name="method"]').select_option("p")
        guest.locator("#stepNext").click()
        owner.bring_to_front()
        owner.locator("#applyPreset").click()
        owner.locator("#nextStep").click()
        owner.locator("#nextStep").click()
        expect(owner.locator("#builder")).not_to_be_visible()
        guest.bring_to_front()
        guest.locator("#stepNext").click()
        expect(guest.locator("dialog h2")).to_have_text("Menu updated")
        guest.locator("dialog .red").click()
        expect(guest.locator("section article:visible")).to_have_count(5)
        expect(guest.locator("#fav1")).to_have_count(0)
        guest.locator("section article footer button").first.click()
        guest.locator("#buy").click()
        guest.locator("#quickBag").click()
        expect(guest.locator(".basketLine")).to_have_count(1)
        owner.bring_to_front()
        owner.get_by_role("button", name="Приём заказов", exact=True).click()
        owner.locator("#kitchenLimit").fill("4")
        expect(owner.locator("#loadPreview")).to_contain_text("Свободно мест · 3")
        owner.locator("#paused").check()
        owner.locator("#intakeForm summary").click()
        owner.locator("#stopSearch").fill("несуществующий продукт")
        expect(owner.locator("#stopCount")).to_have_text("Нет совпадений")
        owner.locator("#stopSearch").fill("тесто")
        expect(owner.locator(".stopRow:visible").first).to_contain_text("порций")
        owner.locator("#stopSearch").fill("")
        owner.locator("[data-stop]:visible").first.check()
        owner.locator("#intakeForm button").click()
        expect(owner.locator("#intakeForm")).not_to_be_visible()
        guest.reload()
        expect(guest.locator(".intakeNotice")).to_contain_text("Ordering is paused")
        owner.bring_to_front()
        owner.reload()
        expect(owner.locator(".intakeNotice")).to_contain_text("приостановлен")
        owner.get_by_role("button", name="Склад и расходы", exact=True).click()
        owner.get_by_role("button", name="Рецептуры", exact=True).click()
        assert owner.locator("#ledger .stockrow").count() >= 30
        owner.get_by_role("button", name="Остатки", exact=True).click()
        owner.get_by_role("button", name="Список закупок").click()
        owner.locator("#targetStock").select_option("3")
        expect(owner.locator("#supplyRows")).not_to_be_empty()
    finally:
        context.close()


def check_app_update(browser, url, demo):
    """Exercise an installed worker, the update prompt and offline navigation."""
    worker = demo / "sw.js"
    current = worker.read_text()
    context = browser.new_context(viewport={"width":390, "height":844})
    try:
        worker.write_text(current.replace("karalis-demo-v16-5-prices","karalis-demo-v16-5"))
        # http.server compares Last-Modified at one-second precision. Give the
        # previous release a distinct timestamp even on fast runners.
        previous = time.time() - 60
        os.utime(worker, (previous, previous))
        page = context.new_page()
        page.set_default_timeout(15000)
        page.goto(url)
        page.wait_for_function("() => !!navigator.serviceWorker.controller")
        page.locator("#fav1").click()
        expect(page.locator("#fav1")).to_have_attribute("aria-pressed","true")
        page.locator(".language").click()
        page.locator('#languageList [lang="ka"]').click()
        expect(page.locator("html")).to_have_attribute("lang","ka")
        expect(page.locator(".language")).to_have_text("KA")
        page.evaluate("""() => {
            const old = structuredClone(window.seed);
            for (const dish of old.items) delete dish.removalCredits;
            old.items.find(i => i.id === 31).price = 50;
            localStorage.demoConfig = JSON.stringify(old);
        }""")
        worker.write_text(current)
        page.evaluate("async () => { const reg = await navigator.serviceWorker.ready; await reg.update(); }")
        page.locator("#refreshStore").click()
        page.wait_for_url("**/?v=*")
        expect(page.locator(".versionLabel")).to_contain_text("v16.5")
        page.wait_for_function("async () => (await caches.keys()).includes('karalis-demo-v16-5-prices')")
        context.set_offline(True)
        page.reload(wait_until="domcontentloaded")
        expect(page.locator(".language")).to_have_text("KA")
        expect(page.locator("#fav1")).to_have_attribute("aria-pressed","true")
        expect(page.locator(".versionLabel")).to_contain_text("v16.5")
        page.locator("#fav31").locator("..").locator("footer button").click()
        expect(page.locator("#buy")).to_contain_text("50")
        page.locator("#removeBox summary").click()
        page.locator("#removeBox label").first.click()
        expect(page.locator("#buy")).to_contain_text("44")
    finally:
        worker.write_text(current)
        context.close()


def run(engine):
    out = Path("browser-results") / engine
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as playwright:
        browser = getattr(playwright, engine).launch()
        demo = Path(tmp) / "demo"
        demo.mkdir()
        for filename in ("index.html", "manifest.webmanifest", "sw.js", "icon-192.png",
                         "icon-512.png", "share.jpg"):
            shutil.copy(filename, demo)
        shutil.copytree("static", demo / "static")
        with serve(["http.server", "8764", "--bind", "127.0.0.1", "--directory", str(demo)],
                   "http://127.0.0.1:8764/") as url:
            check_marina(browser, url)
            check_launch(browser, url)
            check_telegram_language(browser, url)
            check_demo(browser, url, out)
            check_demo_handoff(browser, url, out)
            if engine == 'chromium':
                check_app_update(browser, url, demo)
        key = secrets.token_hex(32)
        seed = secrets.token_bytes(20)
        with serve(["uvicorn", "backend.server:app", "--port", "8765"], "http://127.0.0.1:8765/",
                   DB=str(Path(tmp) / "orders.db"), ADMIN_KEY=key, ADMIN_KEY_FILE="", ADMIN_TOTP_FILE="", ADMIN_TOTP=base64.b32encode(seed).decode(),
                   REQUIRE_OWNER_OTP="1", BOT_ID="", BOT_TOKEN="", ADMIN_CHAT="") as url:
            check_order(browser, url, key, out, seed)
        browser.close()


if __name__ == "__main__":
    run(sys.argv[1])
