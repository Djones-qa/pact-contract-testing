import express, { Request, Response, NextFunction } from "express";

const app = express();
app.use(express.json());

// ─── In-memory payment store ──────────────────────────────────────────────────

type PaymentStatus = "pending" | "authorized" | "captured" | "failed" | "refunded";

interface Payment {
  paymentId: string;
  orderId: string;
  status: PaymentStatus;
  amount: number;
  currency: string;
  processedAt: string;
}

const paymentStore: Map<string, Payment> = new Map([
  [
    "PAY-001",
    {
      paymentId: "PAY-001",
      orderId: "ORD-001",
      status: "captured",
      amount: 89.99,
      currency: "USD",
      processedAt: "2024-01-15T10:30:00Z",
    },
  ],
  [
    "PAY-002",
    {
      paymentId: "PAY-002",
      orderId: "ORD-002",
      status: "refunded",
      amount: 49.99,
      currency: "USD",
      processedAt: "2024-01-14T09:00:00Z",
    },
  ],
]);

const SUPPORTED_CURRENCIES = new Set(["USD", "EUR", "GBP", "CAD", "AUD"]);
const DECLINED_TOKENS = new Set(["tok_card_declined", "tok_insufficient_funds"]);

let paymentCounter = 100;

// ─── Routes ───────────────────────────────────────────────────────────────────

interface CreatePaymentBody {
  orderId: string;
  customerId: string;
  amount: number;
  currency: string;
  paymentMethod: { type: string; token: string };
}

app.post("/payments", (req: Request, res: Response) => {
  const body = req.body as CreatePaymentBody;

  if (!SUPPORTED_CURRENCIES.has(body.currency)) {
    res.status(422).json({
      code: "UNSUPPORTED_CURRENCY",
      message: `Currency ${body.currency} is not supported`,
    });
    return;
  }

  if (DECLINED_TOKENS.has(body.paymentMethod.token)) {
    res.status(402).json({
      code: "PAYMENT_DECLINED",
      message: "Payment was declined by the issuer",
    });
    return;
  }

  paymentCounter++;
  const payment: Payment = {
    paymentId: `PAY-${paymentCounter}`,
    orderId: body.orderId,
    status: "authorized",
    amount: body.amount,
    currency: body.currency,
    processedAt: new Date().toISOString(),
  };
  paymentStore.set(payment.paymentId, payment);

  res.status(201).json(payment);
});

app.get("/payments/:id", (req: Request, res: Response) => {
  const payment = paymentStore.get(req.params["id"] ?? "");
  if (payment === undefined) {
    res.status(404).json({
      code: "PAYMENT_NOT_FOUND",
      message: "Payment not found",
    });
    return;
  }
  res.json(payment);
});

app.post("/payments/:id/refund", (req: Request, res: Response) => {
  const payment = paymentStore.get(req.params["id"] ?? "");

  if (payment === undefined) {
    res.status(404).json({
      code: "PAYMENT_NOT_FOUND",
      message: "Payment not found",
    });
    return;
  }

  if (payment.status === "refunded") {
    res.status(409).json({
      code: "ALREADY_REFUNDED",
      message: "Payment has already been refunded",
    });
    return;
  }

  const refunded: Payment = {
    ...payment,
    status: "refunded",
    processedAt: new Date().toISOString(),
  };
  paymentStore.set(refunded.paymentId, refunded);

  res.json(refunded);
});

// ─── Provider state endpoint ──────────────────────────────────────────────────

app.post("/_pact/provider-states", (req: Request, res: Response) => {
  const { state } = req.body as { state: string };

  switch (state) {
    case "customer CUST-42 has a valid payment method on file":
      // default state — valid card token is not in the declined set
      break;

    case "customer has a declined card on file":
      // DECLINED_TOKENS already contains the test token — no-op
      break;

    case "payment service is running normally":
      // no-op — service is already running
      break;

    case "payment PAY-001 exists and is captured":
      paymentStore.set("PAY-001", {
        paymentId: "PAY-001",
        orderId: "ORD-001",
        status: "captured",
        amount: 89.99,
        currency: "USD",
        processedAt: "2024-01-15T10:30:00Z",
      });
      break;

    case "payment PAY-002 is already refunded":
      paymentStore.set("PAY-002", {
        paymentId: "PAY-002",
        orderId: "ORD-002",
        status: "refunded",
        amount: 49.99,
        currency: "USD",
        processedAt: "2024-01-14T09:00:00Z",
      });
      break;

    case "payment NONEXISTENT does not exist":
      paymentStore.delete("NONEXISTENT");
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
  const PORT = process.env["PORT"] ?? 3002;
  app.listen(PORT, () => {
    console.log(`payment-service running on port ${PORT}`);
  });
}
