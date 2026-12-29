# Karalis releases

## v16.5 · Launch and touch feedback

- Price omitted ingredients across the storefront, checkout and Telegram. Owners can edit the 30 cm credits under **Скидки за ингредиенты**. The 25 cm and 35 cm amounts use 70% and 135% of each credit, rounded to whole currency units. Credits are capped at 40% of the sized base before extras and promotions. Existing server menus without credits keep their prices until configured.

- Animate the brand once per session, with a brief installed-app introduction and reduced-motion support.
- Match pressed states to button shapes and retain keyboard focus indicators.
- Check for updates already installing when the page opens.

## v16.4 · Menu languages

- Show language names in their native scripts, with flag icons and a check mark for the current selection. Keep the compact header and saved preference across updates.

## v16.3 · Release safeguards

- Check tracked files and the Pages artifact for private files and common credential formats.
- Restrict trusted proxy configuration to individual addresses. Keep Telegram transport details out of exceptions.
- Verify that daily snapshots can be restored in isolation before rotating older copies.

## v16.2 · Isolated credentials and backups

- Verify Mini App data with Telegram's Ed25519 production public key and BOT_ID. Clients must supply a signature.
- Restrict bot and owner secrets to their respective containers and verify bot identity and polling settings on startup.
- Add optional time-based two-factor login for owners and daily SQLite snapshots in a network-isolated container.

## v16.1 · Security and deployment

- Enforce explicit actors, stronger administrator credentials, signed Telegram identity validation and a one-hour Mini App session window.
- Apply transactional ordering and booking quotas, normalize phone numbers for overlapping reservations and restrict the container runtime.
- See the migration notes before restarting an existing deployment.

## v16.0 · Reservations and venue operations

- Reserve and cancel tables, set weekly opening hours and override individual dates.
- Issue phone-bound discount codes and reusable gift balances with cancellation refunds.
- Build purchase lists after reservations, export CSV and compare dish margins by period.

## v15.3 · Kitchen capacity and recipe availability

- Show new, accepted and cooking orders with a preview of the kitchen limit.
- Search dishes and ingredients, filter shortages and show missing grams per serving after reservations.

## v15.2 · Order intake and kitchen slips

- Pause ordering, cap concurrent kitchen work and temporarily remove dishes from sale.
- Optionally check recipe stock against active reservations and the complete order.
- Print a prep slip from the kitchen board and upload a custom photo for each product.

## v15.1 · Checkout consistency

- Keep combo prices consistent in Telegram and the storefront and recalculate after cart edits.
- Discard delivery addresses for pickup orders. Ask guests to review the menu if it changed during checkout.
- Preserve draft edits when adding a product in settings. Test menu changes across tabs and delivery completion in Chromium and WebKit.

## v15.0 · Kitchen and reporting

- Track accepted orders and cooking time on a dedicated kitchen display.
- Review hourly demand, daily profit and low stock. Export three Excel XML worksheets.
- Try six menu presets in the setup wizard before saving.

## v14.9 · Mobile delivery and accessibility

- Load smaller versions of the banner and the first four dishes on narrow screens.
- Localise screen reader labels and announce cart feedback.
- Compare three runs of each build in the [mobile audit](https://github.com/serjay2424/karalis/actions/workflows/lighthouse.yml).

## v14.8 · Reliable checkout

- Reuse an order attempt ID after a lost response in the same tab. Preserve the cart if the submitted details conflict with an accepted order.
- Split pricing, stock, checkout and recommendations into separate files.
- Check browser and API price parity. Exercise the guest and operator flows in Chromium and WebKit.

## v14.7 · Order tracking and server sources

- Display estimated wait times and the latest status check. Respect scheduled pickup times.
- Publish the FastAPI server, Telegram worker, Docker configuration and tests alongside the demo.

## v14.4–14.6 · From menu to receipt

- Restore removed items and keep checkout details when returning to the cart.
- Show recently viewed dishes and recommendations. Merge repeat orders with the current cart.
- Split checkout into three steps and show the receipt after confirmation.

## v14.1–14.3 · Mobile navigation

- Return to the full menu from the Karalis logo without losing favourites or cart items.
- Improve long dish titles, pizza previews and safe area spacing on phones.

## v14 · Favourites and Russian localisation

- Give favourite controls a fixed circular shape and a scalable heart in both themes.
- Support Russian and Italian dish names in search, clarify checkout and loyalty messages, and label dashboard actions.

## v13 · Table service and delivery

- Add twelve table links, downloadable QR codes and printable cards.
- Preview delivery fees by zone and track order progress across tabs.

## v12 · Portfolio edition

- Add standard pizza combos, cart suggestions and delivery progress.
- Compare promotions and unlock two loyalty tiers.
- Add mobile navigation, reduced-motion support, installable web app metadata, offline caching and a social preview.
- Refresh desktop and mobile screenshots.

## v11 · Custom orders

- Combine two pizza flavours and add a cheese crust.
- Filter dishes by ingredients and show estimated nutrition.
- Load menu photos close to the viewport.

## v9 · Store setup

- Introduce the business setup wizard and multilingual brand story.

## v8 · Restaurant operations

- Introduce inventory, ingredient costs and expense reporting.
