# Forma • Furniture & Objects

A portfolio store built with Next.js, FastAPI and PostgreSQL. The included products, imagery, prices in USD, brand, support address, warranty and delivery terms are examples. Use fictional customer data for demonstrations.

## Start locally with Docker Compose

Requires Docker with Compose v2, ports 80 and 443 free and an internet connection for the initial build. From the folder containing compose.yaml, run the following once in Bash to create a private configuration.

```bash
test ! -e .env && (
  umask 077
  sed -e "s/^DB_PASSWORD=.*/DB_PASSWORD=$(openssl rand -hex 24)/" \
      -e "s/^APP_PASSWORD=.*/APP_PASSWORD=$(openssl rand -hex 24)/" \
      -e "s/^ADMIN_PASSWORD=.*/ADMIN_PASSWORD=$(openssl rand -hex 24)/" .env.example > .env
)
docker compose up -d --build
docker compose logs -f api
```

Open http://localhost after startup. Use the exact configured origin. The first database boot creates a separate shop role. Changing the password variables later does not rotate existing database credentials. Keep .env private and back it up separately. Stop with `docker compose down`. Preserve the named data volumes.

To enable Gemini responses, create an API key in [Google AI Studio](https://aistudio.google.com/app/apikey), set `GEMINI_API_KEY` in `.env`, then run `docker compose up -d --build` again. `GEMINI_MODEL` is optional and defaults to `gemini-flash-latest`. Leave the key blank for offline catalog rules.

## Client demo

1. Try the sofa hotspot, room filters, search, wishlist and bag. The last two persist per browser, independent of accounts.
2. Open Chat with Mira and ask for “Walnut under $500”. With no provider key the store uses local keyword matching. The chat server filters model product IDs against available inventory. Budget matching in AI chat is advisory. Review generated text for accuracy.
3. Add a product and create an account with a valid email format and a password of at least twelve characters. Select cash on delivery. Reopen My orders to refresh the status.
4. In another browser profile use the Account icon to sign in as admin@forma.store with ADMIN_PASSWORD from .env. Review the latest daily report, run an updated plan, add stock, mark the order shipped and then delivered. The +5 button updates actual inventory immediately. Only use it for received goods.
5. The automatic worker checks hourly for a missing daily report, starting on API boot. It recommends two weeks of supply based on the last seven days, with a six-unit floor. To see an example, order seven units of a single product in a fresh demo and rerun the agent. It never buys anything.

## Services and deployment

For an end-to-end VPS walkthrough, see [docs/Deployment.md](docs/Deployment.md).

- Caddy routes /api/* directly to the internal FastAPI service and other requests to Next.js. Only Caddy publishes ports. Keep the API private and ensure the trusted edge overwrites X-Real-IP. Next rewrites also support running the two development processes locally.
- For a VPS, point your domain at the server, allow inbound HTTP and HTTPS, and set STORE_URL to the exact https origin without a path or trailing slash. Rerun Docker Compose. Check TLS, order placement and logs on staging. Keep the certificates volume. Configure database backups, restore drills, uptime alerts and log retention.
- Set GEMINI_API_KEY and optionally GEMINI_MODEL in .env for model-assisted styling, chat and stock summaries. Model calls send the shopper prompt, recent conversation and catalog or aggregate stock data to Gemini without storing the interaction for later retrieval. Limit spending at the provider. Daily reports can trigger paid calls when stock needs attention. If unavailable, deterministic rules remain active.
- Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET together to show card checkout. Start with test credentials. Register the HTTPS /api/webhook endpoint for checkout.session.completed and checkout.session.expired. Verify successful payment, expiry, retries and inventory reconciliation in staging. Only signed events can transition pending card orders. Closing the payment page leaves stock reserved until the expiry webhook. Use a dedicated endpoint for this store.
- Recreate services after configuration changes. Never put provider secrets in Next public variables.

## Development without Docker

Use Python 3.12, Node 24 and a running local PostgreSQL database with a `forma` database and a `shop` role that can create tables in its schema. The schema and nine seed records initialize on API startup. For future schema changes add versioned migrations before updating an existing database.

`APP_PASSWORD` in `.env` is used by Docker Compose to initialize the `shop` role. When running Uvicorn directly, `.env` is not loaded automatically: set `DATABASE_URL` to the password already configured for your local PostgreSQL `shop` role.

```bash
cd api
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export DATABASE_URL='postgresql://shop:YOUR_PASSWORD@127.0.0.1/forma'
export STORE_URL=http://localhost:3000
export ADMIN_PASSWORD="$(openssl rand -hex 24)"
# Optional: uncomment and add a Google AI Studio key to enable Gemini.
# export GEMINI_API_KEY='your-gemini-api-key'
uvicorn main:app --reload
```

In a second terminal, from the project root, run `cd web && npm ci && npm run dev`. Open http://localhost:3000. Use `npm run build && npm start` instead when running the frontend in production mode. Set `GEMINI_MODEL` in the API environment to select a different Gemini model.

For tests use a **fresh disposable database** with DATABASE_URL set to it. From api with the virtual environment active run `pip install pytest && TEST_DB=yes python -m pytest -q`. Tests create customers and orders. Leave provider keys unset. The browser walkthrough in tests/browser.py also creates demo data. Use a separate fresh local instance at http://localhost:3000 with the same ADMIN_PASSWORD in the test process. Install Playwright with `pip install playwright && playwright install chromium` then run `python tests/browser.py` from the project root.

## Before real customer use

This is a portfolio build. The production Next build, local PostgreSQL API and COD browser flow were exercised. Docker Compose, public TLS, real provider billing, Stripe and live model responses still need staging verification.

- Replace sample policies, catalog and contact details. Define delivery zones, taxes, returns, refunds and fulfillment. No emails, shipping labels or tax calculations are sent or generated.
- Add email verification, recovery, staff MFA, individual staff roles and an audit log. Staff currently use a single configured account. Review session expiry, edge limits, CSP and data retention with an independent security review.
- Check dependencies, accessibility, concurrent load and recovery before accepting payments. Prepare reconciliation for webhook outages and failed payment redirects. The dashboard shows the latest 100 orders. Catalog editing beyond restocking currently uses database changes.

## Mira shopping chat

Open **Chat with Mira** in the bottom corner. Ask “Lamps under $300”, then “under $180”. Tap a suggestion and use **Back to chat**. Try “delivery kitni hai?” or **Track my order**. The latter looks up the latest order status for the current customer only, without calling the model. Sign-in is required for tracking.

Chat keeps up to 30 turns in page memory. New chat, a reload or an account change clears the transcript. In AI mode the latest question and up to three prior non-tracking turns are sent to Gemini along with available products. Avoid entering personal information. Model replies are read-only and cannot place or change orders. With no key, the preview and full app use rules for common English and Roman Urdu prompts, product filtering and FAQs. They cannot answer arbitrary questions. Set GEMINI_API_KEY in .env and recreate the API service to enable generative answers. The standalone HTML preview always uses local matching.
