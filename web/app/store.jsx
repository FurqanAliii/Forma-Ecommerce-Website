"use client";
import Chat from "./chat";
import { useState, useEffect, useRef } from "react";
import {
  Search,
  Heart,
  UserRound,
  ShoppingBag,
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  Menu,
  X,
  Plus,
  Minus,
  Truck,
  Check,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  LogOut,
} from "lucide-react";

const money = (n) => "$" + n.toLocaleString("en-US");
const slides = [
  [
    "home",
    "The living collection",
    "Softer spaces,",
    "slower living.",
    "Thoughtfully crafted furniture and objects for a home that feels like you.",
    6,
  ],
  [
    "1",
    "The lighting edit",
    "A warmer",
    "kind of light.",
    "From the bedside to your reading nook, find a softer glow.",
    1,
  ],
  [
    "4",
    "The seating edit",
    "Settle into",
    "quiet comfort.",
    "Discover generous curves and fabrics you’ll want to touch.",
    4,
  ],
];
const categories = ["All", "Seating", "Tables", "Lighting", "Decor"];
const rooms = {
  "Living room": [6, 3, 0, 4, 5, 2],
  Bedroom: [1, 4, 2, 5],
  "Dining room": [7, 8, 2, 1],
};
async function request(path, body) {
  let res;
  try {
    res = await fetch(
      "/api/" + path,
      body === undefined
        ? { cache: "no-store" }
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          },
    );
  } catch {
    throw Error(
      "Store services are unavailable. Check that the API and database are running, then retry.",
    );
  }
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw Error(
      typeof error.detail === "string"
        ? error.detail
        : res.status >= 500
          ? "Store services are temporarily unavailable. Please try again shortly."
          : "Please check your details and try again.",
    );
  }
  return res.json();
}
function useSaved(key, empty) {
  const [value, set] = useState(empty);
  useEffect(() => {
    try {
      set(JSON.parse(localStorage.getItem(key)) ?? empty);
    } catch {}
  }, [key]);
  return [
    value,
    (v) => {
      set(v);
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch {}
    },
  ];
}
export default function Store({ initial }) {
  const [shop, setShop] = useState({ products: initial }),
    [bag, setBag] = useSaved("forma.bag", {}),
    [likes, setLikes] = useSaved("forma.likes", []);
  const [panel, setPanel] = useState(""),
    [menu, setMenu] = useState(""),
    [index, setIndex] = useState(0),
    [selected, select] = useState(0),
    [filter, setFilter] = useState("Featured"),
    [query, setQuery] = useState(""),
    [sort, setSort] = useState("Featured");
  const [orders, setOrders] = useState([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [signup, setSignup] = useState(false),
    [resume, setResume] = useState(false),
    [plan, setPlan] = useState(null);
  const dialog = useRef(),
    orderId = useRef(),
    collection = useRef();
  const { products, email, cards, ai } = shop,
    staff = email === "staff";
  const find = (id) => products.find((p) => p.id === id);
  const cart = products.filter((p) => bag[p.id]),
    count = cart.reduce((s, p) => s + bag[p.id], 0),
    total = cart.reduce((s, p) => s + p.price * bag[p.id], 0);
  const [pic, label, title, italic, copy, feature] = slides[index];
  const p = find(selected);
  async function run(fn) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    const data = await request("shop");
    setShop(data);
    return data;
  }
  function open(name) {
    setMenu("");
    setError("");
    setPanel(name);
    if (name === "Search") setQuery("");
  }
  async function account() {
    setOrders(await request("orders"));
    if ((await request("shop")).email === "staff")
      setPlan(await request("report"));
    open("My orders");
  }
  useEffect(() => {
    run(async () => {
      let data = await refresh();
      if (location.search.includes("orders=1") && data.email) {
        await account();
        history.replaceState(null, "", "/");
      }
    });
  }, []);
  useEffect(() => {
    if (panel) {
      dialog.current.showModal();
      dialog.current.scrollTop = 0;
      document.body.style.overflow = "hidden";
    } else {
      dialog.current.close();
      document.body.style.overflow = "";
    }
  }, [panel, selected]);
  function browse(category) {
    open("");
    setFilter(category);
    setSort("Featured");
    collection.current.scrollIntoView({ behavior: "smooth" });
  }
  const [fromChat, setFromChat] = useState(false);
  function view(id) {
    setFromChat(panel === "Chat with Mira");
    if (find(id)) {
      select(id);
      open("Product");
    }
  }
  function heart(id) {
    setLikes(
      likes.includes(id) ? likes.filter((x) => x !== id) : [...likes, id],
    );
  }
  function change(id, qty) {
    orderId.current = null;
    setBag({ ...bag, [id]: Math.min(10, find(id).stock, Math.max(0, qty)) });
  }
  function signIn(checkout) {
    setResume(checkout);
    setSignup(false);
    open("Account");
  }
  const links = (
    <>
      {["Shop", "Rooms"].map((x) => (
        <div key={x} className="dropdown">
          <button onClick={() => setMenu(menu === x ? "" : x)}>
            {x}
            <ChevronDown size={14} />
          </button>
          {menu === x && (
            <div className="options">
              {(x === "Shop" ? categories : Object.keys(rooms)).map((y) => (
                <button key={y} onClick={() => browse(y)}>
                  {y === "All" ? "Shop all" : y}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
      <button onClick={() => browse("New arrivals")}>New Arrivals</button>
      <button onClick={() => open("Our story")}>Our Story</button>
    </>
  );
  function favorite(product) {
    return (
      <button
        className="favorite"
        aria-label={"Save " + product.name}
        aria-pressed={likes.includes(product.id)}
        onClick={() => heart(product.id)}
      >
        <Heart
          size={18}
          fill={likes.includes(product.id) ? "currentColor" : "none"}
        />
      </button>
    );
  }
  function row(product, edit = false) {
    return (
      <div className="row" key={product.id}>
        <button onClick={() => view(product.id)}>
          <img src={"/" + product.id + ".webp"} alt={product.name} />
        </button>
        <div>
          <button onClick={() => view(product.id)}>{product.name}</button>
          <small>{product.material}</small>
          {edit && (
            <div className="step">
              <button
                aria-label="Decrease"
                onClick={() => change(product.id, bag[product.id] - 1)}
              >
                <Minus size={14} />
              </button>
              {bag[product.id]}
              <button
                aria-label="Increase"
                onClick={() => change(product.id, bag[product.id] + 1)}
              >
                <Plus size={14} />
              </button>
            </div>
          )}
        </div>
        <span>{money(product.price * (edit ? bag[product.id] : 1))}</span>
      </div>
    );
  }
  let list = products.filter((x) =>
    rooms[filter]
      ? rooms[filter].includes(x.id)
      : categories.includes(filter) && filter !== "All"
        ? x.category === filter
        : true,
  );
  if (filter === "New arrivals") list = list.reverse().slice(0, 4);
  if (sort !== "Featured")
    list.sort((a, b) => (a.price - b.price) * (sort === "Low" ? 1 : -1));
  const matches = products.filter((x) =>
    [x.name, x.category, x.material]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const action = (text, click, disabled = false) => (
    <button
      className="primary full"
      onClick={click}
      disabled={busy || disabled}
    >
      {busy ? "Please wait…" : text}
      <ArrowRight size={18} />
    </button>
  );
  const submit = (fn) => (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    run(() => fn(data));
  };
  return (
    <>
      <aside>Complimentary shipping on all orders</aside>
      <header>
        <button
          className="mobile"
          aria-label="Menu"
          onClick={() => open("Explore")}
        >
          <Menu />
        </button>
        <a href="/" className="brand">
          FORMA
        </a>
        <nav>{links}</nav>
        <div className="tools">
          <button aria-label="Search" onClick={() => open("Search")}>
            <Search />
          </button>
          <button
            aria-label="Account"
            onClick={() => (email ? run(account) : signIn(false))}
          >
            <UserRound />
          </button>
          <button aria-label="Wishlist" onClick={() => open("Wishlist")}>
            <Heart />
            {likes.length > 0 && <b>{likes.length}</b>}
          </button>
          <button
            aria-label="Shopping bag"
            onClick={() => open("Shopping bag")}
          >
            <ShoppingBag />
            <b>{count}</b>
          </button>
        </div>
      </header>
      {!panel && error && (
        <div className="error" role="alert">
          {error} <button onClick={() => run(refresh)}>Retry</button>
        </div>
      )}
      <main onClick={() => setMenu("")}>
        <section className={"hero slide" + index}>
          <img
            key={pic}
            className="scene"
            src={"/" + pic + ".webp"}
            alt={find(feature)?.name || "Warm modern living room"}
            fetchPriority="high"
          />
          <div className="copy">
            <div className="tag">{label}</div>
            <h1>
              {title}
              <br />
              <em>{italic}</em>
            </h1>
            <p>{copy}</p>
            <button
              className="primary"
              onClick={() => browse(["All", "Lighting", "Seating"][index])}
            >
              Shop collection <ArrowRight size={19} />
            </button>
          </div>
          <button
            className="spot"
            aria-label="View featured product"
            onClick={() => view(feature)}
          >
            <Plus size={19} />
          </button>
          <div className="dots">
            {slides.map((s, i) => (
              <button
                aria-label={"Slide " + (i + 1)}
                key={i}
                className={index === i ? "active" : ""}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
          <div className="arrows">
            {[-1, 1].map((d) => (
              <button
                key={d}
                aria-label={d === 1 ? "Next slide" : "Previous slide"}
                onClick={() => setIndex((index + d + 3) % 3)}
              >
                {d === 1 ? <ArrowRight /> : <ArrowLeft />}
              </button>
            ))}
          </div>
        </section>
        <section className="collection" ref={collection}>
          <div className="heading">
            <h2>
              {filter === "Featured"
                ? "Bestsellers"
                : filter === "All"
                  ? "Shop all"
                  : filter}
            </h2>
            {filter === "Featured" ? (
              <button className="under" onClick={() => browse("All")}>
                View all products <ArrowRight size={17} />
              </button>
            ) : (
              <select
                aria-label="Sort"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option>Featured</option>
                <option value="Low">Price low to high</option>
                <option value="High">Price high to low</option>
              </select>
            )}
          </div>
          {filter !== "Featured" && (
            <div className="chips">
              {categories.map((c) => (
                <button
                  key={c}
                  aria-pressed={filter === c}
                  onClick={() => setFilter(c)}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
          <div className="grid">
            {list.length ? (
              list.slice(0, filter === "Featured" ? 4 : 9).map((x) => (
                <article key={x.id}>
                  <button className="card" onClick={() => view(x.id)}>
                    <div>
                      <img src={"/" + x.id + ".webp"} alt={x.name} />
                    </div>
                    <strong>{x.name}</strong>
                    <span>{money(x.price)}</span>
                    {x.stock > 0 && x.stock <= 3 && (
                      <small className="stockNote">Only {x.stock} left</small>
                    )}
                  </button>
                  {favorite(x)}
                  {(!x.stock || x.id === 0 || x.id === 2) && (
                    <small className="badge">
                      {!x.stock
                        ? "Sold out"
                        : x.id === 0
                          ? "Bestseller"
                          : "New"}
                    </small>
                  )}
                </article>
              ))
            ) : (
              <div className="emptyCatalog" role="status">
                <h3>
                  {products.length
                    ? "No pieces in this collection."
                    : "The collection is unavailable right now."}
                </h3>
                <p>
                  {products.length
                    ? "Try another category or browse the full collection."
                    : "Check the store connection, then try loading the catalog again."}
                </p>
                <button
                  className="under"
                  onClick={() =>
                    products.length ? browse("All") : run(refresh)
                  }
                >
                  {products.length ? "Browse all pieces" : "Reload the catalog"}
                  <ArrowRight size={17} />
                </button>
              </div>
            )}
          </div>
        </section>
        <div className="benefits">
          <span>
            <Truck />
            Free delivery
          </span>
          <span>
            <RotateCcw />
            30-day returns
          </span>
          <span>
            <ShieldCheck />
            2-year warranty
          </span>
        </div>
      </main>
      <footer className="siteFooter">
        <div className="footerMain">
          <div className="footerBrand">
            <a className="brand" href="/">
              FORMA
            </a>
            <p>
              Thoughtful furniture and objects for a home that feels like you.
            </p>
            <button className="footerExplore" onClick={() => browse("All")}>
              Explore the collection <ArrowRight size={16} />
            </button>
          </div>
          <div className="footerGroup">
            <h3>Explore</h3>
            <button onClick={() => browse("All")}>Shop all</button>
            <button onClick={() => browse("Seating")}>Seating</button>
            <button onClick={() => browse("Lighting")}>Lighting</button>
            <button onClick={() => browse("Decor")}>Objects & decor</button>
          </div>
          <div className="footerGroup">
            <h3>Help</h3>
            <button onClick={() => open("Our story")}>Our story</button>
            <button onClick={() => open("Delivery & returns")}>
              Delivery & returns
            </button>
            <a href="mailto:care@forma.store">Contact us</a>
          </div>
          <div className="footerGroup">
            <h3>Your Forma</h3>
            <button onClick={() => (email ? run(account) : signIn(false))}>
              {email ? "My orders" : "Sign in or create an account"}
            </button>
            <button onClick={() => open("Wishlist")}>Wishlist</button>
            <button onClick={() => open("Shopping bag")}>Shopping bag</button>
          </div>
        </div>
        <div className="footerBottom">
          <p>© 2026 Forma Studio. All rights reserved.</p>
          <span>Furniture, from discovery to delivery.</span>
        </div>
      </footer>
      <button className="stylist" onClick={() => open("Chat with Mira")}>
        <MessageCircle size={19} />
        Chat with Mira
      </button>
      <dialog
        ref={dialog}
        className={panel === "Chat with Mira" ? "chatPanel" : ""}
        aria-label={panel || "Store"}
        onCancel={() => open("")}
        onClick={(e) => {
          if (
            e.target === dialog.current &&
            e.clientX < dialog.current.getBoundingClientRect().left
          )
            open("");
        }}
      >
        <div className="top">
          <h2>
            {panel === "Product"
              ? p?.name
              : staff && panel === "My orders"
                ? "Studio dashboard"
                : panel === "Account"
                  ? signup
                    ? "Create your account"
                    : "Your Forma account"
                  : panel}
          </h2>
          <button aria-label="Close" onClick={() => open("")}>
            <X />
          </button>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {panel === "Explore" && (
          <div className="explore">
            {links}
            <button onClick={() => open("Wishlist")}>Wishlist</button>
          </div>
        )}
        {panel === "Search" && (
          <>
            <input
              autoFocus
              type="search"
              placeholder="Search furniture, lighting, materials…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {matches.map((x) => row(x))}
            {!matches.length && <p>No matching pieces.</p>}
          </>
        )}
        {panel === "Wishlist" &&
          (likes.length ? (
            likes
              .map(find)
              .filter(Boolean)
              .map((x) => (
                <div key={x.id} className="liked">
                  {row(x)}
                  {favorite(x)}
                </div>
              ))
          ) : (
            <p>Tap the heart on a piece to save it here.</p>
          ))}
        {panel === "Product" && p && (
          <>
            {fromChat && (
              <button
                className="under"
                style={{ marginBottom: 14 }}
                onClick={() => open("Chat with Mira")}
              >
                Back to chat
              </button>
            )}
            <div className="detail">
              <img src={"/" + p.id + ".webp"} alt={p.name} />
              {favorite(p)}
            </div>
            <h3>{money(p.price)}</h3>
            <p>
              {p.material}
              <br />
              {p.dimensions} cm (W × D × H)
              <br />
              {p.stock} in stock
            </p>
            {action(
              !p.stock
                ? "Sold out"
                : (bag[p.id] || 0) >= Math.min(10, p.stock)
                  ? "View bag"
                  : "Add to bag",
              () => {
                change(p.id, (bag[p.id] || 0) + 1);
                open("Shopping bag");
              },
              !p.stock,
            )}
            <p>Complimentary delivery · 30-day returns</p>
            <h3>Pairs well with</h3>
            {products
              .filter((x) => x.category !== p.category)
              .slice(0, 2)
              .map((x) => row(x))}
          </>
        )}
        {panel === "Shopping bag" &&
          (count ? (
            <>
              {cart.map((x) => row(x, true))}
              <h3>Total {money(total)}</h3>
              {action("Checkout", () =>
                email ? open("Checkout") : signIn(true),
              )}
              <button className="under" onClick={() => open("")}>
                Continue shopping
              </button>
            </>
          ) : (
            <>
              <p>Your bag is empty.</p>
              {action("Discover the collection", () => browse("All"))}
            </>
          ))}
        {panel === "Account" && (
          <div className="accountPanel">
            <div className="accountIntro">
              <span className="accountMark">
                <UserRound size={21} />
              </span>
              <span className="accountKicker">
                {signup ? "JOIN FORMA" : "WELCOME BACK"}
              </span>
              <h3>
                {signup ? "Make yourself at home." : "Your home, in order."}
              </h3>
              <p>
                {resume
                  ? "Sign in or create an account to complete your checkout."
                  : "Sign in to follow your orders and delivery updates."}
              </p>
            </div>
            <form
              className="accountForm"
              onSubmit={submit(async (data) => {
                await request("auth", { ...data, signup });
                await refresh();
                if (resume) open("Checkout");
                else await account();
              })}
            >
              <label>
                Email address
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  required
                />
              </label>
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  autoComplete={signup ? "new-password" : "current-password"}
                  minLength={12}
                  maxLength={128}
                  required
                  placeholder="At least 12 characters"
                />
              </label>
              {action(signup ? "Create account" : "Sign in")}
              <button
                type="button"
                className="accountToggle"
                onClick={() => {
                  setSignup(!signup);
                  setError("");
                }}
              >
                {signup
                  ? "Already have an account? Sign in"
                  : "New to Forma? Create an account"}
              </button>
            </form>
            <p className="accountNote">
              Your account keeps your orders and delivery updates together.
            </p>
          </div>
        )}
        {panel === "Checkout" && (
          <form
            onSubmit={submit(async (data) => {
              orderId.current ??= crypto.randomUUID();
              const result = await request("orders", {
                ...data,
                id: orderId.current,
                items: cart.map((x) => ({ id: x.id, qty: bag[x.id] })),
              });
              setBag({});
              orderId.current = null;
              if (result.checkout_url) {
                location.assign(result.checkout_url);
                return;
              }
              open("Order confirmed");
              await refresh();
            })}
          >
            <p>{email}</p>
            <label>
              Full name
              <input name="name" autoComplete="name" required minLength={2} />
            </label>
            <label>
              Phone
              <input
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                minLength={7}
              />
            </label>
            <label>
              Delivery address
              <textarea
                name="address"
                placeholder="Street, city, postal code, country"
                minLength={10}
                required
              />
            </label>
            <label>
              Payment
              <select name="payment">
                <option value="COD">Cash on delivery</option>
                {cards && <option>Card</option>}
              </select>
            </label>
            <p>Shipping included</p>
            {action("Place order · " + money(total))}
          </form>
        )}
        {panel === "Order confirmed" && (
          <>
            <Check />
            <p>Thank you. You can follow your delivery in My orders.</p>
            {action("My orders", () => run(account))}
          </>
        )}
        {panel === "Signed out" && (
          <div className="signedOutPanel">
            <span className="signedOutMark">
              <Check size={23} />
            </span>
            <span className="accountKicker">SESSION ENDED</span>
            <h3>You’re signed out.</h3>
            <p>
              Your account is safely signed out on this device. Sign in again
              whenever you’re ready to check your orders.
            </p>
            {action("Sign in", () => signIn(false))}
            <button className="accountToggle" onClick={() => open("")}>
              Continue browsing
            </button>
          </div>
        )}
        {panel === "My orders" && (
          <>
            <div className="accountSummary">
              <span className="accountAvatar">
                <UserRound size={20} />
              </span>
              <div className="accountIdentity">
                <small>Signed in as</small>
                <strong>{email}</strong>
              </div>
              <button
                className="signoutButton"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await request("logout", {});
                    setOrders([]);
                    setPlan(null);
                    await refresh();
                    open("Signed out");
                  })
                }
              >
                <LogOut size={16} />
                Sign out
              </button>
            </div>
            {staff && (
              <>
                <h3>Inventory</h3>
                {action("Run restock agent", () =>
                  run(async () => setPlan(await request("plan", {}))),
                )}
                {plan && (
                  <p>
                    {plan.note}
                    <br />
                    {plan.plan
                      .map((x) => x.name + " +" + x.suggested)
                      .join(", ") || "No restocking needed."}
                  </p>
                )}
                {products.map((x) => (
                  <p key={x.id}>
                    {x.name} · {x.stock}{" "}
                    <button
                      onClick={() =>
                        run(async () => {
                          await request("restock", { id: x.id, qty: 5 });
                          setPlan(null);
                          await refresh();
                        })
                      }
                    >
                      +5 units
                    </button>
                  </p>
                ))}
                <h3>Recent orders</h3>
              </>
            )}
            {!orders.length && <p>No orders yet.</p>}
            {orders.map((o) => (
              <div key={o.id} className="order">
                <strong>
                  #{o.id.slice(0, 8)} · {o.status}
                </strong>
                <small>
                  {new Date(o.created).toLocaleDateString()} · {o.payment} ·{" "}
                  {money(o.total)}
                </small>
                {o.items.map((i) => (
                  <p key={i.id}>
                    {i.qty} × {i.name}
                  </p>
                ))}
                {staff && (
                  <p>
                    {o.shipping.name} · {o.shipping.phone}
                    <br />
                    {o.shipping.address}
                  </p>
                )}
                {!staff && o.checkout_url && (
                  <a href={o.checkout_url}>Resume payment</a>
                )}
                {staff &&
                  ["Shipped", "Confirmed", "Paid"].includes(o.status) &&
                  action(
                    o.status === "Shipped" ? "Mark delivered" : "Mark shipped",
                    () =>
                      run(async () => {
                        await request("ship/" + o.id, {});
                        await account();
                      }),
                  )}
              </div>
            ))}
          </>
        )}
        <Chat
          key={email || "guest"}
          visible={panel === "Chat with Mira"}
          products={products}
          email={email}
          ai={ai}
          request={request}
          row={row}
          login={() => signIn(false)}
        />
        {panel === "Our story" && (
          <>
            <img className="wide" src="/home.webp" alt="Forma living room" />
            <h3>A room to slow down in.</h3>
            <p>
              Forma began with a simple pairing, pale bouclé and dark walnut. We
              build each collection around a handful of materials so a lamp
              chosen today can sit comfortably beside a chair you keep for
              years.
            </p>
            {action("Explore Forma", () => browse("All"))}
          </>
        )}
        {panel === "Delivery & returns" && (
          <p>
            Standard delivery is free. Allow 5–10 business days. Request a
            return within 30 days of receipt with your order number at
            care@forma.store. Keep the original packaging. Our two-year warranty
            covers manufacturing defects.
          </p>
        )}
      </dialog>
    </>
  );
}
