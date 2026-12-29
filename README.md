[![Karalis · Pizzeria Sardegna](share.jpg)](https://serjay2424.github.io/karalis/)

# Karalis · Pizzeria ordering platform

[**Open the live demo ↗**](https://serjay2424.github.io/karalis/) · [Owner dashboard](https://serjay2424.github.io/karalis/#admin) · [Mobile screenshots](#mobile-experience)

[Source code](#architecture) · [Run the server](#run-the-server) · [Инструкция на русском](docs/setup-ru.md)

**GitHub Pages runs a browser-only demo.** Use fictional details. Orders stay in your browser and no payment or Telegram message is sent.

Karalis lets guests build a pizza and follow an order from the menu to the kitchen. Switch to the owner dashboard in the same browser to see the order arrive, update its status and explore the restaurant’s sales and inventory.

[![Karalis desktop storefront with the Sardinian pizza menu](docs/menu.jpg)](https://serjay2424.github.io/karalis/)

**v14.9** · Python · FastAPI · SQLite · Telegram · HTML · CSS · JavaScript · Web App Manifest · Service Worker · [Changelog](CHANGELOG.md)

## Table service and delivery

[Try table 7](https://serjay2424.github.io/karalis/?table=7) · [Print 12 demo table cards](docs/Karalis-QR.pdf)

Open the dashboard in a second tab in the same browser profile. Place a table order, open **Orders** and accept it in the dashboard. The progress bar updates when the status changes. Each device has its own demo data.

For delivery, select A, B or C on the illustrative map. The fee and estimated time depend on your selection. The zones are fictional and do not use GPS.

| Delivery zones | Table order progress |
| --- | --- |
| ![Demo delivery zones](docs/zones.jpg) | ![Order progress for table 7](docs/tracking.jpg) |

## Try a complete order

1. Open **Margherita** and choose **Diavola** as the other half. Select a 30 cm pizza with a cheese crust. The demo menu prices it at **28 ₾** before delivery.
2. Add it to the cart and choose delivery or pickup. Use the sample contact details. If the restaurant is closed, schedule the order for tomorrow at noon.
3. Submit the demo order and open the [owner dashboard](https://serjay2424.github.io/karalis/#admin) in the same browser. Accept the order and return to **Orders** in the storefront to see the updated status.

## Mobile experience

| Browse the menu | Build a pizza | Review the order |
| :---: | :---: | :---: |
| ![Dark mode with favourites and search](docs/mobile.jpg) | ![Half Margherita, half Diavola with cheese crust](docs/pizza.jpg) | ![Delivery form with sample details](docs/cart.jpg) |

- Search dish descriptions, include or exclude ingredients, and save favourites.
- Adjust the size, dough, crust and toppings with live pricing.
- Reorder at current prices without replacing items already in the cart.
- Review delivery details and totals before submitting. Track the order with an estimated wait time.
- Switch between light and dark themes. The storefront supports English, Italian, Ukrainian, Georgian and Russian.

## Owner dashboard

The dashboard is in Russian. Select **Пример данных** to populate sample orders, then explore order status, courier assignments, recipe costs and sales reports. Open **Конструктор** to change the branding, menu and delivery settings.

![Karalis order dashboard showing sample orders and status filters](docs/admin.jpg)

## Pricing and rewards

- Add Margherita + Limonata or Diavola + Tiramisù to get 10% off each complete pair of standard items. Customised pizzas are priced separately.
- Complete three orders for a 5% loyalty discount or ten for 10%. Only completed customer orders count. Sample dashboard data is excluded.
- The cart compares bundle savings, loyalty and a valid promo code. It applies the largest saving once, before adding delivery.

## Installation and offline use

Open the live demo and use the install option if offered by your browser. On iPhone, use Safari’s Share menu and choose Add to Home Screen. After the first online visit, the service worker can reopen the menu offline. Previously viewed images are cached on demand.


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
python -c "import secrets; print(secrets.token_hex(32))"
```

Set `ADMIN_KEY` in your local `.env` to the generated value. Keep that file private.

```sh
docker compose up --build -d
```

Open the [storefront](http://localhost:8000/) and [admin panel](http://localhost:8000/admin) in separate tabs. Place a pickup order and accept it in the panel. Outside opening hours, choose tomorrow at noon in the store's time zone. Stop with `docker compose down` to retain the database volume.

For Telegram, configure `BOT_TOKEN`, `ADMIN_CHAT` and the HTTPS address of your own FastAPI deployment in `APP_URL`. Run `docker compose --profile telegram up --build -d`. The Pages demo cannot receive bot orders.

This is a single-location pilot. Payment is on receipt. Delivery times are estimates. Before serving customers, configure HTTPS, restrict staff access, test Telegram delivery and verify backups.

## Development and tests

Use Python 3.12 in a virtual environment and Node.js 20 or newer. For a local server without Docker, export the environment variables first and run `python -m uvicorn backend.server:app`. Start the optional worker separately with `python -m backend.bot`.

```sh
python -m pip install -r requirements.txt
python -m unittest
node tests/check_scripts.js
node tests/test_checkout.js
node tests/test_personal.js
node tests/test_tracking.js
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
