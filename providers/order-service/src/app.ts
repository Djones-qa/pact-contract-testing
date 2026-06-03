import express, { Request, Response, NextFunction } from "express";

const app = express();
app.use(express.json());

// ─── In-memory order store ────────────────────────────────────────────────────

type OrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

interface OrderItem {
  productId: string;
  quantity: number;
  unitPrice: number;
}

interface Order {
  id: string;
  customerId: string;
  items: OrderItem[];
  status: OrderStatus;
  totalAmount: number;
  currency: string;
  createdAt: string;
}

const orderStore: Map<string, Order> = new Map([
  [
    "ORD-001",
    {
      id: "ORD-001",
      customerId: "CUST-42",
      items: [{ productId: "P001", quantity: 2, unitPrice: 89.99 }],
      status: "confirmed",
      totalAmount: 179.98,
      currency: "USD",
      createdAt: "2024-01-15T10:00:00Z",
    },
  ],
  [
    "ORD-002",
    {
      id: "ORD-002",
      customerId: "CUST-42",
      items: [{ productId: "P002", quantity: 1, unitPrice: 49.99 }],
      status: "pending",
      totalAmount: 49.99,
      currency: "USD",
      createdAt: "2024-01-15T09:00:00Z",
    },
  ],
  [
    "ORD-003",
    {
      id: "ORD-003",
      customerId: "CUST-42",
      items: [{ productId: "P003", quantity: 3, unitPrice: 34.99 }],
      status: "shipped",
      totalAmount: 104.97,
      currency: "USD",
      createdAt: "2024-01-14T08:00:00Z",
    },
  ],
]);

let orderCounter = 10;

// ─── Routes ───────────────────────────────────────────────────────────────────

interface CreateOrderBody {
  customerId: string;
  items: Array<{ productId: string; quantity: number }>;
}

// Mock product prices — in a real service this would query product-service
const PRODUCT_PRICES: Record<string, number> = {
  P001: 89.99,
  P002: 49.99,
  P003: 34.99,
};

app.post("/orders", (req: Request, res: Response) => {
  const body = req.body as CreateOrderBody;

  if (!Array.isArray(body.items) || body.items.length === 0) {
    res.status(400).json({
      code: "INVALID_ORDER",
      message: "Order must contain at least one item",
    });
    return;
  }

  orderCounter++;
  const items: OrderItem[] = body.items.map((item) => ({
    productId: item.productId,
    quantity: item.quantity,
    unitPrice: PRODUCT_PRICES[item.productId] ?? 0,
  }));

  const totalAmount = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const order: Order = {
    id: `ORD-${String(orderCounter).padStart(3, "0")}`,
    customerId: body.customerId,
    items,
    status: "pending",
    totalAmount: Math.round(totalAmount * 100) / 100,
    currency: "USD",
    createdAt: new Date().toISOString(),
  };
  orderStore.set(order.id, order);

  res.status(201).json(order);
});

app.get("/orders", (req: Request, res: Response) => {
  const customerId = req.query["customerId"] as string | undefined;
  const allOrders = Array.from(orderStore.values());

  const orders = customerId !== undefined
    ? allOrders.filter((o) => o.customerId === customerId)
    : allOrders;

  res.json({ orders });
});

app.get("/orders/:id", (req: Request, res: Response) => {
  const order = orderStore.get(req.params["id"] ?? "");
  if (order === undefined) {
    res.status(404).json({
      code: "ORDER_NOT_FOUND",
      message: "Order not found",
    });
    return;
  }
  res.json(order);
});

app.post("/orders/:id/cancel", (req: Request, res: Response) => {
  const order = orderStore.get(req.params["id"] ?? "");

  if (order === undefined) {
    res.status(404).json({
      code: "ORDER_NOT_FOUND",
      message: "Order not found",
    });
    return;
  }

  const nonCancellableStatuses: OrderStatus[] = ["shipped", "delivered"];
  if (nonCancellableStatuses.includes(order.status)) {
    res.status(409).json({
      code: "ORDER_CANNOT_BE_CANCELLED",
      message: "Shipped orders cannot be cancelled",
    });
    return;
  }

  const cancelled: Order = { ...order, status: "cancelled" };
  orderStore.set(cancelled.id, cancelled);
  res.json(cancelled);
});

// ─── Provider state endpoint ──────────────────────────────────────────────────

app.post("/_pact/provider-states", (req: Request, res: Response) => {
  const { state } = req.body as { state: string };

  switch (state) {
    case "customer CUST-42 exists and products P001 and P003 are in stock":
      // default store supports this — no-op
      break;

    case "order ORD-001 exists for customer CUST-42":
      orderStore.set("ORD-001", {
        id: "ORD-001",
        customerId: "CUST-42",
        items: [{ productId: "P001", quantity: 2, unitPrice: 89.99 }],
        status: "confirmed",
        totalAmount: 179.98,
        currency: "USD",
        createdAt: "2024-01-15T10:00:00Z",
      });
      break;

    case "order NONEXISTENT does not exist":
      orderStore.delete("NONEXISTENT");
      break;

    case "customer CUST-42 has existing orders":
      // ORD-001 is already in store — no-op
      break;

    case "order ORD-002 exists and is in pending status":
      orderStore.set("ORD-002", {
        id: "ORD-002",
        customerId: "CUST-42",
        items: [{ productId: "P002", quantity: 1, unitPrice: 49.99 }],
        status: "pending",
        totalAmount: 49.99,
        currency: "USD",
        createdAt: "2024-01-15T09:00:00Z",
      });
      break;

    case "order ORD-003 exists and has already shipped":
      orderStore.set("ORD-003", {
        id: "ORD-003",
        customerId: "CUST-42",
        items: [{ productId: "P003", quantity: 3, unitPrice: 34.99 }],
        status: "shipped",
        totalAmount: 104.97,
        currency: "USD",
        createdAt: "2024-01-14T08:00:00Z",
      });
      break;

    case "order service is running normally":
      // no-op
      break;

    default:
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
  const PORT = process.env["PORT"] ?? 3000;
  app.listen(PORT, () => {
    console.log(`order-service running on port ${PORT}`);
  });
}
