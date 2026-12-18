import "@fontsource-variable/dm-sans";
import "@fontsource-variable/newsreader";
import "@fontsource-variable/newsreader/wght-italic.css";
import "./style.css";
export const metadata = {
  title: "Forma — Furniture & Objects",
  description:
    "Explore sculptural seating, warm lighting and objects for everyday living.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
