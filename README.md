# Stockbot

A Node.js stock watcher for Kmart Australia with optional Playwright assistance. It checks one product at a time, rejects ambiguous search results and hands payment to a person.

## Try it offline

Use Node.js 22 and Google Chrome. From the project directory run

    npm ci
    npm test
    node index.js --demo

The demo shows a simulated product changing from OUT to AVAILABLE. The Chrome test intercepts page requests with synthetic HTML, delays the add button and walks through a simulated bag, contact form and delivery. It also checks missing confirmation, disabled controls and blocked pages. These fixtures do not verify current retailer markup.

## Configure

For a new installation, copy config.example.json to config.json and replace the example URL. Keep existing configurations private. Run `node index.js --check` to validate products and timing offline.

Use only where the retailer and service permit automation. Supply an authorized Constructor search key in the CONSTRUCTOR_API_KEY environment variable. Never commit credentials or save card details. Old payment settings are ignored.

- `node index.js` monitors and alerts once per product. To restart after all alerts, run it again.
- `node index.js --live` with checkout.enabled set to true can change your cart and submit contact and delivery information. A fresh Chrome window opens. Optional local user fields are email, firstName, lastName, phone and address. Missing information or an unmatched address needs manual review.
- Verify item, price, quantity, shipping and total yourself. All payment, order submission and OTP steps are manual. Close the window to resume monitoring.

## How it fails safely

Only a unique product ID with explicit national inventory, no preorder flag and a valid price within the per-unit maxPrice qualifies. Inventory may differ at your postcode. The price comes from search and can change in the cart.

Requests are spaced by intervalSeconds across all products (minimum 5 seconds). Increase it to match service limits. Transient failures back off up to maxRetries. Access errors, rate limits and HTTP 503 stop polling. Respect service instructions before restarting.

ADD_TO_BAG means the button could not be identified or clicked. BAG_CONFIRMATION means the bag did not open. VERIFY_ITEM means the expected product link was missing. Check the open page before retrying to avoid duplicates. Multi-unit requests require a quantity dropdown. Changed checkout routes, challenges and unsupported controls require manual review.

Keep config.json, logs, browser profiles and recordings private. This independent project has no retailer affiliation.
