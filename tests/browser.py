import os
import uuid
from playwright.sync_api import sync_playwright

with sync_playwright() as pl:
    b = pl.chromium.launch()
    p = b.new_page(viewport={"width": 1440, "height": 960})
    p.on("pageerror", lambda x: print("ERROR", x))
    p.on("console", lambda m: print(m.text[:130]) if m.type == "error" else None)
    p.goto("http://localhost:3000", wait_until="networkidle")
    p.set_viewport_size({"width": 390, "height": 844})
    p.set_default_timeout(12000)

    def click(s):
        p.get_by_text(s, exact=True).first.click()

    click("Chat with Mira")
    click("Lamps under $300")
    p.locator(".feed").get_by_text("Lumi Floor Lamp").wait_for()

    def send(q):
        p.get_by_label("Message Mira").fill(q)
        p.get_by_label("Send", exact=True).click()

    send("under $180")
    assert p.locator(".feed .bubble").last.locator(".row").count() == 1
    p.locator(".feed .bubble").last.get_by_text("Noma Table Lamp").click()
    click("Back to chat")
    send("delivery kitni hai?")
    p.get_by_text("Delivery free hai", exact=False).wait_for()
    click("New chat")
    click("Track my order")
    p.locator(".feed").get_by_text("Sign in", exact=True).wait_for()
    p.get_by_label("Close", exact=True).click()
    click("Cove Lounge Chair")
    click("Add to bag")
    click("Checkout")
    click("Create an account")

    def fill(n, v):
        p.locator("[name=" + n + "]").fill(v)

    fill("email", str(uuid.uuid4()) + "@example.com")
    fill("password", "example-password-123")
    click("Create account")
    fill("name", "Test Buyer")
    fill("phone", "123456789")
    fill("address", "Test Street 123")
    p.locator("dialog .primary").click()
    p.locator("dialog").get_by_text("My orders", exact=True).click()
    p.get_by_text("Confirmed", exact=False).first.wait_for()
    p.get_by_label("Close", exact=True).click()
    click("Chat with Mira")
    click("Track my order")
    p.get_by_text("Latest order · Confirmed").wait_for()
    p.get_by_label("Close", exact=True).click()
    p.get_by_label("Account", exact=True).first.click()
    click("Sign out")
    p.get_by_label("Account", exact=True).first.click()
    fill("email", "admin@forma.store")
    fill("password", os.environ["ADMIN_PASSWORD"])
    click("Sign in")
    click("Run restock agent")
    p.get_by_text("No restocking needed.", exact=False).wait_for()
    click("Mark shipped")
    click("Mark delivered")
    p.get_by_text("Delivered", exact=False).first.wait_for()
    print("Browser flow passed")
