# Forma engineering guide

## Follow a request

The production layout is in [architecture.svg](diagrams/architecture.svg). The Next.js server fetches initial products in `web/app/page.jsx`. The browser refreshes session and feature flags through the shop endpoint. Caddy sends API traffic straight to FastAPI in Compose. In local development Next rewrites handle the same paths. PostgreSQL stores business records. The standalone preview embeds a product snapshot and runs without the server.

## API map

[openapi.json](openapi.json) is a build-time export from FastAPI. It describes request shapes. The table adds session requirements and application behavior that automatic schema extraction omits. Paths below start at the store origin. For browser POST requests send JSON with the configured Origin. Stripe sends signed webhook events separately.

| Method and path | Caller | Behavior |
|---|---|---|
| GET /api/shop | Anyone | Products, current identity and AI/card capability flags |
| POST /api/auth | Anyone | Email, password and optional signup flag. Issues a one-day sid cookie |
| POST /api/logout | Browser | Clears the current session |
| POST /api/chat | Anyone | Up to six recent strings and a query. Returns a suggested reply with filtered IDs or null for local fallback |
| POST /api/style | Anyone | Separate one-shot stylist. Applies a recognized total budget to selected IDs |
| POST /api/orders | Customer | Reserves items and returns an order UUID plus an optional payment URL |
| GET /api/orders | Signed in | Latest 100 orders for the customer, or across customers for staff |
| GET /api/latest-status | Signed in | Latest status for the session owner or null |
| POST /api/webhook | Stripe | Handles completion and expiry for pending card orders |
| POST /api/ship/{oid} | Staff | Advances an eligible order by one step. Refresh before retrying |
| POST /api/restock | Staff | Adds the supplied quantity to a product. The dashboard sends five |
| POST /api/plan | Staff | Calculates a fresh suggestion without saving it as the daily report |
| GET /api/report | Staff | Latest saved report or null |

### Sample checkout body

Use fictional data and a fresh UUID for each new attempt. Reuse the same ID only for a retry of the same unchanged order. Keep prices and totals out of the request.

```json
{
  "id": "18a6ee21-4f28-46f1-a103-958a27f90915",
  "name": "Demo Shopper",
  "phone": "555 010 0100",
  "address": "14 Example Lane, Demo City",
  "items": [{"id": 1, "qty": 1}],
  "payment": "COD"
}
```

On fresh data this buys the Noma Table Lamp for $165, leaving 11. Refresh the orders endpoint to see Confirmed. A stock conflict returns 409. Refresh the catalog and let the shopper review the bag. Input validation can return 422. A 429 asks the shopper to wait. Authentication, style, chat, checkout and plan routes limit requests by path and client IP.

## Data model

See [data-model.svg](diagrams/data-model.svg) alongside [schema.sql](../api/schema.sql). Dashed lines represent application-level lookups or derivations. The schema declares no foreign keys.

- A customer email matches order owners and customer sessions. Staff sessions use a separate staff marker. Session tokens are stored as digests.
- Products carry whole-dollar prices. Each order saves item IDs, names, quantities and prices in a JSONB snapshot. Shipping details are separate JSONB. The API converts dollars to cents for Stripe.
- A transaction locks retries by order ID, processes products in ID order and rolls back the entire basket if any item is unavailable.
- Seven-day demand and current inventory feed daily reports keyed by database date. A database advisory lock coordinates workers. Rate-limit counters are independent of customer records.
- Cart and wishlist stay in the browser. Chat stays in page memory. Do not use real personal data in demos.

## Where to make changes

| Change | Files | Recheck |
|---|---|---|
| Catalog | api/schema.sql, web/public, web/app/store.jsx | Existing rows need explicit updates. Match numbered WebP files, room IDs and featured products |
| Chat | web/app/chat.jsx, api/main.py, api/agents.py | Empty model response, follow-ups, guest and signed-in tracking |
| Fulfillment | api/main.py, web/app/store.jsx | Order transitions, staff actions and payment events |
| Inventory | api/agents.py, api/main.py | Seven-day window, floor and one report per day |
| Visuals | web/app/style.css and layout.jsx | Mobile drawer, desktop navigation and keyboard controls |

The standalone preview is a frozen example. Rebuild or replace it when the storefront changes. Never put credentials into it. To refresh the OpenAPI snapshot from the api directory with dependencies installed, run the following.

```bash
python -c 'import main,json; print(json.dumps(main.app.openapi(),indent=2))' > ../docs/openapi.json
```

## Design and asset notes

The store uses Newsreader for headings, DM Sans for controls, olive #414C38 and paper #FCFBF8. The original AI-generated scene and product contact sheet are in docs/originals. WebP derivatives are served locally. The product photos, store terms and product specifications are fictional. Replace them with verified client assets before launch. The included font licenses cover the documentation fonts. Dependency versions are in the web lockfile and API requirements.

Each diagram includes editable Graphviz DOT and a scalable SVG. From the root, regenerate the diagrams with Graphviz installed.

```bash
for f in docs/diagrams/*.dot; do dot -Tsvg "$f" -o "${f%.dot}.svg"; done
```

Edit docs/Case-study.html and print it with backgrounds enabled, no browser headers or margins, and CSS page size honored. Keep relative folders together. The PDF can be shared independently.
