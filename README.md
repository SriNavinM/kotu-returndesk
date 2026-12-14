# KOTU ReturnDesk

A returns system for KOTU's online school-uniform store. Parents log in with their mobile number, see their orders, request a return and track it, with the refund and its GST breakdown worked out in integer paise.

**Status:** the customer side is built and tested: Shopify order webhook, parent and staff login, my orders, lodging a return with the GST refund, and a mobile parent portal. The staff workflow, courier rates, Razorpay refund and Docker images for the API and portal are not built yet (see [Not built yet](#not-built-yet)).

## Tech stack

| Part | Technology |
|---|---|
| API | Node.js 22+, Express 5, `pg`, `jsonwebtoken`, `bcryptjs` |
| Database | PostgreSQL 16 (Docker) |
| Parent portal | React 19, Vite |
| Tests | Node's built-in test runner (`node --test`); the kit's pytest smoke tests |

## Run it locally

You need **Node.js 22 or newer**, **Docker Desktop** and **Python 3.10+** (only for the mock services and the public tests).

**1. Start the database**

```bash
docker compose up -d db
```

**2. Start the API** (port 8000)

```bash
cd backend
cp .env.example .env        # Windows PowerShell: copy .env.example .env
npm install
npm run dev
```

On start it waits for Postgres, runs the migrations and creates the three staff users. Check it with `curl http://localhost:8000/api/health`, which returns `{"status":"ok"}`.

**3. Start the mock services** (port 9100, in another terminal, from the repo root)

```bash
python candidate-kit/mocks/mock_server.py --port 9100
```

**4. Start the parent portal** (port 3000, in another terminal)

```bash
cd web
npm install
npm run dev
```

Open http://localhost:3000. The portal forwards `/api` requests to the API on port 8000.

**5. Add demo orders and log in**

```bash
cd backend
npm run demo-order
```

This sends two signed orders for mobile **9876543210**, the way Shopify would. Log in to the portal with that number and OTP **123456** (every OTP is `123456` when `APP_ENV=test`).

### Staff test accounts

Created automatically on first start. Passwords are stored as bcrypt hashes.

| Email | Password | Role |
|---|---|---|
| support@kotu.test | Support@123 | SUPPORT |
| warehouse@kotu.test | Warehouse@123 | WAREHOUSE |
| admin@kotu.test | Admin@123 | ADMIN |

## Configuration

`backend/.env.example` lists every variable. Copy it to `backend/.env` (git ignores it). No real secrets are committed.

| Variable | Purpose |
|---|---|
| `PORT` | API port (default 8000) |
| `DATABASE_URL` | Postgres connection string |
| `APP_ENV` | `test` makes every OTP `123456` |
| `SHOPIFY_WEBHOOK_SECRET` | HMAC secret for Shopify webhooks. If empty, every webhook is rejected. |
| `JWT_SECRET` | Signs login tokens. If empty, a random secret is generated at each start. |
| `COURIER_ITHINK_URL`, `COURIER_SHIPDELIGHT_URL`, `RAZORPAY_API_URL` | Mock service URLs (read, but not used until the staff features are built) |

## Tests

**Unit tests** (GST refund maths, phone normalisation, rupee-to-paise conversion): 14 tests.

```bash
cd backend
npm test
```

**Public smoke tests** from the kit (API on 8000 and mocks on 9100 must be running):

```bash
cd candidate-kit/public_tests
pip install -r requirements.txt
pytest -q
```

Current result: **3 of 5 pass** (health, webhook + customer login, lodging a return). The other two need the staff routes, which are not built yet.

## API implemented

All paths, fields, status codes and error codes follow `candidate-kit/API_CONTRACT.md`. Every error has the shape `{"error": {"code": "...", "message": "..."}}`.

| Method and path | Who | Notes |
|---|---|---|
| `GET /api/health` | anyone | |
| `POST /api/webhooks/shopify/orders` | Shopify (HMAC) | Signature check, validation, duplicate detection, upsert |
| `POST /api/auth/otp/request` | anyone | `422 INVALID_PHONE` |
| `POST /api/auth/otp/verify` | anyone | `401 INVALID_OTP` |
| `POST /api/auth/staff/login` | anyone | `401 INVALID_CREDENTIALS` |
| `GET /api/me/orders` | customer | Lines with `returnable_quantity`, `eligible`, `ineligible_reason` |
| `POST /api/tickets` | customer | Needs `Idempotency-Key`. Validates, calculates refund and GST, saves. |
| `GET /api/tickets/{id}` | customer (own) or staff | Someone else's ticket is `404 TICKET_NOT_FOUND` |
| `POST /api/tickets/quote` | customer | **Extra.** Same checks and refund maths without saving; used by the portal's review screen. |
| `GET /api/me/tickets` | customer | **Extra.** The customer's returns, newest first. |

## Project structure

```
backend/
  migrations/001_init.sql   database schema
  scripts/demo-order.js     sends signed demo orders
  src/
    server.js               startup: wait for DB, migrate, seed, listen
    app.js                  routes and middleware
    config.js  db.js  migrate.js  seed.js
    errors.js               ApiError and the JSON error handler
    auth.js                 JWT signing, authenticate, requireRole
    lib/                    gst, money, phone, shopifyHmac, validate
    services/               orders (webhook payload), tickets (returns)
    routes/                 webhooks, auth, customer
  test/                     unit tests
web/src/
  api.js  router.js  format.js  components.jsx
  pages/                    Login, Orders, NewReturn, Returns, Ticket
candidate-kit/              the assignment kit (contract, mocks, public tests)
docker-compose.yml          PostgreSQL
```

## Decisions

Where the contract is silent, these are the choices made:

- **Tokens:** JWT signed with HS256, valid for 12 hours. Verification accepts only HS256, so `alg: none` tokens are rejected.
- **Bad JSON body:** `400 INVALID_JSON` on normal routes; `400 INVALID_PAYLOAD` on the webhook.
- **Webhook:** the signature is checked before the body is parsed. A delivery without `X-Shopify-Webhook-Id` is processed without duplicate detection. A pincode must be 6 digits. Lines removed from an updated order are deleted unless a ticket refers to them. A line id that belongs to a different order is rejected.
- **OTP in test mode:** `123456` is accepted for any valid number, even without a prior request.
- **OTP outside test mode:** a random 6-digit code is stored hashed, expires after 5 minutes and allows 5 wrong attempts. More than 5 requests in 10 minutes gives `429 TOO_MANY_REQUESTS`. No SMS provider is connected; in local development the code is printed in the API log.
- **OTP verify with an invalid phone:** `422 INVALID_PHONE`, the same as the request endpoint.
- **Return window:** a line is outside the window when more than 15 × 24 hours have passed since `delivered_at`. Exactly 15 days is still inside.
- **Lodging a return, order of checks:** request shape (`422 VALIDATION_ERROR`) → order exists and belongs to the customer (`404 ORDER_NOT_FOUND`) → every line is in that order (`422 VALIDATION_ERROR`) → delivered and inside the window → quantity within the returnable quantity.
- **The same line listed twice** in one request is added together, so splitting a line can't get around the returnable limit.
- **Idempotency-Key** is scoped to the customer. Repeating a key returns the original ticket with `200`, even if the body differs.
- **Concurrency:** ticket creation takes a per-customer database lock, so two parallel requests can't return more units than were bought.
- **GST:** `product_type` and `province_code` are compared case-insensitively (`belt` counts as `BELT`).
- **Extra response fields:** tickets also include `order_name`, `customer_phone`, `note`, `updated_at` and a status `history`; my-orders lines include `unit_price_paise`; orders include `return_window_ends_at`.
- **Money in the portal** is formatted from integer paise without floating point.

## Not built yet

- Staff ticket list and status transitions (contract §7)
- Courier rate comparison (§8)
- Razorpay refund (§9)
- Docker images for the API and the portal, so `docker compose up --build` starts everything; currently it starts only PostgreSQL
- A real SMS provider for OTPs
- Automated tests for the portal
