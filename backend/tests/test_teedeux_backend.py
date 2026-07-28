"""Teedeux Mart backend integration tests.

Covers: auth (register/login/me), products CRUD, cart, order lifecycle (customer->driver),
role-based access control, driver location, admin analytics.
"""
import os
import uuid
import pytest
import requests

# NOTE: These tests share the demo customer/driver/admin accounts and mutate a single
# shared cart, so they MUST run serially. Do NOT enable pytest-xdist for this file.
# Force serial via test order dependency by using a session fixture.

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://instacart-clone-4.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

CUSTOMER = {"email": "customer@teedeux.com", "password": "teedeux1234"}
DRIVER = {"email": "driver@teedeux.com", "password": "teedeux1234"}
ADMIN = {"email": "admin@teedeux.com", "password": "teedeux1234"}


def _login(creds):
    r = requests.post(f"{API}/auth/login", json=creds, timeout=30)
    assert r.status_code == 200, f"Login failed for {creds['email']}: {r.status_code} {r.text}"
    data = r.json()
    assert "access_token" in data
    return data["access_token"], data["user"]


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="session")
def tokens():
    c_tok, c_user = _login(CUSTOMER)
    d_tok, d_user = _login(DRIVER)
    a_tok, a_user = _login(ADMIN)
    return {
        "customer": (c_tok, c_user),
        "driver": (d_tok, d_user),
        "admin": (a_tok, a_user),
    }


# ---------------------- AUTH ----------------------
class TestAuth:
    def test_register_new_customer(self):
        email = f"TEST_reg_{uuid.uuid4().hex[:8]}@teedeux.com"
        r = requests.post(f"{API}/auth/register", json={
            "email": email, "password": "Passw0rd!", "name": "Test Reg", "role": "customer"
        }, timeout=30)
        assert r.status_code == 200, r.text
        j = r.json()
        assert "access_token" in j and j["user"]["role"] == "customer"
        assert j["user"]["email"] == email.lower()

    def test_register_duplicate_conflict(self):
        r = requests.post(f"{API}/auth/register", json={
            "email": "customer@teedeux.com", "password": "teedeux1234", "name": "Dup", "role": "customer"
        }, timeout=30)
        assert r.status_code == 409

    def test_login_all_demo_accounts(self):
        for creds in [CUSTOMER, DRIVER, ADMIN]:
            tok, u = _login(creds)
            assert tok

    def test_login_invalid(self):
        r = requests.post(f"{API}/auth/login", json={"email": "customer@teedeux.com", "password": "wrong"}, timeout=30)
        assert r.status_code == 401

    def test_me_with_token(self, tokens):
        tok, u = tokens["customer"]
        r = requests.get(f"{API}/auth/me", headers=_auth(tok), timeout=30)
        assert r.status_code == 200
        j = r.json()
        assert j["email"] == "customer@teedeux.com" and j["role"] == "customer"

    def test_me_without_token(self):
        r = requests.get(f"{API}/auth/me", timeout=30)
        assert r.status_code == 401


# ---------------------- PRODUCTS ----------------------
class TestProducts:
    def test_list_products(self):
        r = requests.get(f"{API}/products", timeout=30)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list) and len(data) > 0
        assert "id" in data[0] and "name" in data[0] and "price" in data[0]

    def test_list_categories(self):
        r = requests.get(f"{API}/products/categories", timeout=30)
        assert r.status_code == 200
        cats = r.json()
        assert isinstance(cats, list) and len(cats) > 0

    def test_get_product_by_id(self):
        products = requests.get(f"{API}/products", timeout=30).json()
        pid = products[0]["id"]
        r = requests.get(f"{API}/products/{pid}", timeout=30)
        assert r.status_code == 200
        assert r.json()["id"] == pid

    def test_get_product_not_found(self):
        r = requests.get(f"{API}/products/nonexistent-id", timeout=30)
        assert r.status_code == 404


# ---------------------- ADMIN PRODUCT CRUD ----------------------
class TestAdminProductCRUD:
    def test_admin_create_update_delete(self, tokens):
        a_tok, _ = tokens["admin"]
        payload = {
            "name": "TEST_Admin_Product",
            "price": 9.99,
            "category": "TEST",
            "image_url": "https://example.com/x.png",
            "description": "test",
            "unit": "1 pc",
            "in_stock": True,
        }
        r = requests.post(f"{API}/products", json=payload, headers=_auth(a_tok), timeout=30)
        assert r.status_code == 200, r.text
        pid = r.json()["id"]

        # verify via GET
        g = requests.get(f"{API}/products/{pid}", timeout=30)
        assert g.status_code == 200 and g.json()["name"] == "TEST_Admin_Product"

        # update
        payload["price"] = 12.50
        u = requests.put(f"{API}/products/{pid}", json=payload, headers=_auth(a_tok), timeout=30)
        assert u.status_code == 200 and u.json()["price"] == 12.50

        # delete
        d = requests.delete(f"{API}/products/{pid}", headers=_auth(a_tok), timeout=30)
        assert d.status_code == 200
        # verify gone
        assert requests.get(f"{API}/products/{pid}", timeout=30).status_code == 404


# ---------------------- CART + ORDER LIFECYCLE (merged: share customer cart state) ----------------------
class TestCartAndOrders:
    def test_a_cart_flow(self, tokens):
        c_tok, _ = tokens["customer"]
        # clear cart first via GET (auto creates empty)
        r0 = requests.get(f"{API}/cart", headers=_auth(c_tok), timeout=30)
        assert r0.status_code == 200
        for it in r0.json().get("items", []):
            requests.delete(f"{API}/cart/{it['id']}", headers=_auth(c_tok), timeout=30)

        products = requests.get(f"{API}/products", timeout=30).json()
        pid = products[0]["id"]

        # add
        r = requests.post(f"{API}/cart", json={"product_id": pid, "quantity": 2}, headers=_auth(c_tok), timeout=30)
        assert r.status_code == 200
        cart = r.json()
        assert cart["subtotal"] > 0
        assert any(i["id"] == pid and i["quantity"] == 2 for i in cart["items"])

        # update qty
        u = requests.put(f"{API}/cart/{pid}", json={"product_id": pid, "quantity": 5}, headers=_auth(c_tok), timeout=30)
        assert u.status_code == 200
        assert any(i["id"] == pid and i["quantity"] == 5 for i in u.json()["items"])

        # delete
        d = requests.delete(f"{API}/cart/{pid}", headers=_auth(c_tok), timeout=30)
        assert d.status_code == 200
        assert all(i["id"] != pid for i in d.json()["items"])

    def test_b_full_order_lifecycle(self, tokens):
        c_tok, c_user = tokens["customer"]
        d_tok, d_user = tokens["driver"]
        a_tok, _ = tokens["admin"]

        # ensure cart empty
        cart = requests.get(f"{API}/cart", headers=_auth(c_tok), timeout=30).json()
        for it in cart.get("items", []):
            requests.delete(f"{API}/cart/{it['id']}", headers=_auth(c_tok), timeout=30)

        # add product
        products = requests.get(f"{API}/products", timeout=30).json()
        pid = products[0]["id"]
        requests.post(f"{API}/cart", json={"product_id": pid, "quantity": 1}, headers=_auth(c_tok), timeout=30)

        # create order
        r = requests.post(f"{API}/orders", json={
            "delivery_address": "123 TEST St",
            "delivery_lat": 34.05,
            "delivery_lng": -118.24,
            "tip": 2.50,
            "notes": "leave at door"
        }, headers=_auth(c_tok), timeout=30)
        assert r.status_code == 200, r.text
        order = r.json()
        oid = order["id"]
        assert order["status"] == "placed"
        assert order["payment_status"] == "pending"
        assert order["total"] > 0
        assert "stripe_checkout_url" in order  # may be null - acceptable
        assert len(order["items"]) >= 1

        # cart should be cleared
        cart_after = requests.get(f"{API}/cart", headers=_auth(c_tok), timeout=30).json()
        assert len(cart_after["items"]) == 0

        # mark_paid (dev fallback)
        mp = requests.post(f"{API}/orders/{oid}/mark_paid", headers=_auth(c_tok), timeout=30)
        assert mp.status_code == 200
        assert mp.json()["payment_status"] == "paid"

        # driver /orders/available should include this order
        avail = requests.get(f"{API}/orders/available", headers=_auth(d_tok), timeout=30)
        assert avail.status_code == 200
        assert any(o["id"] == oid for o in avail.json()), "Order not in driver's available list"

        # driver accepts
        acc = requests.post(f"{API}/orders/{oid}/accept", headers=_auth(d_tok), timeout=30)
        assert acc.status_code == 200
        assert acc.json()["status"] == "assigned" and acc.json()["driver_id"] == d_user["id"]

        # start shopping
        s = requests.post(f"{API}/orders/{oid}/start_shopping", headers=_auth(d_tok), timeout=30)
        assert s.status_code == 200 and s.json()["status"] == "shopping"

        # item status update
        it = requests.post(f"{API}/orders/{oid}/items/{pid}",
                           json={"status": "found", "note": "ok"},
                           headers=_auth(d_tok), timeout=30)
        assert it.status_code == 200
        item_row = next(i for i in it.json()["items"] if i["product_id"] == pid)
        assert item_row["status"] == "found"

        # out for delivery
        o = requests.post(f"{API}/orders/{oid}/out_for_delivery", headers=_auth(d_tok), timeout=30)
        assert o.status_code == 200 and o.json()["status"] == "out_for_delivery"

        # deliver
        dl = requests.post(f"{API}/orders/{oid}/deliver", json={"photo_base64": "abc"}, headers=_auth(d_tok), timeout=30)
        assert dl.status_code == 200 and dl.json()["status"] == "delivered"

        # role-scoped list
        c_orders = requests.get(f"{API}/orders", headers=_auth(c_tok), timeout=30).json()
        assert any(x["id"] == oid for x in c_orders)
        d_orders = requests.get(f"{API}/orders", headers=_auth(d_tok), timeout=30).json()
        assert any(x["id"] == oid for x in d_orders)
        a_orders = requests.get(f"{API}/orders", headers=_auth(a_tok), timeout=30).json()
        assert any(x["id"] == oid for x in a_orders)

    def test_c_order_empty_cart(self, tokens):
        c_tok, _ = tokens["customer"]
        # clear cart
        cart = requests.get(f"{API}/cart", headers=_auth(c_tok), timeout=30).json()
        for it in cart.get("items", []):
            requests.delete(f"{API}/cart/{it['id']}", headers=_auth(c_tok), timeout=30)
        r = requests.post(f"{API}/orders", json={
            "delivery_address": "x", "delivery_lat": 0.0, "delivery_lng": 0.0, "tip": 0, "notes": ""
        }, headers=_auth(c_tok), timeout=30)
        assert r.status_code == 400


# ---------------------- DRIVER LOCATION ----------------------
class TestDriverLocation:
    def test_driver_location_update_and_admin_view(self, tokens):
        d_tok, _ = tokens["driver"]
        a_tok, _ = tokens["admin"]
        r = requests.post(f"{API}/driver/location", json={"latitude": 34.05, "longitude": -118.24},
                          headers=_auth(d_tok), timeout=30)
        assert r.status_code == 200
        assert r.json()["latitude"] == 34.05

        locs = requests.get(f"{API}/drivers/locations", headers=_auth(a_tok), timeout=30)
        assert locs.status_code == 200
        assert isinstance(locs.json(), list)
        assert any(l["latitude"] == 34.05 for l in locs.json())


# ---------------------- ANALYTICS ----------------------
class TestAnalytics:
    def test_admin_analytics(self, tokens):
        a_tok, _ = tokens["admin"]
        r = requests.get(f"{API}/analytics/summary", headers=_auth(a_tok), timeout=30)
        assert r.status_code == 200
        d = r.json()
        for k in ["total_orders", "delivered", "active", "revenue", "drivers", "customers", "products"]:
            assert k in d


# ---------------------- ROLE-BASED ACCESS ----------------------
class TestRBAC:
    def test_customer_cannot_create_product(self, tokens):
        c_tok, _ = tokens["customer"]
        r = requests.post(f"{API}/products", json={
            "name": "X", "price": 1, "category": "c", "image_url": "u"
        }, headers=_auth(c_tok), timeout=30)
        assert r.status_code == 403

    def test_customer_cannot_view_analytics(self, tokens):
        c_tok, _ = tokens["customer"]
        r = requests.get(f"{API}/analytics/summary", headers=_auth(c_tok), timeout=30)
        assert r.status_code == 403

    def test_customer_cannot_view_driver_locations(self, tokens):
        c_tok, _ = tokens["customer"]
        r = requests.get(f"{API}/drivers/locations", headers=_auth(c_tok), timeout=30)
        assert r.status_code == 403

    def test_driver_cannot_access_cart(self, tokens):
        d_tok, _ = tokens["driver"]
        r = requests.get(f"{API}/cart", headers=_auth(d_tok), timeout=30)
        assert r.status_code == 403

    def test_driver_cannot_create_order(self, tokens):
        d_tok, _ = tokens["driver"]
        r = requests.post(f"{API}/orders", json={
            "delivery_address": "x", "delivery_lat": 0.0, "delivery_lng": 0.0, "tip": 0, "notes": ""
        }, headers=_auth(d_tok), timeout=30)
        assert r.status_code == 403

    def test_customer_cannot_access_available_orders(self, tokens):
        c_tok, _ = tokens["customer"]
        r = requests.get(f"{API}/orders/available", headers=_auth(c_tok), timeout=30)
        assert r.status_code == 403

    def test_admin_cannot_access_cart(self, tokens):
        a_tok, _ = tokens["admin"]
        r = requests.get(f"{API}/cart", headers=_auth(a_tok), timeout=30)
        assert r.status_code == 403
