from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Header, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import uuid
import stripe
import jwt as pyjwt
import bcrypt
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Literal
from datetime import datetime, timezone, timedelta

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ.get('JWT_SECRET', 'teedeux-secret-change-me')
JWT_ALG = 'HS256'
STRIPE_API_KEY = os.environ.get('STRIPE_API_KEY', 'sk_test_emergent')
STRIPE_WEBHOOK_SECRET = os.environ.get('STRIPE_WEBHOOK_SECRET', '')
stripe.api_key = STRIPE_API_KEY

REFERRAL_BONUS = 10.00  # store credit awarded to both referrer & referee on first paid order

app = FastAPI(title="Teedeux Mart API")
api = APIRouter(prefix="/api")
security = HTTPBearer(auto_error=False)

Role = Literal["customer", "driver", "admin"]

# ---------- Models ----------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str
    role: Role = "customer"
    referral_code: Optional[str] = None  # invited-by code

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class TokenOut(BaseModel):
    access_token: str
    user: dict

class ProductIn(BaseModel):
    name: str
    price: float
    category: str
    image_url: str
    description: str = ""
    unit: str = "1 unit"
    in_stock: bool = True
    discount_label: Optional[str] = None

class CartItemIn(BaseModel):
    product_id: str
    quantity: int = 1

class OrderCreateIn(BaseModel):
    delivery_address: str
    delivery_lat: float
    delivery_lng: float
    tip: float = 0.0
    notes: str = ""
    promo_code: Optional[str] = None
    use_credits: bool = False

class PromoIn(BaseModel):
    code: str
    kind: Literal["fixed", "percent", "free_delivery"]
    value: float = 0.0  # for fixed: $ off; percent: 0-100
    usage_limit: int = 0  # 0 = unlimited
    expires_at: Optional[str] = None  # ISO
    active: bool = True
    description: str = ""

class DriverLocationIn(BaseModel):
    latitude: float
    longitude: float

class ItemStatusIn(BaseModel):
    status: Literal["found", "substituted", "unavailable"]
    note: str = ""

class DeliverIn(BaseModel):
    photo_base64: str = ""

# ---------- Helpers ----------
def now_iso():
    return datetime.now(timezone.utc).isoformat()

def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def verify_pw(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False

def make_token(user_id: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(days=30),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)

def user_public(u: dict) -> dict:
    return {
        "id": u["id"],
        "email": u["email"],
        "name": u["name"],
        "role": u["role"],
        "referral_code": u.get("referral_code"),
        "referred_by": u.get("referred_by"),
        "credits": round(u.get("credits", 0.0), 2),
    }

def _gen_referral_code(name: str) -> str:
    import random, string
    base = ''.join(c for c in (name or '').upper() if c.isalpha())[:6] or 'FRIEND'
    suffix = ''.join(random.choices(string.ascii_uppercase + string.digits, k=4))
    return f"{base}-{suffix}"

async def get_current_user(creds: Optional[HTTPAuthorizationCredentials] = Depends(security)):
    if not creds:
        raise HTTPException(401, "Missing token")
    try:
        payload = pyjwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALG])
    except Exception:
        raise HTTPException(401, "Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
    if not user:
        raise HTTPException(401, "User not found")
    return user

def require_role(*roles):
    async def _dep(user=Depends(get_current_user)):
        if user["role"] not in roles:
            raise HTTPException(403, "Forbidden")
        return user
    return _dep

# ---------- Auth ----------
@api.post("/auth/register", response_model=TokenOut)
async def register(body: RegisterIn):
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(409, "Email already registered")
    uid = str(uuid.uuid4())

    referred_by = None
    if body.referral_code:
        ref = await db.users.find_one({"referral_code": body.referral_code.upper().strip()})
        if ref and ref["id"] != uid:
            referred_by = ref["id"]

    code = _gen_referral_code(body.name)
    for _ in range(5):
        if not await db.users.find_one({"referral_code": code}):
            break
        code = _gen_referral_code(body.name)

    doc = {
        "id": uid,
        "email": body.email.lower(),
        "name": body.name,
        "password": hash_pw(body.password),
        "role": body.role,
        "referral_code": code,
        "referred_by": referred_by,
        "credits": 0.0,
        "created_at": now_iso(),
    }
    await db.users.insert_one(doc)
    token = make_token(uid, body.role)
    return {"access_token": token, "user": user_public(doc)}

@api.post("/auth/login", response_model=TokenOut)
async def login(body: LoginIn):
    user = await db.users.find_one({"email": body.email.lower()}, {"_id": 0})
    if not user or not verify_pw(body.password, user["password"]):
        raise HTTPException(401, "Invalid credentials")
    token = make_token(user["id"], user["role"])
    return {"access_token": token, "user": user_public(user)}

@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return user_public(user)

# ---------- Products ----------
@api.get("/products")
async def list_products(category: Optional[str] = None, q: Optional[str] = None):
    query = {}
    if category and category != "all":
        query["category"] = category
    if q:
        query["name"] = {"$regex": q, "$options": "i"}
    products = await db.products.find(query, {"_id": 0}).to_list(500)
    return products

@api.get("/products/categories")
async def list_categories():
    cats = await db.products.distinct("category")
    return sorted(cats)

@api.get("/products/{pid}")
async def get_product(pid: str):
    p = await db.products.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Product not found")
    return p

@api.post("/products")
async def create_product(body: ProductIn, user=Depends(require_role("admin"))):
    doc = body.model_dump()
    doc["id"] = str(uuid.uuid4())
    doc["created_at"] = now_iso()
    await db.products.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.put("/products/{pid}")
async def update_product(pid: str, body: ProductIn, user=Depends(require_role("admin"))):
    await db.products.update_one({"id": pid}, {"$set": body.model_dump()})
    p = await db.products.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Not found")
    return p

@api.delete("/products/{pid}")
async def delete_product(pid: str, user=Depends(require_role("admin"))):
    await db.products.delete_one({"id": pid})
    return {"ok": True}

# ---------- Cart ----------
async def _get_cart(user_id: str):
    cart = await db.carts.find_one({"user_id": user_id}, {"_id": 0})
    if not cart:
        cart = {"user_id": user_id, "items": [], "updated_at": now_iso()}
        await db.carts.insert_one(dict(cart))
    # enrich with product info
    enriched = []
    subtotal = 0.0
    for it in cart.get("items", []):
        p = await db.products.find_one({"id": it["product_id"]}, {"_id": 0})
        if p:
            line = p["price"] * it["quantity"]
            subtotal += line
            enriched.append({**p, "quantity": it["quantity"], "line_total": round(line, 2)})
    return {"items": enriched, "subtotal": round(subtotal, 2)}

@api.get("/cart")
async def get_cart(user=Depends(require_role("customer"))):
    return await _get_cart(user["id"])

@api.post("/cart")
async def add_to_cart(item: CartItemIn, user=Depends(require_role("customer"))):
    cart = await db.carts.find_one({"user_id": user["id"]})
    if not cart:
        await db.carts.insert_one({"user_id": user["id"], "items": [{"product_id": item.product_id, "quantity": item.quantity}], "updated_at": now_iso()})
    else:
        items = cart.get("items", [])
        found = False
        for it in items:
            if it["product_id"] == item.product_id:
                it["quantity"] += item.quantity
                found = True
                break
        if not found:
            items.append({"product_id": item.product_id, "quantity": item.quantity})
        await db.carts.update_one({"user_id": user["id"]}, {"$set": {"items": items, "updated_at": now_iso()}})
    return await _get_cart(user["id"])

@api.put("/cart/{product_id}")
async def update_cart_item(product_id: str, item: CartItemIn, user=Depends(require_role("customer"))):
    if item.quantity <= 0:
        await db.carts.update_one({"user_id": user["id"]}, {"$pull": {"items": {"product_id": product_id}}})
    else:
        await db.carts.update_one(
            {"user_id": user["id"], "items.product_id": product_id},
            {"$set": {"items.$.quantity": item.quantity}}
        )
    return await _get_cart(user["id"])

@api.delete("/cart/{product_id}")
async def remove_from_cart(product_id: str, user=Depends(require_role("customer"))):
    await db.carts.update_one({"user_id": user["id"]}, {"$pull": {"items": {"product_id": product_id}}})
    return await _get_cart(user["id"])

# ---------- Orders ----------
ORDER_STATUSES = ["placed", "assigned", "shopping", "out_for_delivery", "delivered", "cancelled"]

async def _serialize_order(order: dict) -> dict:
    order.pop("_id", None)
    return order

@api.post("/orders")
async def create_order(body: OrderCreateIn, user=Depends(require_role("customer"))):
    cart = await _get_cart(user["id"])
    if not cart["items"]:
        raise HTTPException(400, "Cart is empty")

    delivery_fee = 4.99
    service_fee = round(cart["subtotal"] * 0.05, 2)
    tax = round(cart["subtotal"] * 0.08, 2)

    # Apply promo code
    promo_discount = 0.0
    free_delivery = False
    promo_applied = None
    if body.promo_code:
        promo = await db.promos.find_one({"code": body.promo_code.upper().strip(), "active": True})
        if not promo:
            raise HTTPException(400, "Invalid promo code")
        if promo.get("usage_limit", 0) and promo.get("times_used", 0) >= promo["usage_limit"]:
            raise HTTPException(400, "Promo code fully redeemed")
        if promo.get("expires_at"):
            try:
                if datetime.fromisoformat(promo["expires_at"].replace("Z", "+00:00")) < datetime.now(timezone.utc):
                    raise HTTPException(400, "Promo code expired")
            except ValueError:
                pass
        if promo["kind"] == "fixed":
            promo_discount = min(promo["value"], cart["subtotal"])
        elif promo["kind"] == "percent":
            promo_discount = round(cart["subtotal"] * (promo["value"] / 100.0), 2)
        elif promo["kind"] == "free_delivery":
            free_delivery = True
        promo_applied = promo["code"]

    effective_delivery = 0.0 if free_delivery else delivery_fee

    # Store credits
    user_credits = round(user.get("credits", 0.0), 2)
    credits_applied = 0.0
    if body.use_credits and user_credits > 0:
        credits_applied = min(user_credits, cart["subtotal"] + effective_delivery + service_fee + tax + body.tip - promo_discount)
        credits_applied = round(max(0.0, credits_applied), 2)

    total = round(max(0.0, cart["subtotal"] + effective_delivery + service_fee + tax + body.tip - promo_discount - credits_applied), 2)

    oid = str(uuid.uuid4())
    items = [{
        "product_id": p["id"],
        "name": p["name"],
        "image_url": p["image_url"],
        "unit": p.get("unit", ""),
        "price": p["price"],
        "quantity": p["quantity"],
        "status": "pending",
        "note": "",
    } for p in cart["items"]]

    order_doc = {
        "id": oid,
        "customer_id": user["id"],
        "customer_name": user["name"],
        "driver_id": None,
        "driver_name": None,
        "items": items,
        "subtotal": cart["subtotal"],
        "delivery_fee": effective_delivery,
        "service_fee": service_fee,
        "tax": tax,
        "tip": body.tip,
        "promo_code": promo_applied,
        "promo_discount": round(promo_discount, 2),
        "credits_applied": credits_applied,
        "total": total,
        "status": "placed",
        "payment_status": "pending",
        "delivery_address": body.delivery_address,
        "delivery_lat": body.delivery_lat,
        "delivery_lng": body.delivery_lng,
        "notes": body.notes,
        "delivery_photo": None,
        "created_at": now_iso(),
        "timeline": [{"status": "placed", "at": now_iso()}],
    }

    # Deduct credits eagerly (returned if payment fails via later ops if needed)
    if credits_applied > 0:
        await db.users.update_one({"id": user["id"]}, {"$inc": {"credits": -credits_applied}})

    # Increment promo usage
    if promo_applied:
        await db.promos.update_one({"code": promo_applied}, {"$inc": {"times_used": 1}})

    # Create Stripe Checkout Session
    checkout_url = None
    session_id = None
    if total > 0:
        try:
            session = stripe.checkout.Session.create(
                mode="payment",
                line_items=[{
                    "price_data": {
                        "currency": "usd",
                        "product_data": {"name": f"Teedeux Order {oid[:8]}"},
                        "unit_amount": int(round(total * 100)),
                    },
                    "quantity": 1,
                }],
                success_url=f"https://teedeux.local/success?order_id={oid}",
                cancel_url=f"https://teedeux.local/cancel?order_id={oid}",
                metadata={"order_id": oid, "customer_id": user["id"]},
            )
            checkout_url = session.url
            session_id = session.id
        except Exception:
            logging.exception("stripe error")
            checkout_url = None

    order_doc["stripe_session_id"] = session_id
    order_doc["stripe_checkout_url"] = checkout_url

    await db.orders.insert_one(order_doc)
    await db.carts.update_one({"user_id": user["id"]}, {"$set": {"items": [], "updated_at": now_iso()}})
    return await _serialize_order(order_doc)

async def _apply_referral_bonus(order: dict):
    """If this is the customer's first paid order and they were referred, award both users $10 credit."""
    customer_id = order["customer_id"]
    prior_paid = await db.orders.count_documents({"customer_id": customer_id, "payment_status": "paid", "id": {"$ne": order["id"]}})
    if prior_paid > 0:
        return
    customer = await db.users.find_one({"id": customer_id})
    if not customer or not customer.get("referred_by"):
        return
    referrer_id = customer["referred_by"]
    await db.users.update_one({"id": customer_id}, {"$inc": {"credits": REFERRAL_BONUS}})
    await db.users.update_one({"id": referrer_id}, {"$inc": {"credits": REFERRAL_BONUS}})

@api.post("/orders/{oid}/mark_paid")
async def mark_paid(oid: str, user=Depends(get_current_user)):
    """Dev endpoint — mark order paid after Stripe checkout success redirect. In prod done via webhook."""
    order = await db.orders.find_one({"id": oid})
    if not order:
        raise HTTPException(404, "Order not found")
    if user["role"] == "customer" and order["customer_id"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    if order.get("payment_status") != "paid":
        await db.orders.update_one({"id": oid}, {"$set": {"payment_status": "paid", "paid_at": now_iso()}})
        order["payment_status"] = "paid"
        await _apply_referral_bonus(order)
    order = await db.orders.find_one({"id": oid}, {"_id": 0})
    return order

@api.get("/orders")
async def list_orders(user=Depends(get_current_user)):
    if user["role"] == "customer":
        query = {"customer_id": user["id"]}
    elif user["role"] == "driver":
        query = {"driver_id": user["id"]}
    else:
        query = {}
    orders = await db.orders.find(query, {"_id": 0}).sort("created_at", -1).to_list(200)
    return orders

@api.get("/orders/available")
async def available_orders(user=Depends(require_role("driver"))):
    orders = await db.orders.find({"driver_id": None, "status": "placed", "payment_status": "paid"}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return orders

@api.get("/orders/{oid}")
async def get_order(oid: str, user=Depends(get_current_user)):
    o = await db.orders.find_one({"id": oid}, {"_id": 0})
    if not o:
        raise HTTPException(404, "Order not found")
    if user["role"] == "customer" and o["customer_id"] != user["id"]:
        raise HTTPException(403, "Forbidden")
    if user["role"] == "driver" and o["driver_id"] not in (None, user["id"]):
        raise HTTPException(403, "Forbidden")
    # include driver location if driver assigned
    if o.get("driver_id"):
        loc = await db.driver_locations.find_one({"driver_id": o["driver_id"]}, {"_id": 0})
        o["driver_location"] = loc
    return o

@api.post("/orders/{oid}/accept")
async def accept_order(oid: str, user=Depends(require_role("driver"))):
    order = await db.orders.find_one({"id": oid})
    if not order:
        raise HTTPException(404, "Order not found")
    if order.get("driver_id"):
        raise HTTPException(409, "Already assigned")
    tl = order.get("timeline", []) + [{"status": "assigned", "at": now_iso()}]
    await db.orders.update_one({"id": oid}, {"$set": {"driver_id": user["id"], "driver_name": user["name"], "status": "assigned", "timeline": tl}})
    o = await db.orders.find_one({"id": oid}, {"_id": 0})
    return o

@api.post("/orders/{oid}/start_shopping")
async def start_shopping(oid: str, user=Depends(require_role("driver"))):
    order = await db.orders.find_one({"id": oid})
    if not order or order.get("driver_id") != user["id"]:
        raise HTTPException(403, "Not your order")
    tl = order.get("timeline", []) + [{"status": "shopping", "at": now_iso()}]
    await db.orders.update_one({"id": oid}, {"$set": {"status": "shopping", "timeline": tl}})
    o = await db.orders.find_one({"id": oid}, {"_id": 0})
    return o

@api.post("/orders/{oid}/items/{product_id}")
async def update_item_status(oid: str, product_id: str, body: ItemStatusIn, user=Depends(require_role("driver"))):
    order = await db.orders.find_one({"id": oid})
    if not order or order.get("driver_id") != user["id"]:
        raise HTTPException(403, "Not your order")
    await db.orders.update_one(
        {"id": oid, "items.product_id": product_id},
        {"$set": {"items.$.status": body.status, "items.$.note": body.note}}
    )
    o = await db.orders.find_one({"id": oid}, {"_id": 0})
    return o

@api.post("/orders/{oid}/out_for_delivery")
async def out_for_delivery(oid: str, user=Depends(require_role("driver"))):
    order = await db.orders.find_one({"id": oid})
    if not order or order.get("driver_id") != user["id"]:
        raise HTTPException(403, "Not your order")
    tl = order.get("timeline", []) + [{"status": "out_for_delivery", "at": now_iso()}]
    await db.orders.update_one({"id": oid}, {"$set": {"status": "out_for_delivery", "timeline": tl}})
    o = await db.orders.find_one({"id": oid}, {"_id": 0})
    return o

@api.post("/orders/{oid}/deliver")
async def deliver(oid: str, body: DeliverIn, user=Depends(require_role("driver"))):
    order = await db.orders.find_one({"id": oid})
    if not order or order.get("driver_id") != user["id"]:
        raise HTTPException(403, "Not your order")
    tl = order.get("timeline", []) + [{"status": "delivered", "at": now_iso()}]
    await db.orders.update_one({"id": oid}, {"$set": {"status": "delivered", "delivery_photo": body.photo_base64, "timeline": tl}})
    o = await db.orders.find_one({"id": oid}, {"_id": 0})
    return o

@api.post("/orders/{oid}/reassign")
async def reassign_order(oid: str, user=Depends(require_role("admin"))):
    await db.orders.update_one({"id": oid}, {"$set": {"driver_id": None, "driver_name": None, "status": "placed"}})
    o = await db.orders.find_one({"id": oid}, {"_id": 0})
    return o

# ---------- Driver location ----------
@api.post("/driver/location")
async def update_driver_location(body: DriverLocationIn, user=Depends(require_role("driver"))):
    doc = {
        "driver_id": user["id"],
        "driver_name": user["name"],
        "latitude": body.latitude,
        "longitude": body.longitude,
        "updated_at": now_iso(),
    }
    await db.driver_locations.update_one({"driver_id": user["id"]}, {"$set": doc}, upsert=True)
    return doc

@api.get("/drivers/locations")
async def drivers_locations(user=Depends(require_role("admin"))):
    locs = await db.driver_locations.find({}, {"_id": 0}).to_list(500)
    return locs

# ---------- Analytics ----------
@api.get("/analytics/summary")
async def analytics(user=Depends(require_role("admin"))):
    total_orders = await db.orders.count_documents({})
    delivered = await db.orders.count_documents({"status": "delivered"})
    active = await db.orders.count_documents({"status": {"$in": ["placed", "assigned", "shopping", "out_for_delivery"]}})
    # revenue
    pipeline = [{"$match": {"payment_status": "paid"}}, {"$group": {"_id": None, "revenue": {"$sum": "$total"}}}]
    agg = await db.orders.aggregate(pipeline).to_list(1)
    revenue = round(agg[0]["revenue"], 2) if agg else 0.0
    drivers_total = await db.users.count_documents({"role": "driver"})
    customers_total = await db.users.count_documents({"role": "customer"})
    products_total = await db.products.count_documents({})
    return {
        "total_orders": total_orders,
        "delivered": delivered,
        "active": active,
        "revenue": revenue,
        "drivers": drivers_total,
        "customers": customers_total,
        "products": products_total,
    }

# ---------- Promo Codes ----------
def _promo_public(p: dict) -> dict:
    p.pop("_id", None)
    return p

@api.get("/promos/validate")
async def validate_promo(code: str, user=Depends(require_role("customer"))):
    p = await db.promos.find_one({"code": code.upper().strip(), "active": True}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Invalid or inactive code")
    if p.get("usage_limit", 0) and p.get("times_used", 0) >= p["usage_limit"]:
        raise HTTPException(400, "Promo fully redeemed")
    if p.get("expires_at"):
        try:
            if datetime.fromisoformat(p["expires_at"].replace("Z", "+00:00")) < datetime.now(timezone.utc):
                raise HTTPException(400, "Promo expired")
        except ValueError:
            pass
    return p

@api.get("/promos")
async def list_promos(user=Depends(require_role("admin"))):
    ps = await db.promos.find({}, {"_id": 0}).sort("code", 1).to_list(200)
    return ps

@api.post("/promos")
async def create_promo(body: PromoIn, user=Depends(require_role("admin"))):
    doc = body.model_dump()
    doc["code"] = doc["code"].upper().strip()
    doc["times_used"] = 0
    doc["created_at"] = now_iso()
    existing = await db.promos.find_one({"code": doc["code"]})
    if existing:
        raise HTTPException(409, "Code already exists")
    await db.promos.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.put("/promos/{code}")
async def update_promo(code: str, body: PromoIn, user=Depends(require_role("admin"))):
    new = body.model_dump()
    new["code"] = new["code"].upper().strip()
    await db.promos.update_one({"code": code.upper()}, {"$set": new})
    p = await db.promos.find_one({"code": new["code"]}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Not found")
    return p

@api.delete("/promos/{code}")
async def delete_promo(code: str, user=Depends(require_role("admin"))):
    await db.promos.delete_one({"code": code.upper()})
    return {"ok": True}

# ---------- Address autocomplete (stub) ----------
NYC_ADDRESSES = [
    {"label": "123 Baobab Street, Brooklyn, NY 11201", "lat": 40.6928, "lng": -73.9903},
    {"label": "455 Malcolm X Blvd, Harlem, NY 10037", "lat": 40.8145, "lng": -73.9401},
    {"label": "78 Fulton Street, Manhattan, NY 10038", "lat": 40.7100, "lng": -74.0055},
    {"label": "1200 Nostrand Ave, Brooklyn, NY 11225", "lat": 40.6620, "lng": -73.9509},
    {"label": "234 Adam Clayton Powell Jr Blvd, NY 10027", "lat": 40.8064, "lng": -73.9451},
    {"label": "567 Flatbush Ave, Brooklyn, NY 11225", "lat": 40.6595, "lng": -73.9629},
    {"label": "89 Utica Ave, Brooklyn, NY 11213", "lat": 40.6702, "lng": -73.9312},
    {"label": "300 Atlantic Ave, Brooklyn, NY 11201", "lat": 40.6907, "lng": -73.9884},
    {"label": "1010 W 145th St, Harlem, NY 10039", "lat": 40.8258, "lng": -73.9426},
    {"label": "44 Court St, Downtown Brooklyn, NY 11201", "lat": 40.6928, "lng": -73.9911},
    {"label": "225 Bedford Ave, Williamsburg, NY 11211", "lat": 40.7168, "lng": -73.9601},
    {"label": "660 Broadway, Bushwick, NY 11206", "lat": 40.7013, "lng": -73.9299},
]

@api.get("/addresses/autocomplete")
async def address_autocomplete(q: str = ""):
    q = (q or "").strip().lower()
    if not q:
        return NYC_ADDRESSES[:6]
    return [a for a in NYC_ADDRESSES if q in a["label"].lower()][:8]

# ---------- Stripe webhook ----------
@app.post("/api/webhooks/stripe")
async def stripe_webhook(request: Request, stripe_signature: Optional[str] = Header(default=None, alias="stripe-signature")):
    payload = await request.body()
    event = None
    if STRIPE_WEBHOOK_SECRET and stripe_signature:
        try:
            event = stripe.Webhook.construct_event(payload, stripe_signature, STRIPE_WEBHOOK_SECRET)
        except Exception:
            raise HTTPException(400, "Invalid signature")
    else:
        # dev/testing mode — accept unsigned events
        try:
            import json as _json
            event = _json.loads(payload.decode() or "{}")
        except Exception:
            raise HTTPException(400, "Invalid payload")

    etype = event.get("type") if isinstance(event, dict) else event["type"]
    data = (event.get("data") or {}).get("object") if isinstance(event, dict) else event["data"]["object"]

    if etype == "checkout.session.completed":
        oid = (data.get("metadata") or {}).get("order_id")
        session_id = data.get("id")
        query = {"id": oid} if oid else {"stripe_session_id": session_id}
        order = await db.orders.find_one(query)
        if order and order.get("payment_status") != "paid":
            await db.orders.update_one({"id": order["id"]}, {"$set": {"payment_status": "paid", "paid_at": now_iso()}})
            order["payment_status"] = "paid"
            await _apply_referral_bonus(order)
    elif etype == "payment_intent.succeeded":
        oid = (data.get("metadata") or {}).get("order_id")
        if oid:
            order = await db.orders.find_one({"id": oid})
            if order and order.get("payment_status") != "paid":
                await db.orders.update_one({"id": oid}, {"$set": {"payment_status": "paid", "paid_at": now_iso()}})
                order["payment_status"] = "paid"
                await _apply_referral_bonus(order)

    return {"received": True}

# ---------- Seed ----------
SEED_PRODUCTS = [
    ("Wakanda African Foods White Garri 10lbs", 21.99, "Grains & Flours", "1 x 10 lb bag", "Authentic West African white garri, hand-processed cassava.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/dt13oy2c_1kwm41ha5zshx.png", None),
    ("Premium Whole African Kola Nuts 1lb", 17.99, "Nuts & Seeds", "1 lb bag", "Traditional whole kola nuts prized across West Africa.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/1a2sui1c_2om7tqwl04n1v.png", "LOW PRICE"),
    ("Obiji Abacha / African Salad", 7.99, "Prepared Foods", "1 pack", "Shredded cassava (abacha) — base for African salad.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/rf83jvlv_3v5ke7lym4cql.png", None),
    ("African Tigernuts | Natural", 6.99, "Nuts & Seeds", "6 oz", "Naturally sweet tigernuts, perfect for kunnu drink.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/vzz9utul_4rgeimoyaj4t8.png", None),
    ("Obiji Foods Ogiri Okpei Seasoning", 8.49, "Spices & Seasonings", "1 pack", "Fermented locust bean seasoning for African soups & stews.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/tw3zdmqu_5o5cyz2sbe30t.png", None),
    ("Global African Foods Palm Oil", 9.99, "Oils & Sauces", "500 ml", "Liberian fresh cold-pressed palm oil.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/j83bo2mm_6nayluigqhh4c.png", None),
    ("Sasun Okra Dehydrated", 3.99, "Vegetables", "1 bag", "Dried okra for classic okra soup.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/23jn8zqz_7d5ipzgh12stb.png", None),
    ("1kg Organic African Bitter Kola Nuts", 28.00, "Nuts & Seeds", "1 kg", "Organic whole bitter kola — treasured natural remedy.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/ktc6mgml_8hmyk3cg35ymx.png", "SALE"),
    ("Jaydek Foods Prekese (Aidan Fruit)", 12.99, "Spices & Seasonings", "1 bag", "Whole aidan fruit pods for aromatic pepper soups.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/f8vnvpmy_9dwd8f4x1mgik.png", None),
    ("African Delights Kenkey", 14.99, "Prepared Foods", "4 balls", "Ga & Fante-style fermented corn dough — ready to steam.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/1oadf4ph_10boklb8b58ki.png", None),
    ("My Sasun Abacha 8oz", 3.99, "Prepared Foods", "8 oz", "Ready-to-soak abacha (shredded cassava).", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/plrs17gm_11p2vmc9r3aq0.png", None),
    ("MAMA AFRICA African Dry Rub", 12.00, "Spices & Seasonings", "2.2 oz", "All-purpose African dry rub for meat and veg.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/vqagupbs_12z7rqu2r2fbi.png", None),
    ("Motherland Goods Prekese Aidan Fruit", 20.00, "Spices & Seasonings", "4 fruit tetrapleura", "Tetrapleura tetraptera whole pods.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/xd8mv4me_13w1sh8ac2hej.png", None),
    ("Kovafood Ground Ogbono", 8.99, "Spices & Seasonings", "8 oz", "Ground ogbono seed for classic ogbono soup.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/lsuq3guw_14ejp1zk9m0k4.png", None),
    ("Eat.Art Salts of Africa Spice Tube Set", 38.75, "Gift Sets", "Gift tube set", "Six curated salts of Africa in beautiful tubes.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/khyzsq6y_15ns7amp4dofi.png", "LOW PRICE"),
    ("African Chevda Snack", 2.99, "Snacks", "10 oz", "Crunchy savory snack mix, made in USA.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/vf4vkgw3_16fs2mp0jofnr.png", None),
    ("Obiji Achi Spice", 5.99, "Spices & Seasonings", "1 pack", "Traditional achi thickener for African soups.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/g8qmqrp9_17edpr9tyvvys.png", None),
    ("Family pack Crunchy African Chinchin", 45.00, "Snacks", "Family pack", "Crunchy sweet fried dough snack — family size.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/uu3ur28s_18lipfydc36dr.png", None),
    ("Nina UGBA", 5.46, "Prepared Foods", "2 oz", "Nina Best Brand fermented oil bean seed (ugba).", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/1sf2n6jm_19uu53p73xudi.png", None),
    ("African Diaspora Foodie Gift Set Pantry Bag", 95.00, "Gift Sets", "Gift bag", "Curated pantry bag for the African diaspora foodie.", "https://customer-assets.emergentagent.com/job_instacart-clone-4/artifacts/6zi2q9lc_20nc75mpurmzr.png", None),
]

@app.on_event("startup")
async def seed():
    # Seed products
    count = await db.products.count_documents({})
    if count == 0:
        docs = []
        for name, price, category, unit, desc, img, discount in SEED_PRODUCTS:
            docs.append({
                "id": str(uuid.uuid4()),
                "name": name,
                "price": price,
                "category": category,
                "unit": unit,
                "description": desc,
                "image_url": img,
                "in_stock": True,
                "discount_label": discount,
                "created_at": now_iso(),
            })
        await db.products.insert_many(docs)
        logging.info("Seeded %d products", len(docs))

    # Seed demo users (idempotent)
    demo_users = [
        {"email": "customer@teedeux.com", "name": "Marcus Vance", "role": "customer", "password": "teedeux1234"},
        {"email": "driver@teedeux.com", "name": "Kwame Driver", "role": "driver", "password": "teedeux1234"},
        {"email": "admin@teedeux.com", "name": "Amara Admin", "role": "admin", "password": "teedeux1234"},
    ]
    for du in demo_users:
        existing = await db.users.find_one({"email": du["email"]})
        if not existing:
            code = _gen_referral_code(du["name"])
            await db.users.insert_one({
                "id": str(uuid.uuid4()),
                "email": du["email"],
                "name": du["name"],
                "role": du["role"],
                "password": hash_pw(du["password"]),
                "referral_code": code,
                "referred_by": None,
                "credits": 0.0,
                "created_at": now_iso(),
            })

    # Backfill referral_code for older users
    async for u in db.users.find({"referral_code": {"$exists": False}}):
        await db.users.update_one({"id": u["id"]}, {"$set": {"referral_code": _gen_referral_code(u.get("name", "FRIEND")), "referred_by": None, "credits": u.get("credits", 0.0)}})

    # Seed promo codes (idempotent by code)
    demo_promos = [
        {"code": "WELCOME10", "kind": "fixed", "value": 10.0, "usage_limit": 0, "expires_at": None, "active": True, "description": "$10 off your first order", "times_used": 0},
        {"code": "FREESHIP", "kind": "free_delivery", "value": 0.0, "usage_limit": 0, "expires_at": None, "active": True, "description": "Free delivery", "times_used": 0},
        {"code": "SAVE15", "kind": "percent", "value": 15.0, "usage_limit": 500, "expires_at": None, "active": True, "description": "15% off your groceries", "times_used": 0},
    ]
    for p in demo_promos:
        exists = await db.promos.find_one({"code": p["code"]})
        if not exists:
            await db.promos.insert_one({**p, "created_at": now_iso()})

    logging.info("Seed complete")


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
