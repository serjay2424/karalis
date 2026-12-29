[![Karalis · Pizzeria Sardegna](share.jpg)](https://serjay2424.github.io/karalis/)

# Karalis · Pizzeria ordering demo

[**Open the live demo ↗**](https://serjay2424.github.io/karalis/) · [Owner dashboard](https://serjay2424.github.io/karalis/#admin) · [Mobile screenshots](#mobile-experience)

Karalis lets guests build a pizza and follow an order from the menu to the kitchen. Switch to the owner dashboard in the same browser to see the order arrive, update its status and explore the restaurant’s sales and inventory.

[![Karalis desktop storefront with the Sardinian pizza menu](docs/menu.jpg)](https://serjay2424.github.io/karalis/)

**v13** · HTML · CSS · JavaScript · Web App Manifest · Service Worker · [Changelog](CHANGELOG.md)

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
- Repeat a previous order at current prices.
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

## How it works

The storefront and owner dashboard share browser storage on the same origin. HTML, CSS and application logic ship together in `index.html`. The `static` directory holds the menu photography. The service worker prefers the network for the page and the cache for images. Screenshots in `docs` are for this README only.

## Run locally

This repository contains the static portfolio demo. It uses HTML, CSS and JavaScript with WebP images loaded as they approach the viewport. No build step or API keys are required.

```sh
git clone https://github.com/serjay2424/karalis.git
cd karalis
python -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://localhost:8000/). Keep the project directory structure intact.

> **Demo only.** Orders and settings stay in this browser. The dashboard is open for evaluation. Use fictional contact details. No real orders, payments or Telegram messages are sent. Nutrition and allergen information is illustrative.
