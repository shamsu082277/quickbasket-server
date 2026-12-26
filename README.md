# QuickBasket API

QuickBasket is a Node.js, Express, TypeScript, and MongoDB API for hyperlocal grocery shops, catalogue and inventory management, carts, orders, Stripe payments, analytics, and catalogue-grounded grocery recommendations.

## Run locally

Requirements: Node.js 20+ and MongoDB. Configure `.env` from `.env.example`, then run:

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Set `MONGODB_URI` to a reachable MongoDB instance and replace `JWT_SECRET` with a random secret of at least 32 characters. `npm run build` compiles TypeScript, `npm test` runs the focused validation tests, and `npm start` starts the compiled server. The health endpoint is `GET /api/health`.

### Configuration

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET`, `JWT_EXPIRES_IN_SECONDS` | Signed bearer-token authentication |
| `CORS_ORIGIN` | `*` or a comma-separated allowlist |
| `FRONTEND_URL` | Frontend origin used for Stripe success/cancel returns and callback redirects |
| `GOOGLE_CLIENT_ID` | OAuth 2.0 Web client ID used to verify Google ID tokens |
| `GOOGLE_CLIENT_SECRET` | Google credential secret used only by server-side OAuth flows; not required by the current ID-token flow |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Server-only Stripe credentials |
| `STRIPE_PUBLISHABLE_KEY` | Optional publishable key for future client-side Stripe Elements integration |
| `STRIPE_CURRENCY` | Use `bdt` only when your Stripe account supports BDT; do not silently convert BDT |
| `DELIVERY_TARGET_MINUTES`, `DELIVERY_AVERAGE_SPEED_KMH`, `DELIVERY_ROUTE_DISTANCE_FACTOR` | Delivery eligibility estimate; target defaults to and cannot exceed 30 minutes |
| `DEFAULT_SHOP_PREPARATION_MINUTES`, `DELIVERY_PREPARATION_BUFFER_MINUTES` | Preparation-time estimate |
| `DELIVERY_BASE_FEE`, `DELIVERY_FEE_PER_KM` | Checkout delivery pricing |
| `PAYMENT_CURRENCY` | Three-letter payment currency |
| `LOW_STOCK_THRESHOLD` | Dashboard low-stock cutoff |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional server-side Gemini integration |
| `GEMINI_REQUESTS_PER_MINUTE` | Per-customer assistant request limit |

Set `FRONTEND_URL` to the local or deployed client URL. Configure a Stripe webhook endpoint at `/api/payments/webhook` and keep the webhook signing secret server-side.

## Authentication and access

Registration and login return JWT bearer tokens. Send protected requests with `Authorization: Bearer <token>`. Public registration cannot create admins. The API uses `admin`, `manager`, and `customer` roles; manager access is checked against the assigned shop and customer resources are scoped to the signed-in customer. Roles, ownership, product prices, and checkout totals are never accepted as authority from client input.

Public manager registration creates a pending manager application and does not issue a session token. Admins can review managers with `GET /api/auth/managers` and activate an application with `PATCH /api/auth/managers/:managerId/approve`. Admin user lists are available at `GET /api/auth/customers`; public admin registration is not supported.

## API areas

- `POST /api/auth/register` accepts an optional unique username and one-time profile picture (PNG, JPEG, or WebP up to 512 KB); `GET /api/auth/profiles/:username` exposes only the name, username, and picture.
- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/me` (private profile fields include phone and address)
- `POST /api/auth/google` verifies a Google ID credential and signs in or creates a customer account
- `GET /api/shops/nearby`, `GET /api/shops/:shopId`; shop creation and management endpoints require appropriate roles.
- `GET /api/shops/mine` returns the authenticated manager's shops; `GET /api/shops/admin` is admin-only. Shop discovery returns open shops regardless of distance; delivery-time estimates remain informational.
- Categories: `GET /api/categories` (optionally filtered by `shopId`); category creation, updates, and deactivation are admin-only.
- `GET /api/products/search`, `GET /api/products`, `GET /api/products/:productId`; management routes are under `/api/products/shop/:shopId` and `/api/products/manage/shop/:shopId`.
- Customer addresses: `/api/addresses`. Customer cart: `/api/cart`.
- Customer checkout/history: `POST /api/orders`, `GET /api/orders/me`; shop order management: `/api/orders/shop/:shopId`.
- Payments: `POST /api/payments/orders/:orderId/initiate`, `POST /api/payments/:paymentId/verify`, `GET /api/payments/me`; manager/admin history is available at `/api/payments/shop/:shopId`, and admin history at `/api/payments/admin`.
- Dashboards: `GET /api/analytics/me` (customer), `GET /api/analytics/shops/:shopId` (assigned manager or admin), and `GET /api/analytics/admin`. Optional `from`/`to` ISO timestamps filter the reporting period; `page` and `pageSize` bound recent orders.
- Grocery assistant: `POST /api/assistant/grocery-recommendations` with `{ "message": "Suggest ingredients for a quick breakfast" }` (customer token required).

## Payments and analytics

Online payments use Stripe Checkout. Checkout creates a pending payment record; browser returns do not mark payment paid. Stripe Checkout and webhook events are verified server-side, including order, amount, currency, and payment status. BDT must be enabled by the Stripe account. If it is not supported, COD remains available. Webhook or provider verification failures do not create fake payment success.

Dashboard amounts are based on stored orders and payments: `orderValue` includes all matching orders, `deliveredOrderValue` includes delivered orders, and `paidAmount` sums verified paid payment records. Low-stock counts are shop-scoped for managers and global for admins; they are `null` for customer dashboards.

## Grocery assistant

The assistant retrieves up to 20 currently available products from open shops and active categories, then sends that bounded catalogue and the grocery request to Gemini. Recommendations are returned as canonical product records; model-supplied IDs outside the catalogue are rejected. The assistant cannot place orders or modify accounts. Customer requests are transmitted to Google's Gemini API when the feature is configured, so clients should not include personal or payment information in grocery prompts. Without `GEMINI_API_KEY`, requests fail with a service-unavailable response.

Requests are limited per customer using MongoDB counters with a TTL index, so the limit applies across API instances sharing the database. The counter collection's indexes must be available for rate limiting to work.

## Operational notes

MongoDB transactions are used when supported by the deployment. On standalone MongoDB, checkout uses compensating stock updates instead; a process crash between writes cannot be made fully atomic and may require operational reconciliation. Use a replica set for transaction-backed checkout guarantees.

The automated tests cover focused validation and utility behavior. They do not replace integration testing with a configured MongoDB instance, Stripe Test Mode credentials, or Gemini API key.

## Demo data

Run `npm run seed` with MongoDB configured. The script is idempotent and creates 10 demo shops, 100 demo products, 18 demo accounts, 12 demo customer addresses, and 24 demo orders/payments. Existing demo records are retained; existing real users are not overwritten. Payment records marked `demo_seed` are not real Stripe payments.

Development-only demo password: `QuickBasket@2026`

Demo accounts use `*.demo@example.com` or `*.manager@example.com` / `*.customer@example.com` addresses:

- Admin: `admin.demo@example.com`
- Managers: `tanvir.manager@example.com`, `farzana.manager@example.com`, `mehedi.manager@example.com`, `sadika.manager@example.com`, `rafiq.manager@example.com`
- Customers: `rahim.customer@example.com`, `karim.customer@example.com`, `nusrat.customer@example.com`, `sumaiya.customer@example.com`, `fatema.customer@example.com`, `arif.customer@example.com`, `sadia.customer@example.com`, `imran.customer@example.com`, `shamima.customer@example.com`, `nayeem.customer@example.com`, `tasnim.customer@example.com`, `rafiul.customer@example.com`

These credentials are for local development only. Do not publish or reuse the demo password in production.
