import express, { Request, Response, NextFunction } from "express";

const app = express();
app.use(express.json());

// ─── In-memory product store ──────────────────────────────────────────────────

interface Product {
  id: string;
  name: string;
  price: number;
  currency: string;
  inStock: boolean;
  stockQuantity: number;
}

const productStore: Map<string, Product> = new Map([
  [
    "P001",
    {
      id: "P001",
      name: "Wireless Mechanical Keyboard",
      price: 89.99,
      currency: "USD",
      inStock: true,
      stockQuantity: 42,
    },
  ],
  [
    "P002",
    {
      id: "P002",
      name: "Ergonomic Mouse",
      price: 49.99,
      currency: "USD",
      inStock: false,
      stockQuantity: 0,
    },
  ],
  [
    "P003",
    {
      id: "P003",
      name: "USB-C Hub",
      price: 34.99,
      currency: "USD",
      inStock: true,
      stockQuantity: 15,
    },
  ],
]);

// ─── Routes ───────────────────────────────────────────────────────────────────

app.get("/products", (_req: Request, res: Response) => {
  const products = Array.from(productStore.values()).map(
    ({ id, name, price, currency, inStock }) => ({
      id,
      name,
      price,
      currency,
      inStock,
    })
  );
  res.json({ products });
});

app.get("/products/:id", (req: Request, res: Response) => {
  const product = productStore.get(req.params["id"] ?? "");
  if (product === undefined) {
    res.status(404).json({
      code: "PRODUCT_NOT_FOUND",
      message: "Product not found",
    });
    return;
  }
  res.json(product);
});

app.get("/products/:id/stock", (req: Request, res: Response) => {
  const product = productStore.get(req.params["id"] ?? "");
  if (product === undefined) {
    res.status(404).json({
      code: "PRODUCT_NOT_FOUND",
      message: "Product not found",
    });
    return;
  }
  res.json({ inStock: product.inStock, quantity: product.stockQuantity });
});

// ─── Provider state endpoint (used by Pact verifier) ─────────────────────────

app.post("/_pact/provider-states", (req: Request, res: Response) => {
  const { state } = req.body as { state: string };

  switch (state) {
    case "product with id P001 exists and is in stock":
      productStore.set("P001", {
        id: "P001",
        name: "Wireless Mechanical Keyboard",
        price: 89.99,
        currency: "USD",
        inStock: true,
        stockQuantity: 42,
      });
      break;

    case "product with id P002 exists but is out of stock":
      productStore.set("P002", {
        id: "P002",
        name: "Ergonomic Mouse",
        price: 49.99,
        currency: "USD",
        inStock: false,
        stockQuantity: 0,
      });
      break;

    case "product with id NONEXISTENT does not exist":
      productStore.delete("NONEXISTENT");
      break;

    case "products exist in the catalog":
      // default store already has products — no-op
      break;

    default:
      // Unknown state — log but don't fail
      console.warn(`Unknown provider state: "${state}"`);
  }

  res.status(200).json({ description: state });
});

// ─── Error handler ────────────────────────────────────────────────────────────

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err.stack);
  res.status(500).json({ code: "INTERNAL_ERROR", message: "Internal server error" });
});

export { app };

if (require.main === module) {
  const PORT = process.env["PORT"] ?? 3001;
  app.listen(PORT, () => {
    console.log(`product-service running on port ${PORT}`);
  });
}
