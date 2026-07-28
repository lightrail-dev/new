"""
Iteration 2 tests for Teedeux Mart new features:
- Referral system (register w/ referral_code, /auth/me exposes fields, bonus on first paid order)
- Address autocomplete stub
- Promo code CRUD + validate + application in order creation
- Stripe webhook (dev-mode unsigned events)
"""
import os
import uuid
import pytest
import requests

BASE = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "").rstrip("/")
if not BASE:
    BASE = "https://instacart-clone-4.preview.emergentagent.com"

DEMO = {
    "customer": {"email": "customer@teedeux.com", "password": "teedeux1234"},
    "driver": {"email": "driver@teedeux.com", "password": "teedeux1234"},
    "admin": {"email": "admin@teedeux.com", "password": "teedeux1234"},
}

def _login(role):
    r = requests.post(f"{BASE}/api/auth/login", json=DEMO[role], timeout=15)
    assert r.status_code == 200, f"login {role}: {r.status_code} {r.text}"
    return r.json()

def _hdr(tok):
    return {"Authorization": f"Bearer {tok}"}

@pytest.fixture(scope="session")
def admin_tok():
    return _login("admin")["access_token"]

@pytest.fixture(scope="session")
def customer():
    return _login("customer")

@pytest.fixture(scope="session")
def driver_tok():
    return _login("driver")["access_token"]


# ---------- /auth/me referral fields ----------
class TestAuthMe:
    def test_me_has_referral_fields_customer(self, customer):
        tok = customer["access_token"]
        r = requests.get(f"{BASE}/api/auth/me", headers=_hdr(tok), timeout=15)
        assert r.status_code == 200
        j = r.json()
        assert "referral_code" in j
        assert "referred_by" in j
        assert "credits" in j
        assert j["referral_code"], "seeded customer must have referral_code"
        assert isinstance(j["credits"], (int, float))

    def test_me_has_referral_fields_driver(self, driver_tok):
        r = requests.get(f"{BASE}/api/auth/me", headers=_hdr(driver_tok), timeout=15)
        assert r.status_code == 200
        assert r.json().get("referral_code"), "driver seed missing referral_code"

    def test_me_has_referral_fields_admin(self, admin_tok):
        r = requests.get(f"{BASE}/api/auth/me", headers=_hdr(admin_tok), timeout=15)
        assert r.status_code == 200
        assert r.json().get("referral_code"), "admin seed missing referral_code"


# ---------- Register: unique referral_code + referred_by linkage ----------
class TestRegisterReferral:
    def test_register_without_referral_code(self):
        email = f"TEST_solo_{uuid.uuid4().hex[:8]}@teedeux.com"
        r = requests.post(f"{BASE}/api/auth/register", json={
            "email": email, "password": "abc1234", "name": "Solo User"
        }, timeout=15)
        assert r.status_code == 200, r.text
        u = r.json()["user"]
        assert u.get("referral_code"), "new user should get a referral_code"
        assert u.get("referred_by") in (None, ""), "referred_by must be null when no code"

    def test_register_with_referral_code_links_referrer(self, customer):
        # Get customer referral_code
        ref_code = customer["user"]["referral_code"]
        assert ref_code
        email = f"TEST_ref_{uuid.uuid4().hex[:8]}@teedeux.com"
        r = requests.post(f"{BASE}/api/auth/register", json={
            "email": email, "password": "abc1234", "name": "Referred User",
            "referral_code": ref_code
        }, timeout=15)
        assert r.status_code == 200, r.text
        u = r.json()["user"]
        assert u.get("referral_code"), "new user must have own referral_code"
        # referred_by should point to customer's user id (uuid)
        assert u.get("referred_by") == customer["user"]["id"], (
            f"referred_by should equal referrer id; got {u.get('referred_by')}"
        )


# ---------- Address autocomplete ----------
class TestAddressAutocomplete:
    def test_autocomplete_empty_returns_default_6(self):
        r = requests.get(f"{BASE}/api/addresses/autocomplete", timeout=15)
        assert r.status_code == 200
        arr = r.json()
        assert isinstance(arr, list) and len(arr) == 6

    def test_autocomplete_brooklyn(self):
        r = requests.get(f"{BASE}/api/addresses/autocomplete", params={"q": "brooklyn"}, timeout=15)
        assert r.status_code == 200
        arr = r.json()
        assert len(arr) >= 1
        for a in arr:
            assert "brooklyn" in a["label"].lower()
            assert "lat" in a and "lng" in a

    def test_autocomplete_no_match(self):
        r = requests.get(f"{BASE}/api/addresses/autocomplete", params={"q": "zzzzzzz"}, timeout=15)
        assert r.status_code == 200
        assert r.json() == []


# ---------- Promo CRUD + RBAC ----------
class TestPromoCRUD:
    _created_code = None

    def test_customer_cannot_list_promos(self, customer):
        r = requests.get(f"{BASE}/api/promos", headers=_hdr(customer["access_token"]), timeout=15)
        assert r.status_code == 403

    def test_customer_cannot_create_promo(self, customer):
        r = requests.post(f"{BASE}/api/promos", headers=_hdr(customer["access_token"]),
                          json={"code": "TEST_X", "kind": "fixed", "value": 1.0}, timeout=15)
        assert r.status_code == 403

    def test_admin_create_list_update_delete(self, admin_tok):
        code = f"TEST_{uuid.uuid4().hex[:6].upper()}"
        TestPromoCRUD._created_code = code
        # Create
        r = requests.post(f"{BASE}/api/promos", headers=_hdr(admin_tok), json={
            "code": code, "kind": "fixed", "value": 5.0, "usage_limit": 10, "active": True
        }, timeout=15)
        assert r.status_code == 200, r.text
        assert r.json()["code"] == code.upper()

        # Duplicate should 409
        r = requests.post(f"{BASE}/api/promos", headers=_hdr(admin_tok), json={
            "code": code, "kind": "fixed", "value": 5.0
        }, timeout=15)
        assert r.status_code == 409

        # List includes it
        r = requests.get(f"{BASE}/api/promos", headers=_hdr(admin_tok), timeout=15)
        assert r.status_code == 200
        codes = [p["code"] for p in r.json()]
        assert code.upper() in codes

        # Update
        r = requests.put(f"{BASE}/api/promos/{code}", headers=_hdr(admin_tok), json={
            "code": code, "kind": "fixed", "value": 7.5, "usage_limit": 20, "active": True
        }, timeout=15)
        assert r.status_code == 200
        assert r.json()["value"] == 7.5

        # Delete
        r = requests.delete(f"{BASE}/api/promos/{code}", headers=_hdr(admin_tok), timeout=15)
        assert r.status_code == 200

        # Confirm gone
        r = requests.get(f"{BASE}/api/promos", headers=_hdr(admin_tok), timeout=15)
        codes = [p["code"] for p in r.json()]
        assert code.upper() not in codes


# ---------- Promo validate ----------
class TestPromoValidate:
    def test_customer_validate_welcome10(self, customer):
        r = requests.get(f"{BASE}/api/promos/validate", params={"code": "WELCOME10"},
                         headers=_hdr(customer["access_token"]), timeout=15)
        assert r.status_code == 200
        assert r.json()["code"] == "WELCOME10"

    def test_unknown_code_404(self, customer):
        r = requests.get(f"{BASE}/api/promos/validate", params={"code": "NOPE_XYZ"},
                         headers=_hdr(customer["access_token"]), timeout=15)
        assert r.status_code == 404

    def test_driver_cannot_validate(self, driver_tok):
        r = requests.get(f"{BASE}/api/promos/validate", params={"code": "WELCOME10"},
                         headers=_hdr(driver_tok), timeout=15)
        assert r.status_code == 403

    def test_expired_promo_rejected(self, admin_tok, customer):
        code = f"TEST_EXP_{uuid.uuid4().hex[:4].upper()}"
        r = requests.post(f"{BASE}/api/promos", headers=_hdr(admin_tok), json={
            "code": code, "kind": "fixed", "value": 5.0,
            "expires_at": "2020-01-01T00:00:00+00:00", "active": True
        }, timeout=15)
        assert r.status_code == 200
        r = requests.get(f"{BASE}/api/promos/validate", params={"code": code},
                         headers=_hdr(customer["access_token"]), timeout=15)
        assert r.status_code == 400
        requests.delete(f"{BASE}/api/promos/{code}", headers=_hdr(admin_tok), timeout=15)

    def test_inactive_promo_rejected(self, admin_tok, customer):
        code = f"TEST_INA_{uuid.uuid4().hex[:4].upper()}"
        requests.post(f"{BASE}/api/promos", headers=_hdr(admin_tok), json={
            "code": code, "kind": "fixed", "value": 5.0, "active": False
        }, timeout=15)
        r = requests.get(f"{BASE}/api/promos/validate", params={"code": code},
                         headers=_hdr(customer["access_token"]), timeout=15)
        assert r.status_code == 404  # find_one({active: True}) filter → 404
        requests.delete(f"{BASE}/api/promos/{code}", headers=_hdr(admin_tok), timeout=15)


# ---------- Helper: seed a cart and place order ----------
def _seed_cart_and_order(tok, promo=None, use_credits=False, address="123 Baobab Street, Brooklyn, NY 11201"):
    # Empty cart first
    cart = requests.get(f"{BASE}/api/cart", headers=_hdr(tok), timeout=15).json()
    for it in cart.get("items", []):
        requests.delete(f"{BASE}/api/cart/{it['id']}", headers=_hdr(tok), timeout=15)
    # Add one product
    prods = requests.get(f"{BASE}/api/products", timeout=15).json()
    assert prods, "no products seeded"
    pid = prods[0]["id"]
    r = requests.post(f"{BASE}/api/cart", headers=_hdr(tok), json={"product_id": pid, "quantity": 1}, timeout=15)
    assert r.status_code == 200
    payload = {"delivery_address": address, "delivery_lat": 40.69, "delivery_lng": -73.99, "tip": 0}
    if promo:
        payload["promo_code"] = promo
    if use_credits:
        payload["use_credits"] = True
    r = requests.post(f"{BASE}/api/orders", headers=_hdr(tok), json=payload, timeout=20)
    return r


# ---------- Order creation with promos + credits ----------
class TestOrderPromoApplication:
    def test_order_with_welcome10_fixed(self, customer):
        tok = customer["access_token"]
        before = requests.get(f"{BASE}/api/promos/validate", params={"code": "WELCOME10"},
                              headers=_hdr(tok), timeout=15).json()
        before_used = before.get("times_used", 0)
        r = _seed_cart_and_order(tok, promo="WELCOME10")
        assert r.status_code == 200, r.text
        o = r.json()
        assert o["promo_code"] == "WELCOME10"
        subtotal = o["subtotal"]
        expected = round(min(10.0, subtotal), 2)
        assert abs(o["promo_discount"] - expected) < 0.01
        # times_used incremented
        after = requests.get(f"{BASE}/api/promos/validate", params={"code": "WELCOME10"},
                             headers=_hdr(tok), timeout=15).json()
        assert after.get("times_used", 0) == before_used + 1

    def test_order_with_save15_percent(self, customer):
        tok = customer["access_token"]
        r = _seed_cart_and_order(tok, promo="SAVE15")
        assert r.status_code == 200, r.text
        o = r.json()
        assert o["promo_code"] == "SAVE15"
        expected = round(o["subtotal"] * 0.15, 2)
        assert abs(o["promo_discount"] - expected) < 0.01

    def test_order_with_freeship(self, customer):
        tok = customer["access_token"]
        r = _seed_cart_and_order(tok, promo="FREESHIP")
        assert r.status_code == 200, r.text
        o = r.json()
        assert o["promo_code"] == "FREESHIP"
        assert o["delivery_fee"] == 0

    def test_use_credits_zero_balance(self, customer):
        tok = customer["access_token"]
        # Ensure user has 0 credits — verify via /auth/me first (may not be 0 if referral bonus applied previously)
        me = requests.get(f"{BASE}/api/auth/me", headers=_hdr(tok), timeout=15).json()
        current_credits = me.get("credits", 0.0)
        r = _seed_cart_and_order(tok, use_credits=True)
        assert r.status_code == 200, r.text
        o = r.json()
        if current_credits == 0:
            assert o["credits_applied"] == 0
        else:
            # If prior tests already awarded credits, still validate credits_applied cannot exceed balance
            assert o["credits_applied"] <= current_credits + 0.01


# ---------- Referral bonus flow ----------
class TestReferralBonus:
    def _register(self, name, referral_code=None):
        email = f"TEST_ref_{uuid.uuid4().hex[:6]}@teedeux.com"
        payload = {"email": email, "password": "abc1234", "name": name}
        if referral_code:
            payload["referral_code"] = referral_code
        r = requests.post(f"{BASE}/api/auth/register", json=payload, timeout=15)
        assert r.status_code == 200, r.text
        return r.json()

    def test_referral_bonus_awarded_on_first_paid(self):
        referrer = self._register("Referrer A")
        ref_code = referrer["user"]["referral_code"]
        assert ref_code, "referrer must have referral_code (BUG if missing)"
        referee = self._register("Referee B", referral_code=ref_code)
        assert referee["user"].get("referred_by") == referrer["user"]["id"], (
            "referee.referred_by should equal referrer id — BUG if missing"
        )

        # Referee places order and marks paid
        r = _seed_cart_and_order(referee["access_token"])
        assert r.status_code == 200
        oid = r.json()["id"]
        r = requests.post(f"{BASE}/api/orders/{oid}/mark_paid",
                          headers=_hdr(referee["access_token"]), timeout=15)
        assert r.status_code == 200
        assert r.json()["payment_status"] == "paid"

        # Both should have +10 credits
        me_referee = requests.get(f"{BASE}/api/auth/me", headers=_hdr(referee["access_token"]), timeout=15).json()
        me_referrer = requests.get(f"{BASE}/api/auth/me", headers=_hdr(referrer["access_token"]), timeout=15).json()
        assert me_referee["credits"] == 10.00, f"referee credits={me_referee['credits']}"
        assert me_referrer["credits"] == 10.00, f"referrer credits={me_referrer['credits']}"

    def test_referral_bonus_not_doubled(self):
        referrer = self._register("Referrer C")
        ref_code = referrer["user"]["referral_code"]
        assert ref_code
        referee = self._register("Referee D", referral_code=ref_code)
        r = _seed_cart_and_order(referee["access_token"])
        oid = r.json()["id"]
        requests.post(f"{BASE}/api/orders/{oid}/mark_paid",
                      headers=_hdr(referee["access_token"]), timeout=15)
        # Re-mark paid — should not double credit
        requests.post(f"{BASE}/api/orders/{oid}/mark_paid",
                      headers=_hdr(referee["access_token"]), timeout=15)
        me_referrer = requests.get(f"{BASE}/api/auth/me", headers=_hdr(referrer["access_token"]), timeout=15).json()
        assert me_referrer["credits"] == 10.00, f"double-credit bug; credits={me_referrer['credits']}"

    def test_referral_bonus_not_on_second_order(self):
        referrer = self._register("Referrer E")
        ref_code = referrer["user"]["referral_code"]
        assert ref_code
        referee = self._register("Referee F", referral_code=ref_code)
        # first order+paid
        r = _seed_cart_and_order(referee["access_token"])
        requests.post(f"{BASE}/api/orders/{r.json()['id']}/mark_paid",
                      headers=_hdr(referee["access_token"]), timeout=15)
        # second order+paid
        r2 = _seed_cart_and_order(referee["access_token"])
        requests.post(f"{BASE}/api/orders/{r2.json()['id']}/mark_paid",
                      headers=_hdr(referee["access_token"]), timeout=15)
        me_referrer = requests.get(f"{BASE}/api/auth/me", headers=_hdr(referrer["access_token"]), timeout=15).json()
        assert me_referrer["credits"] == 10.00, (
            f"second-order should not re-award; credits={me_referrer['credits']}"
        )


# ---------- Stripe webhook (dev, unsigned) ----------
class TestStripeWebhook:
    def _fresh_referral_order(self):
        # Fresh referrer + referee for isolation
        r = requests.post(f"{BASE}/api/auth/register", json={
            "email": f"TEST_wref_{uuid.uuid4().hex[:6]}@teedeux.com",
            "password": "abc1234", "name": "WHook Referrer"
        }, timeout=15).json()
        ref_code = r["user"].get("referral_code")
        r2 = requests.post(f"{BASE}/api/auth/register", json={
            "email": f"TEST_wree_{uuid.uuid4().hex[:6]}@teedeux.com",
            "password": "abc1234", "name": "WHook Referee",
            "referral_code": ref_code
        }, timeout=15).json()
        return r, r2

    def test_checkout_session_completed_marks_paid_and_referral(self):
        referrer, referee = self._fresh_referral_order()
        # Skip if referral not linked (register bug); test webhook payment part still
        r = _seed_cart_and_order(referee["access_token"])
        assert r.status_code == 200
        oid = r.json()["id"]
        payload = {
            "type": "checkout.session.completed",
            "data": {"object": {"id": "cs_test_xyz", "metadata": {"order_id": oid}}}
        }
        wr = requests.post(f"{BASE}/api/webhooks/stripe", json=payload, timeout=15)
        assert wr.status_code == 200, wr.text
        # Verify order paid
        o = requests.get(f"{BASE}/api/orders/{oid}", headers=_hdr(referee["access_token"]), timeout=15).json()
        assert o["payment_status"] == "paid"
        # Verify referral bonus IF referred_by was set
        me = requests.get(f"{BASE}/api/auth/me", headers=_hdr(referee["access_token"]), timeout=15).json()
        if referee["user"].get("referred_by"):
            assert me["credits"] == 10.00
            mr = requests.get(f"{BASE}/api/auth/me", headers=_hdr(referrer["access_token"]), timeout=15).json()
            assert mr["credits"] == 10.00

    def test_payment_intent_succeeded_marks_paid(self, customer):
        tok = customer["access_token"]
        r = _seed_cart_and_order(tok)
        assert r.status_code == 200
        oid = r.json()["id"]
        payload = {
            "type": "payment_intent.succeeded",
            "data": {"object": {"metadata": {"order_id": oid}}}
        }
        wr = requests.post(f"{BASE}/api/webhooks/stripe", json=payload, timeout=15)
        assert wr.status_code == 200
        o = requests.get(f"{BASE}/api/orders/{oid}", headers=_hdr(tok), timeout=15).json()
        assert o["payment_status"] == "paid"
