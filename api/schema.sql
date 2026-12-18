CREATE TABLE IF NOT EXISTS products(
 id integer PRIMARY KEY, name text NOT NULL, category text NOT NULL,
 material text NOT NULL, dimensions text NOT NULL, price integer NOT NULL CHECK(price>0),
 stock integer NOT NULL DEFAULT 12 CHECK(stock>=0));
INSERT INTO products(id,name,category,material,dimensions,price) VALUES
(0,'Cove Lounge Chair','Seating','Ivory bouclé / oak','84 × 82 × 75',649),
(1,'Noma Table Lamp','Lighting','Amber glass / walnut','32 × 32 × 36',165),
(2,'Halo Vase','Decor','Sand stoneware','24 × 10 × 29',78),
(3,'Onda Coffee Table','Tables','Smoked walnut','120 × 68 × 34',795),
(4,'Moss Ottoman','Seating','Olive velvet','60 × 60 × 40',285),
(5,'Lumi Floor Lamp','Lighting','Pleated paper / steel','45 × 45 × 148',295),
(6,'Cove Sofa','Seating','Ivory bouclé','226 × 96 × 78',1890),
(7,'Elio Dining Chair','Seating','Walnut / paper cord','55 × 52 × 76',340),
(8,'Terra Pitcher','Decor','Ribbed terracotta','18 × 16 × 25',64)
ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS customers(email text PRIMARY KEY, password text NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token text PRIMARY KEY,email text NOT NULL,expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS orders(
 id uuid PRIMARY KEY, owner text NOT NULL, shipping jsonb NOT NULL, items jsonb NOT NULL,
 total integer NOT NULL CHECK(total>0), status text NOT NULL, created timestamptz DEFAULT now(), payment text NOT NULL,
 checkout_url text);
CREATE INDEX IF NOT EXISTS orders_by_owner ON orders(owner,created DESC);
CREATE TABLE IF NOT EXISTS limits(bucket text PRIMARY KEY,hits integer DEFAULT 1,expiry timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS inventory_reports(
 day date PRIMARY KEY DEFAULT CURRENT_DATE, report jsonb NOT NULL);
