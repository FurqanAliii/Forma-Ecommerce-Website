import Store from "./store";

export const dynamic = "force-dynamic";

export default async function Home() {
  let products = [];
  try {
    const res = await fetch(
      (process.env.API_URL || "http://127.0.0.1:8000") + "/api/shop",
      { cache: "no-store" },
    );
    if (!res.ok) {
      console.error("Initial catalog request failed with status", res.status);
    } else {
      const data = await res.json();
      if (Array.isArray(data.products)) {
        products = data.products;
      } else {
        console.error(
          "Initial catalog response did not contain a product list.",
        );
      }
    }
  } catch (error) {
    console.error("Could not load the initial catalog.", error);
  }
  return <Store initial={products} />;
}
