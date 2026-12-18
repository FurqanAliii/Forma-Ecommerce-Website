import asyncio
import hashlib
import os
import secrets
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from typing import Literal
from uuid import UUID

import psycopg
import stripe
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from agents import replenish, style

origin = os.getenv("STORE_URL", "http://localhost:3000").rstrip("/")
stripe.api_key = os.getenv("STRIPE_SECRET_KEY")
webhook = os.getenv("STRIPE_WEBHOOK_SECRET")
cards = bool(stripe.api_key and webhook)
admin = os.getenv("ADMIN_PASSWORD", "")


def db():
    return psycopg.connect(
        os.environ["DATABASE_URL"], row_factory=dict_row, connect_timeout=5
    )


@asynccontextmanager
async def lifespan(app):
    with db() as c:
        c.execute(Path(__file__).with_name("schema.sql").read_text())
    worker = asyncio.create_task(report_loop())
    try:
        yield
    finally:
        worker.cancel()
        with suppress(asyncio.CancelledError):
            await worker


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


@app.middleware("http")
async def protect(req: Request, call_next):
    if req.method != "GET" and req.url.path != "/api/webhook":
        if (
            req.headers.get("origin") != origin
            or req.headers.get("content-type", "").split(";")[0] != "application/json"
        ):
            return JSONResponse({"detail": "Request blocked"}, 403)
    response = await call_next(req)
    response.headers["Cache-Control"] = "private, no-store"
    return response


def limit(req: Request):
    # The private API trusts the edge proxy to overwrite this header.
    key = digest(req.url.path + req.headers.get("x-real-ip", req.client.host))
    with db() as c:
        c.execute("DELETE FROM limits WHERE expiry<=now()")
        count = c.execute(
            """INSERT INTO limits(bucket,expiry) VALUES(%s,now()+interval '1 minute')
        ON CONFLICT(bucket) DO UPDATE SET hits=limits.hits+1 RETURNING hits""",
            (key,),
        ).fetchone()
    if count["hits"] > 12:
        raise HTTPException(429, "Please try again in a minute.")


def current(req: Request):
    with db() as c:
        row = c.execute(
            "SELECT email FROM sessions WHERE token=%s AND expires>now()",
            (digest(req.cookies.get("sid", "")),),
        ).fetchone()
    return row["email"] if row else None


def user(email=Depends(current)):
    if not email:
        raise HTTPException(401, "Sign in to continue.")
    return email


def staff(email=Depends(user)):
    if email != "staff":
        raise HTTPException(403, "Staff access required.")


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)
    signup: bool = False


def password_hash(password, salt):
    return hashlib.scrypt(
        password.encode(), salt=salt.encode(), n=2**15, r=8, p=3, maxmem=67108864
    ).hex()


@app.post("/api/auth", dependencies=[Depends(limit)])
def auth(data: Credentials, res: Response):
    email = data.email.lower()
    with db() as c:
        if email == "admin@forma.store":
            if (
                data.signup
                or len(admin) < 16
                or not secrets.compare_digest(digest(admin), digest(data.password))
            ):
                raise HTTPException(401, "Invalid credentials.")
            email = "staff"
        elif data.signup:
            salt = secrets.token_hex(16)
            if not c.execute(
                "INSERT INTO customers VALUES(%s,%s) ON CONFLICT DO NOTHING",
                (email, salt + ":" + password_hash(data.password, salt)),
            ).rowcount:
                raise HTTPException(409, "Cannot register. Try signing in.")
        else:
            row = c.execute(
                "SELECT password FROM customers WHERE email=%s", (email,)
            ).fetchone()
            salt, expected = row["password"].split(":") if row else ("missing", "")
            if not secrets.compare_digest(password_hash(data.password, salt), expected):
                raise HTTPException(401, "Invalid credentials.")
        token = secrets.token_urlsafe(32)
        c.execute("DELETE FROM sessions WHERE expires<=now()")
        c.execute(
            "INSERT INTO sessions VALUES(%s,%s,now()+interval '1 day')",
            (digest(token), email),
        )
        res.set_cookie(
            "sid",
            token,
            httponly=True,
            secure=origin.startswith("https://"),
            samesite="lax",
            max_age=86400,
        )
    return email


@app.post("/api/logout")
def logout(req: Request, res: Response):
    with db() as c:
        c.execute(
            "DELETE FROM sessions WHERE token=%s", (digest(req.cookies.get("sid", "")),)
        )
    res.delete_cookie("sid")
    return True


def products():
    with db() as c:
        return c.execute("SELECT * FROM products ORDER BY id").fetchall()


@app.get("/api/shop")
def shop(email=Depends(current)):
    return dict(
        products=products(),
        email=email,
        cards=cards,
        ai=bool(os.getenv("GEMINI_API_KEY")),
    )


class Prompt(Input):
    query: str = Field(min_length=2, max_length=400)


@app.post("/api/style", dependencies=[Depends(limit)])
def stylist(data: Prompt):
    return style(data.query, products())


class Item(Input):
    id: int = Field(ge=0, le=100000)
    qty: int = Field(ge=1, le=10, strict=True)


class Checkout(Input):
    id: UUID
    name: str = Field(min_length=2, max_length=80)
    phone: str = Field(pattern=r"^[+0-9 ()-]{7,22}$")
    address: str = Field(min_length=10, max_length=300)
    items: list[Item] = Field(min_length=1, max_length=30)
    payment: Literal["COD", "Card"]


@app.post("/api/orders", dependencies=[Depends(limit)])
def checkout(data: Checkout, email=Depends(user)):
    if data.payment == "Card" and not cards:
        raise HTTPException(400, "Cards unavailable.")
    if email == "staff":
        raise HTTPException(403, "Use a customer account.")
    with db() as c:
        # Serialize retries and acquire product locks in stable order.
        c.execute("SELECT pg_advisory_xact_lock(%s)", (data.id.int >> 65,))
        old = c.execute(
            "SELECT id,checkout_url,owner FROM orders WHERE id=%s", (data.id,)
        ).fetchone()
        if old:
            if old["owner"] != email:
                raise HTTPException(409, "Duplicate order reference.")
            return old
        items = []
        if len(set(i.id for i in data.items)) != len(data.items):
            raise HTTPException(400, "Duplicate product.")
        for i in sorted(data.items, key=lambda x: x.id):
            p = c.execute(
                "UPDATE products SET stock=stock-%s WHERE id=%s AND stock>=%s RETURNING id,price,name",
                (i.qty, i.id, i.qty),
            ).fetchone()
            if not p:
                raise HTTPException(409, "Stock changed. Please review your bag.")
            items.append(dict(p, qty=i.qty))
        total = sum(i["price"] * i["qty"] for i in items)
        shipping = data.model_dump(include={"name", "phone", "address"})
        url = None
        if data.payment == "Card":
            try:
                session = stripe.checkout.Session.create(
                    mode="payment",
                    payment_method_types=["card"],
                    customer_email=email,
                    metadata={"order": str(data.id)},
                    idempotency_key=str(data.id),
                    success_url=origin + "/?orders=1",
                    cancel_url=origin + "/?orders=1",
                    line_items=[
                        dict(
                            quantity=i["qty"],
                            price_data=dict(
                                currency="usd",
                                unit_amount=i["price"] * 100,
                                product_data={"name": i["name"]},
                            ),
                        )
                        for i in items
                    ],
                )
                url = session.url
            except stripe.StripeError:
                raise HTTPException(502, "Checkout unavailable. Try again.")
        c.execute(
            "INSERT INTO orders(id,owner,shipping,items,total,status,payment,checkout_url) VALUES(%s,%s,%s,%s,%s,%s,%s,%s)",
            (
                data.id,
                email,
                Jsonb(shipping),
                Jsonb(items),
                total,
                "Awaiting payment" if url else "Confirmed",
                data.payment,
                url,
            ),
        )
    return dict(id=data.id, checkout_url=url)


@app.post("/api/webhook")
async def paid(req: Request):
    if not cards:
        raise HTTPException(404)
    try:
        event = stripe.Webhook.construct_event(
            await req.body(), req.headers.get("stripe-signature", ""), webhook
        )
    except (ValueError, stripe.SignatureVerificationError):
        raise HTTPException(400)
    if event.type not in ["checkout.session.completed", "checkout.session.expired"]:
        return True
    session = event.data.object
    if not session.metadata or "order" not in session.metadata:
        return True
    with db() as c:
        row = c.execute(
            "SELECT * FROM orders WHERE id=%s AND status='Awaiting payment' FOR UPDATE",
            (session.metadata.order,),
        ).fetchone()
        if not row:
            return True
        if event.type.endswith("expired"):
            for i in row["items"]:
                c.execute(
                    "UPDATE products SET stock=stock+%s WHERE id=%s",
                    (i["qty"], i["id"]),
                )
            status = "Expired"
        elif (
            session.payment_status == "paid"
            and session.currency == "usd"
            and session.amount_total == row["total"] * 100
        ):
            status = "Paid"
        else:
            raise HTTPException(400)
        c.execute(
            "UPDATE orders SET status=%s,checkout_url=NULL WHERE id=%s",
            (status, row["id"]),
        )
    return True


@app.get("/api/orders")
def orders(email=Depends(user)):
    with db() as c:
        return c.execute(
            "SELECT * FROM orders WHERE owner=%s OR %s='staff' ORDER BY created DESC LIMIT 100",
            (email, email),
        ).fetchall()


@app.post("/api/ship/{oid}", dependencies=[Depends(staff)])
def ship(oid: UUID):
    with db() as c:
        if not c.execute(
            """UPDATE orders SET status=CASE WHEN status='Shipped' THEN 'Delivered' ELSE 'Shipped' END
        WHERE id=%s AND status IN ('Confirmed','Paid','Shipped')""",
            (oid,),
        ).rowcount:
            raise HTTPException(409)
    return True


@app.post("/api/restock", dependencies=[Depends(staff)])
def restock(item: Item):
    with db() as c:
        c.execute("UPDATE products SET stock=stock+%s WHERE id=%s", (item.qty, item.id))
    return True


@app.post("/api/plan", dependencies=[Depends(staff), Depends(limit)])
def plan():
    with db() as c:
        rows = c.execute(
            """WITH demand AS (SELECT (item->>'id')::int id,sum((item->>'qty')::int) sold
            FROM orders CROSS JOIN LATERAL jsonb_array_elements(items) item
            WHERE created>now()-interval '7 days' AND status NOT IN ('Expired','Awaiting payment') GROUP BY 1)
            SELECT p.id,p.name,p.stock,coalesce(d.sold,0) sold FROM products p LEFT JOIN demand d USING(id)"""
        ).fetchall()
    return replenish(rows)


def daily_report():
    # One worker per database, even with multiple API replicas.
    with db() as c:
        if not c.execute("SELECT pg_try_advisory_xact_lock(-1) AS acquired").fetchone()[
            "acquired"
        ]:
            return
        if not c.execute(
            "SELECT 1 FROM inventory_reports WHERE day=CURRENT_DATE"
        ).fetchone():
            c.execute(
                "INSERT INTO inventory_reports(report) VALUES(%s)", (Jsonb(plan()),)
            )


async def report_loop():
    while True:
        try:
            await asyncio.to_thread(daily_report)
        except Exception:
            import logging

            logging.exception("Daily inventory report failed. Retrying in one hour.")
        await asyncio.sleep(3600)


@app.get("/api/report", dependencies=[Depends(staff)])
def report():
    with db() as c:
        row = c.execute(
            "SELECT day,report FROM inventory_reports ORDER BY day DESC LIMIT 1"
        ).fetchone()
        if row:
            return {
                **row["report"],
                "note": f"Daily report ({row['day']}) · " + row["report"]["note"],
            }


class Conversation(Input):
    messages: list[str] = Field(max_length=6)
    query: str = Field(min_length=1, max_length=400)


@app.post("/api/chat", dependencies=[Depends(limit)])
def chat(data: Conversation):
    from agents import generate

    if any(len(m) > 650 for m in data.messages):
        raise HTTPException(422, "Message too long")
    inventory = [p for p in products() if p["stock"]]
    reply = generate(
        'You are Mira, the Forma furniture shop assistant. Reply in the latest user language, including Roman Urdu. Use the recent turns for follow-ups. Discuss only the store and interiors. Recommend only supplied products within budget. Ask a clarifying question if needed. Delivery is free in 5–10 business days, returns within 30 days, manufacturing warranty two years. Never claim access to orders or actions. Direct tracking questions to Track my order. Never request personal data. Return JSON {"note":"short text without markdown","ids":[up to three integer catalog IDs or empty]}.',
        {"products": inventory, "recent": data.messages, "question": data.query},
    )
    if (
        not isinstance(reply, dict)
        or not isinstance(reply.get("note"), str)
        or not reply["note"].strip()
    ):
        return None
    allowed = {p["id"] for p in inventory}
    ids = reply.get("ids", [])
    valid = (
        [x for x in ids if type(x) == int and x in allowed]
        if isinstance(ids, list)
        else []
    )
    return dict(note=reply["note"][:600], ids=list(dict.fromkeys(valid))[:3], ai=True)


@app.get("/api/latest-status")
def latest_status(email=Depends(user)):
    with db() as c:
        return c.execute(
            "SELECT status FROM orders WHERE owner=%s ORDER BY created DESC LIMIT 1",
            (email,),
        ).fetchone()
