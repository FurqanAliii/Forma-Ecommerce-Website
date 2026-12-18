# A four-minute portfolio walkthrough

Use an empty demo database, two separate browser profiles and fictional details. Follow README.md first. Keep the Gemini and Stripe keys blank for a predictable demo. For an offline presentation use the first two steps and the case study for the remaining workflows.

| Time | Demonstrate | What the viewer should see |
|---|---|---|
| 0:00 | Open the sofa hotspot and save the piece. Browse the living room filter. | A $1,890 Cove Sofa with dimensions and a wishlist entry |
| 0:40 | Ask Mira “Lamps under $300”, then “under $180”. Open Noma and return to chat. Ask “delivery kitni hai?” | Two options narrow to one $165 lamp. The assistant responds about delivery in Roman Urdu |
| 1:25 | Add the Noma lamp, register at checkout and place a cash order. Choose Track my order. | Confirmed status for this customer. Stock falls from 12 to 11 |
| 2:15 | Sign in as staff in the second profile. Mark shipped. Reopen My orders as the customer. | Both views show Shipped. Staff can then mark it Delivered |
| 3:00 | On fresh chair stock, place a separate COD order for seven Cove Lounge Chairs. Run the staff restock agent. | A 14-unit target minus five on hand produces a nine-unit suggestion. No purchase is sent |
| 3:40 | Show the orders and Mira diagrams. | Explain duplicate retries, private status lookup and which integrations require staging |

## Verification record • 17 December 2026

The local verification used PostgreSQL 16, FastAPI, the Next.js production build and Chromium. The browser run used an environment-specific launch configuration. See tests/browser.py for the portable walkthrough. Run tests against separate disposable databases to avoid changing demo results.

| Check | Observed result |
|---|---|
| test_orders | Concurrent matching requests decrement once, a failed line rolls back stock, customer histories stay separate |
| test_stylist | Catalog fallback matches in-stock items within the example budgets |
| test_model_budget | Simulated style suggestions are deduplicated and budget checked |
| test_restock | Five units sold and two left produce eight suggested units |
| test_chat_context | Simulated response retains the available product and drops unavailable, duplicate and unknown IDs |
| Browser flow | Passed chat refinement, Roman Urdu shipping, guest prompt, customer signup, COD, tracking, staff plan, shipment and delivery |

All five pytest cases passed. The run reported two dependency deprecation warnings involving the AnyIO pytest plugin and Starlette TestClient. Review those warnings before upgrading the test dependencies. The browser flow also passed. These results cover specific examples. The demo script above uses different products for presentation.

## Staging checklist

- [ ] Build Compose on the target host. Verify the store origin, TLS, startup order and persisted data after restart.
- [ ] Test Stripe in test mode. Verify completion, expiration, repeat events, refund handling and reconciliation of abandoned payments.
- [ ] Evaluate real model responses in English and Roman Urdu against a fixed question set. Check prices manually, review provider costs and confirm the fallback with keys removed.
- [ ] Run keyboard and screen-reader checks, narrow mobile layouts and concurrent order tests at the expected traffic level.
- [ ] Replace policies, prices, taxes, delivery zones and support contact. Define ownership for refunds, order emails and data retention.
- [ ] Add account recovery, email verification and individual staff access controls. Complete independent security review and a backup restoration drill.

## Suggested measurements after deployment

Count distinct shopping sessions that open a suggested item divided by sessions shown suggestions. For checkout completion, divide unique paid or confirmed orders by distinct checkout attempts. Group retries by order UUID. Review results by device and payment method, with a defined time window and consent policy. No real customer results are claimed.
