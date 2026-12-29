# Karalis · Online ordering for a pizzeria

[**Try the menu**](https://serjay2424.github.io/karalis/) · [**Open the dashboard**](https://serjay2424.github.io/karalis/#admin) · [**Обзор на русском**](docs/overview-ru.md) · [Run locally](#run-the-server)

Karalis connects a guest’s order to a restaurant’s kitchen queue. Guests can split a pizza between two flavours, see the price as they customise it and follow its preparation. Staff can accept orders, assign deliveries and review sales and ingredient costs.

[![Karalis storefront with the menu, search and pizza selection](docs/tour-menu.jpg)](https://serjay2424.github.io/karalis/)

**Try both sides in the same browser.** The public demo stores orders on your device and uses sample contacts. It sends no orders, payments or Telegram messages to a restaurant.

## Reservations and restaurant operations

Book a 90-minute table from the menu or use the owner dashboard to manage reservations, weekly hours and special dates. Issue a one-use discount or a gift certificate, then paste the code at checkout. In the demo the guest number is `000000000`.

The inventory screen builds a purchase list from available stock after reservations. Analytics shows gross profit by dish for completed orders with cost snapshots. [Setup and limitations in Russian](docs/setup-ru.md).

## Follow one order

| 1 · Build a pizza | 2 · Review the total | 3 · Track preparation |
| :---: | :---: | :---: |
| ![Margherita and Diavola split pizza](docs/tour-pizza.jpg) | ![Pickup order with a cheese crust](docs/tour-review.jpg) | ![Status after the operator accepts the order](docs/tour-tracking.jpg) |

1. In the [menu](https://serjay2424.github.io/karalis/), choose **Margherita** and set the second half to **Diavola**. Keep the 30 cm size and add a cheese crust. The sample price is **28 ₾**.
2. Choose pickup, submit the test order and open tracking. Leave the order open.
3. In a second tab, open the [dashboard](https://serjay2424.github.io/karalis/#admin). Click **Принять заказ** on your ticket. Return to the first tab to see the status change.

The storefront supports English, Georgian, Italian, Russian and Ukrainian. Staff controls are in Russian.

## Behind the counter

Select **Пример данных** to populate the dashboard with fictional orders. Use **Аналитика** to review completed sales, filter by date and export a CSV. **Склад и расходы** shows stock, recipes and expenses.

| Order queue | Sales report |
| :---: | :---: |
| [![Order queue with status and courier controls](docs/tour-queue.jpg)](docs/tour-queue.jpg) | [![Sample sales by date and payment method](docs/tour-report.jpg)](docs/tour-report.jpg) |

## Adapting Karalis to a restaurant

| Workflow | What you can try on GitHub Pages | What the server adds |
| --- | --- | --- |
| Menu | Edit the brand, city, hours and dishes in **Конструктор** and **Меню и город** | Shared restaurant settings and an admin key |
| Ordering | Test pickup, illustrative delivery zones and [table 7](https://serjay2424.github.io/karalis/?table=7) | Website and optional Telegram orders saved in SQLite |
| Operations | Run both sides in one browser and inspect sample reports | Separate access for the operator, kitchen and courier |
| Checkout | Compare combo, loyalty and promo discounts | Server-side price checks, duplicate order protection and stock reservations |

[Print the 12 demo table cards](docs/Karalis-QR.pdf) · [View delivery zones](docs/zones.jpg) · [Russian setup guide](docs/setup-ru.md)

The QR cards point to the public demo. Reissue them for a real venue. Delivery times are estimates. Payment is on receipt. The project targets one location.

**v16.4** · Python · FastAPI · SQLite · JavaScript · Docker Compose · Telegram Mini App

## Verification

[Automated tests](https://github.com/serjay2424/karalis/actions/workflows/test.yml) · [Mobile Lighthouse reports](https://github.com/serjay2424/karalis/actions/workflows/lighthouse.yml) · [Changelog](CHANGELOG.md)

Playwright checks the storefront in Chromium and WebKit, including both themes, five languages and order updates between two tabs. The browser and server pricing test compares 2,695 configurations for the sample menu. Lighthouse measures a local build on a GitHub runner. Scores vary by run.

## Architecture

| Directory | Responsibility |
| --- | --- |
| [frontend](frontend/) | HTML, CSS and plain JavaScript shared by the storefront and the owner dashboard |
| [backend](backend/) | FastAPI routes, SQLite transactions, stock, reporting, Telegram worker and operator commands |
| [static](static/) | Product photography shared by the demo and FastAPI |
| [tests](tests/) | Python API tests, bot tests with simulated Telegram calls and JavaScript behaviour checks |

The storefront calls FastAPI over HTTP. The Telegram polling worker imports the same order logic and shares the SQLite database with the web process. The bot is optional. [business.json](business.json) and [pantry.json](pantry.json) seed a new installation. Existing stores keep their settings in the database.

## Run the server

Clone the repository and run these commands from its root with Docker Compose installed.

```sh
git clone https://github.com/serjay2424/karalis.git
cd karalis
cp .env.example .env
python -m backend.provision admin
```

Before upgrading an existing Docker volume, see [security and migration notes](docs/security-ru.md).

Open `secrets/admin_key` privately to sign in. Keep this directory out of source control. To enable owner two-factor login run `python -m backend.provision otp`, enroll the secret in an authenticator and use `docker compose -f compose.yaml -f compose.otp.yaml` for every Compose command.

```sh
docker compose up --build -d
```

Open the [storefront](http://localhost:8000/) and [admin panel](http://localhost:8000/admin) in separate tabs. Place a pickup order and accept it in the panel. Outside opening hours, choose tomorrow at noon in the store's time zone. Stop with `docker compose down` to retain the database volume.

For Telegram, run `python -m backend.provision bot` locally. Set the displayed numeric `BOT_ID`, private `ADMIN_CHAT` and HTTPS `APP_URL` in `.env`. Only the worker mounts the bot token. Run `docker compose --profile telegram up --build -d`. The Pages demo cannot receive bot orders.

This is a single-location pilot. Payment is on receipt. Delivery times are estimates. Before serving customers, configure HTTPS, restrict staff access, test Telegram delivery and verify backups.

## Development and tests

Use Python 3.12 in a virtual environment and Node.js 20 or newer. For a local server without Docker, export the environment variables first and run `python -m uvicorn backend.server:app`. Use `ADMIN_KEY_FILE` and optionally `ADMIN_TOTP_FILE` for the web service. Start the optional worker separately with `python -m backend.bot` and `BOT_TOKEN_FILE` in its own environment. Set `BOT_ID` and `ADMIN_CHAT` in both.

```sh
python -m pip install -r requirements.txt
python -m unittest
node tests/check_scripts.js
node tests/test_checkout.js
node tests/test_personal.js
node tests/test_tracking.js
node tests/test_operations.js
```

The Python suite also runs the storefront pricing code in Node.js and compares it with the server for every menu item, pizza size, dough, topping combination and crust, plus pairs of pizza halves. This test is skipped when Node.js is unavailable.

## Build the demo

The committed [index.html](index.html) is generated. Register new storefront scripts in `frontend/index.html`. The demo builder reads the same script order. Edit the sources in `frontend/` and rebuild from the project root. The web build uses the photos in `static/`. The standalone file embeds them.

```sh
python demo.py index.html --web
python demo.py Karalis.html
```

Keep the public demo separate from a running server and its private data. Never commit an environment file, a working database or backups.

## Browser tests

GitHub Actions exercises the generated demo and a temporary FastAPI server in Chromium and WebKit. Each run saves screenshots for seven days. The mobile viewports simulate touch input. The tests check layout dimensions and customer actions without comparing screenshots pixel by pixel.

Run from the project root with ports 8764 and 8765 available.

```sh
python -m pip install -r requirements.txt playwright==1.56.0
python -m playwright install --with-deps chromium webkit
python -m tests.browser chromium
python -m tests.browser webkit
```

Results are saved in `browser-results/`. The tests use a disposable database and generated administrator key. Telegram delivery is disabled.

## Mobile audit

The Lighthouse workflow alternates three mobile runs each for the current demo and the pre-optimization baseline (commit d481f83) on one runner. The summary shows medians. For a new repository, update the baseline ref in .github/workflows/lighthouse.yml. Read the job summary for scores or download the HTML and JSON reports from Actions within seven days. Hosting, cache state and device speed affect results.

For screens up to 480 CSS pixels, the banner uses `static/hero-mobile.webp` and the first four menu photos use `static/1-small.webp` through `static/4-small.webp`. When replacing these photos, update both sizes, rebuild the demo and bump the cache version in `sw.js`. Set the canonical and social URLs in `frontend/head.html` for your deployment.
