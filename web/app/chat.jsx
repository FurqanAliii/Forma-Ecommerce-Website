import { useState, useRef, useEffect } from "react";
import { Send, Sparkles, RotateCcw } from "lucide-react";

// No provider key is required for store policies and basic product matching.
function localReply(q, history, products) {
  const s = q.toLowerCase();
  const ur =
    /\b(mujhe|mujhy|mera|kya|chahiye|chahye|dikhao|hai|kitna|kitni|sasta|batao|mein|kaise|kahan|sasti|saste)\b/.test(
      s,
    );
  const say = (en, roman) => ({ note: ur ? roman : en });
  if (/\b(hi|hello|hey|salam|aoa|assalam)\b/.test(s))
    return {
      note: "Hello! Assalam o alaikum. Which room are you shopping for?",
    };
  if (/return|refund|wap(i|a)s/.test(s))
    return say(
      "You have 30 days from receipt to request a return. Keep the original packaging and email care@forma.store with your order number.",
      "Delivery ke 30 din ke andar order number ke saath care@forma.store par email karein. Original packing sambhal kar rakhein.",
    );
  if (/shipping|delivery|deliver|kab aye/.test(s) && !s.includes("cash"))
    return say(
      "Standard delivery is free and usually takes 5–10 business days.",
      "Delivery free hai aur aam tor par 5–10 working days lagte hain.",
    );
  if (/warrant|guarante/.test(s))
    return { note: "Manufacturing defects are covered for two years." };
  if (/cash|payment|cod/.test(s))
    return {
      note: "Cash on delivery is available. Checkout shows all currently enabled payment options.",
    };
  if (/thank|shukriya/.test(s))
    return { note: "You’re welcome! I’m here if you need another suggestion." };
  const previous = history.findLast((t) => t.ids?.length);
  const budget = s.match(
    /(?:under|below|max|budget|up to|\$)\s*\$?([\d,]+)|([\d,]+)\s*(?:se kam|tak|dollars)/,
  );
  let cap = budget
    ? Number((budget[1] || budget[2]).replaceAll(",", ""))
    : Infinity;
  const cheap = /cheap|less expensive|sast|affordable/.test(s);
  const category = [
    [/sofa|couch/, "sofa"],
    [/lamp|light/, "lighting"],
    [/chair|kursi/, "chair"],
    [/vase/, "vase"],
    [/table/, "tables"],
    [/decor/, "decor"],
    [/seat/, "seating"],
    [/ottoman/, "ottoman"],
    [/walnut/, "walnut"],
    [/reading|bedroom/, "lighting"],
    [/living room|lounge/, "seating"],
  ].find(([r]) => r.test(s))?.[1];
  const prior = products.find((p) => p.id === previous?.ids[0]);
  if (
    !category &&
    prior &&
    /size|dimension|measure|price|cost|material|qeemat/.test(s)
  )
    return {
      note:
        prior.name +
        " · $" +
        prior.price +
        " · " +
        prior.material +
        " · " +
        prior.dimensions +
        " cm (W × D × H)",
      ids: [prior.id],
      category: previous.category,
    };
  const filter = category || previous?.category || "";
  if (
    !category &&
    !budget &&
    !cheap &&
    !/recommend|suggest|show|furniture|dikhao/.test(s)
  )
    return say(
      "Try “show me lamps under $200”, or ask about shipping, returns or your order.",
      "Aap “lamp $200 se kam” likh sakte hain ya delivery aur returns ka pooch sakte hain.",
    );
  if (cheap && prior && !category)
    cap = Math.min(
      cap,
      Math.max(
        ...products
          .filter((p) => previous.ids.includes(p.id))
          .map((p) => p.price),
      ) - 1,
    );
  const choices = products
    .filter(
      (p) =>
        p.stock &&
        [p.name, p.material, p.category]
          .join(" ")
          .toLowerCase()
          .includes(filter) &&
        p.price <= cap,
    )
    .sort((a, b) => a.price - b.price);
  return {
    ...say(
      choices.length
        ? "Here are my picks, starting with the lowest price. Tap a piece for details."
        : "No match in that range. Try a higher budget or another category.",
      choices.length
        ? "Ye options milay hain. Details ke liye product par tap karein."
        : "Is range mein koi match nahi mila. Budget ya category badal kar dekhein.",
    ),
    ids: choices.slice(0, 3).map((p) => p.id),
    category: filter,
  };
}

export default function Chat({
  visible,
  products,
  email,
  ai,
  request,
  row,
  login,
}) {
  const [turns, setTurns] = useState([]),
    [text, setText] = useState(""),
    [waiting, setWaiting] = useState("");
  const feed = useRef();
  useEffect(() => {
    if (visible) feed.current.scrollTop = feed.current.scrollHeight;
  }, [visible, turns, waiting]);
  async function send(value) {
    const q = value.trim();
    if (!q || waiting) return;
    setWaiting(q);
    setText("");
    let answer;
    try {
      // Account data stays out of model context, including on subsequent turns.
      if (
        /track|my order|order status|mera order|order kahan|parcel/i.test(q)
      ) {
        if (!email || email === "staff")
          answer = {
            note: "Sign in with a customer account to check your latest order.",
            login: !email,
            private: true,
          };
        else {
          const order = await request("latest-status");
          answer = {
            note: order
              ? "Latest order · " + order.status
              : "No orders yet on this account.",
            private: true,
          };
        }
      } else {
        const messages = turns
          .filter((t) => !t.private)
          .slice(-3)
          .flatMap((t) => [
            "Shopper: " + t.q,
            "Mira: " + t.note + " " + (t.ids || []).join(","),
          ]);
        if (ai) answer = await request("chat", { messages, query: q });
        answer ||= localReply(q, turns, products);
      }
    } catch (e) {
      answer = { note: e.message || "Please try again.", private: true };
    }
    setTurns((old) => [...old.slice(-29), { q, ...answer }]);
    setWaiting("");
  }
  return (
    <section className="conversation" hidden={!visible}>
      <div className="mode">
        <Sparkles size={16} />
        {ai ? "AI chat · Gemini" : "Catalog chat · Offline rules"}
        <button
          disabled={!!waiting}
          onClick={() => {
            setTurns([]);
            setText("");
          }}
        >
          <RotateCcw size={14} />
          New chat
        </button>
      </div>
      <div className="feed" role="log" ref={feed}>
        <div className="bubble">
          Hi, I’m Mira! I can help you choose furniture, check delivery times or
          track your latest order. English ya Roman Urdu mein poochhein.
        </div>
        {turns.map((t, i) => (
          <div key={i}>
            <div className="bubble mine">{t.q}</div>
            <div className="bubble">
              {t.note}
              {t.login && (
                <button className="under" onClick={login}>
                  Sign in
                </button>
              )}
              {t.ids
                ?.map((id) => products.find((p) => p.id === id))
                .filter(Boolean)
                .map((p) => row(p))}
              {ai && !t.ai && !t.private && <small>Catalog reply</small>}
            </div>
          </div>
        ))}
        {waiting && (
          <>
            <div className="bubble mine">{waiting}</div>
            <div className="bubble">Mira is typing…</div>
          </>
        )}
      </div>
      <div className="chips">
        {["Lamps under $300", "Track my order", "Returns", "Shipping"].map(
          (q) => (
            <button disabled={!!waiting} key={q} onClick={() => send(q)}>
              {q}
            </button>
          ),
        )}
      </div>
      <form
        className="ask"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input
          aria-label="Message Mira"
          placeholder="Message Mira…"
          value={text}
          maxLength={400}
          onChange={(e) => setText(e.target.value)}
        />
        <button disabled={!!waiting || !text.trim()} aria-label="Send">
          <Send size={19} />
        </button>
      </form>
      <small>
        {ai ? "Recent chat is sent to Gemini. " : ""}Please leave out personal
        details.
      </small>
    </section>
  );
}
