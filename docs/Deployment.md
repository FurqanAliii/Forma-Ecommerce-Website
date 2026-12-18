# Deploy Forma to a VPS

This guide deploys the current project to one Ubuntu LTS VPS using Docker Compose
and Caddy. Caddy is the only public service; it terminates HTTPS and routes
requests to Next.js and FastAPI. PostgreSQL stays on the private Compose network.

> **Before accepting real orders:** Forma is a portfolio store with example
> products and policies. It does not send order emails, calculate tax or shipping
> rates, process refunds, or provide account recovery or staff MFA. Complete the
> readiness checklist at the end of this guide before using real customer data or
> payments.

## 1. Prepare a domain and server

1. Choose a domain or subdomain, for example `shop.example.com`.
2. Create an Ubuntu LTS VPS with enough disk space for the database, backups,
   Docker images, and Caddy certificates. Keep SSH access available.
3. In your DNS provider, point an `A` record for the chosen name to the VPS IPv4
   address.
4. Add an `AAAA` record only if the VPS has working IPv6 connectivity and its
   firewall permits ports 80 and 443 over IPv6. Remove any stale records.
5. Wait for DNS to resolve. From your computer, check:

   ```bash
   dig +short shop.example.com A
   dig +short shop.example.com AAAA
   ```

   The `A` result should be the VPS address. If there is an `AAAA` result, it
   should be the VPS IPv6 address.

## 2. Secure the VPS and install Docker

1. Sign in over SSH using the non-root account supplied by your VPS provider.
2. Update the server:

   ```bash
   sudo apt update
   sudo apt upgrade -y
   ```

3. Install Docker Engine and the Compose v2 plugin by following Docker's
   [official Ubuntu installation guide](https://docs.docker.com/engine/install/ubuntu/).
4. Enable Docker and confirm Compose is available:

   ```bash
   sudo systemctl enable --now docker
   docker compose version
   ```

5. Allow SSH, HTTP, and HTTPS in both the VPS provider firewall and the host
   firewall. For UFW:

   ```bash
   sudo ufw allow OpenSSH
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   sudo ufw enable
   sudo ufw status
   ```

   Do **not** expose PostgreSQL port 5432, FastAPI port 8000, or Next.js port
   3000 to the public internet.

## 3. Get the project onto the server

1. Install Git if it is not already available:

   ```bash
   sudo apt install -y git
   ```

2. Clone the repository into a stable directory. Replace the placeholder with
   your repository URL:

   ```bash
   sudo mkdir -p /opt/forma
   sudo chown "$USER":"$USER" /opt/forma
   git clone YOUR_REPOSITORY_URL /opt/forma
   cd /opt/forma
   ```

3. If the repository is private, configure a deploy key or another read-only
   Git credential on the server. Never put a Git token in the repository URL or
   commit it to the project.
4. Confirm the deployment directory contains `compose.yaml`, `Caddyfile`,
   `init.sh`, `.env.example`, and the `api/` and `web/` directories.

## 4. Create the production environment file

1. Create a private `.env` file from the example:

   ```bash
   umask 077
   cp .env.example .env
   chmod 600 .env
   ```

2. Generate three different random values. Run this command three times and
   keep each result private:

   ```bash
   openssl rand -hex 32
   ```

3. Edit `.env`:

   ```bash
   nano .env
   ```

4. Set the required values:

   ```dotenv
   STORE_URL=https://shop.example.com
   DB_PASSWORD=PASTE_A_UNIQUE_RANDOM_VALUE
   APP_PASSWORD=PASTE_A_DIFFERENT_RANDOM_VALUE
   ADMIN_PASSWORD=PASTE_A_THIRD_RANDOM_VALUE
   ```

   - `STORE_URL` must be the exact public origin: `https://` plus the hostname,
     with no path and no trailing slash.
   - `DB_PASSWORD` is the PostgreSQL administrative password.
   - `APP_PASSWORD` is the separate password for the API's `shop` database role.
   - `ADMIN_PASSWORD` is the staff sign-in password. Use a long random value.
     The staff email is `admin@forma.store`.

5. Leave optional keys blank for the initial launch:

   ```dotenv
   GEMINI_API_KEY=
   STRIPE_SECRET_KEY=
   STRIPE_WEBHOOK_SECRET=
   ```

   Add optional integrations after the base store is working. Do not put secrets
   in `NEXT_PUBLIC_*` variables, source files, screenshots, or chat messages.

6. Save the file, exit the editor, and verify only its permissions, not its
   contents:

   ```bash
   stat -c '%A %n' .env
   ```

   The permissions should be `-rw-------`.

7. Keep `.env` out of Git and make a secure, separate record of the values.
   Changing `APP_PASSWORD` in `.env` after the database volume has been
   initialized does not automatically change the password already stored in
   PostgreSQL.

## 5. Check configuration and start services

1. Validate the Compose file without printing its resolved secrets:

   ```bash
   docker compose config --quiet
   ```

   Fix any missing required variable before continuing.

2. Build the application images and start the services:

   ```bash
   docker compose up -d --build
   ```

3. Check that the services started:

   ```bash
   docker compose ps
   ```

4. Inspect startup logs if any service is restarting or unhealthy:

   ```bash
   docker compose logs --tail=100 db api web edge
   ```

5. Caddy obtains and renews HTTPS certificates automatically when DNS points to
   this server and ports 80 and 443 are reachable. Give it a minute, then check
   the `edge` logs:

   ```bash
   docker compose logs --tail=100 edge
   ```

6. Open `https://shop.example.com` in a browser. Do not use the server IP as the
   store origin.

## 6. Verify the deployment before launch

1. Check that HTTPS serves the storefront:

   ```bash
   curl -I https://shop.example.com
   ```

2. Check that the catalog API returns successfully:

   ```bash
   curl -fsS https://shop.example.com/api/shop
   ```

   The response should include the example products. It should not include
   credentials.

3. In a staging deployment, use fictional customer details to check:
   - Product images, category filters, search, wishlist, and shopping bag.
   - Account creation, sign-in, sign-out, and customer-only order tracking.
   - A cash-on-delivery order, inventory decrement, and staff status updates.
   - Restarting the stack without losing database records.
4. Sign in to the staff dashboard with `admin@forma.store` and the
   `ADMIN_PASSWORD` from `.env`. Change the generated password if it has been
   shared or exposed.
5. Check the browser console and service logs. Resolve errors before using the
   deployment for real orders.

## 7. Enable Gemini (optional)

1. Create a Gemini API key in
   [Google AI Studio](https://aistudio.google.com/app/apikey).
2. Add it to the server's `.env` as `GEMINI_API_KEY`. Optionally set
   `GEMINI_MODEL`; otherwise the app uses `gemini-flash-latest`.
3. Rebuild and restart the API:

   ```bash
   docker compose up -d --build api
   ```

4. Ask Mira a few known questions and review the replies. Gemini calls can incur
   charges. The app sends the shopper's prompt, recent chat turns, and relevant
   catalog or aggregate inventory data to Google. Do not invite customers to
   submit personal or payment information in chat.

## 8. Enable card checkout (optional)

1. Start with Stripe **test-mode** credentials.
2. Set both `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in `.env`. The app
   enables card checkout only when both values are present.
3. In Stripe, register this HTTPS webhook endpoint:

   ```text
   https://shop.example.com/api/webhook
   ```

4. Subscribe to `checkout.session.completed` and
   `checkout.session.expired`.
5. Recreate the API service:

   ```bash
   docker compose up -d --build api
   ```

6. Test successful payment, expiry, duplicate webhook delivery, failed redirects,
   and inventory reconciliation in staging. Do not use live payment credentials
   until these cases and the business's refund process have been reviewed.

## 9. Back up and maintain the deployment

### Database backups

1. Create a database dump from the PostgreSQL container:

   ```bash
   docker compose exec -T -u postgres db pg_dump -d forma > "forma-$(date +%F).sql"
   ```

2. Copy backups to encrypted storage outside the VPS. A backup left only on the
   same disk is not sufficient.
3. Schedule regular backups, monitor that each one completes, and periodically
   restore one to a separate staging database. Do not test restoration on the
   live database.

### Updates

1. Make a backup before updating.
2. Fetch the intended release and inspect its changes:

   ```bash
   git pull --ff-only
   ```

3. Build and recreate the services:

   ```bash
   docker compose up -d --build
   docker compose ps
   ```

4. Review the API and edge logs, then repeat the staging smoke tests.
5. This project currently initializes tables at API startup and does not include
   versioned database migrations. Do not deploy schema changes to an existing
   database without adding and testing a migration first.

### Logs and shutdown

- Follow live logs with `docker compose logs -f --tail=100 api edge`.
- Stop services without deleting persistent data with `docker compose down`.
- **Never use `docker compose down -v` for a deployment you want to keep.** The
  named `pg` volume contains database data and the `certificates` volume contains
  Caddy's certificate data.

## 10. Production-readiness improvements

Before accepting real customer information or payments, plan and test these
items for the actual business:

- Replace fictional products, product claims, contact details, and policy text.
- Define tax, delivery-zone, fulfillment, return, cancellation, refund, and
  chargeback procedures. The current app does not calculate tax or shipping.
- Add email verification, password recovery, staff MFA, individual staff roles,
  and an audit log. Staff currently share one configured account.
- Add order confirmation and shipping notifications, support procedures, and
  data-retention rules.
- Set up uptime alerts, disk monitoring, off-site backup monitoring, and a
  documented restore drill.
- Review dependencies, accessibility, load handling, privacy, and payment
  reconciliation before enabling live checkout.
