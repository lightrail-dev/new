# Teedeux Mart — Product Requirements

**Vision**: An Instacart-style African & diaspora grocery delivery marketplace with a customer app, driver/shopper app, and God's View admin dashboard, unified into one Expo React Native app with role-based routing.

## Stack
- **Frontend**: Expo Router (React Native), react-native-maps, expo-location, expo-image, expo-linear-gradient, react-native-webview.
- **Backend**: FastAPI, MongoDB (motor), bcrypt + PyJWT auth, Stripe Checkout for payments.

## Modules

### 1. Customer App (tabs)
- Shop (home): search bar, category chips, product grid with quick add.
- Product detail: hero image, description, quantity stepper, add to cart.
- Cart: item quantities, live subtotal, sticky checkout.
- Checkout: address, tip, order summary, Stripe Checkout (WebView).
- Orders: past orders + tap-to-track.
- Order Tracking: live map with driver pin + status timeline (Placed → Assigned → Shopping → Out for Delivery → Delivered).
- Profile: identity, logout.

### 2. Driver App (tabs)
- Dashboard: available orders feed w/ payout, items, ETA — accept to claim.
- Active: current order — checklist to mark items Found / Substituted / Unavailable, then Start Shopping → Out for Delivery → Delivered.
- History: completed deliveries + lifetime earnings card.
- Live GPS: pushed to backend every 10s (via expo-location).

### 3. Admin ("God's View") (tabs)
- God's View: live map with all driver + order pins, top KPI bar (active / drivers / revenue), bottom sheet with active-orders list + reassign.
- Orders: full order list w/ status filter chips, reassign driver.
- Products: full catalog CRUD.
- Analytics: revenue, order counts, driver / customer / product totals.

## Auth
- JWT (HS256) with roles `customer | driver | admin`.
- Register accepts role selection; login returns user + token.
- 30-day access token; auto-refresh via `/api/auth/me`.
- Seeded demo accounts for all 3 roles (see `test_credentials.md`).

## Payment
- Stripe Checkout Session created server-side on `/api/orders` (uses `STRIPE_API_KEY`).
- Session URL opened in WebView on mobile; on success redirect the app calls `mark_paid`.
- Falls back gracefully to auto-mark-paid if Stripe returns no URL (dev mode).

## Data Model (MongoDB)
- `users` (id, email, name, role, password_hash, created_at)
- `products` (id, name, price, category, unit, description, image_url, in_stock, discount_label)
- `carts` (user_id, items[{product_id, quantity}])
- `orders` (id, customer_id/name, driver_id/name, items[…{status}], subtotal/delivery_fee/service_fee/tax/tip/total, status, payment_status, delivery_address/lat/lng, timeline, stripe_*, delivery_photo)
- `driver_locations` (driver_id, latitude, longitude, updated_at)

## Seeded Data
- 20 real African grocery products (Wakanda Garri, Kola Nuts, Palm Oil, Kenkey, Ogbono, etc.) with real images from the Teedeux catalog.
- 3 default promo codes: `WELCOME10` ($10 off fixed), `FREESHIP` (free delivery), `SAVE15` (15% off, capped at 500 uses).

## Referral & Store Credits
- Every user receives a unique `referral_code` on registration (format `NAME-XXXX`).
- Passing a valid `referral_code` on `/auth/register` links `referred_by`.
- On the **first paid order** of the referred user, both referrer + referee are credited **$10 store credit** — applied automatically via `mark_paid` and via the Stripe webhook (`checkout.session.completed` / `payment_intent.succeeded`). Idempotent — no double-award.
- Credits redeemable at checkout via a toggle (`use_credits`).

## Promo Codes (admin CRUD)
- Fields: `code`, `kind` (`fixed` | `percent` | `free_delivery`), `value`, `usage_limit`, `expires_at`, `active`, `times_used`.
- Customer: `GET /api/promos/validate?code=` + apply during `POST /api/orders`.
- Admin: full CRUD at `/api/promos`.

## Proof-of-Delivery
- Driver's "Mark delivered" now opens a full-screen camera modal (`expo-camera`) that captures the porch photo, submits base64 to `POST /api/orders/{id}/deliver`, and stores it on the order. Web preview shows a stub with a skip option; iOS/Android take real photos.

## Address Autocomplete
- `GET /api/addresses/autocomplete?q=` returns a curated NYC stub list. Frontend shows live suggestions as the user types in checkout.
- Ready to swap for **Google Places API** once a key is supplied.

## Next Action Items
- Lock Stripe webhook signature verification before prod (currently accepts unsigned events in dev when `STRIPE_WEBHOOK_SECRET` is empty).
- Refund store credits on order cancellation (currently only debited).
- Swap the NYC-address stub for real **Google Places Autocomplete** once a Places API key is provided.
- Consider incrementing promo `times_used` on payment success instead of order creation.
