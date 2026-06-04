/**
 * Consumer Contract: order-service → payment-service
 *
 * Defines exactly what the order-service expects from payment-service.
 * Covers the happy path, declined payments, and refunds.
 */

import path from "path";
import { PactV3, MatchersV3, SpecificationVersion } from "@pact-foundation/pact";
import { PaymentServiceClient } from "../clients/payment-service.client";
import type { PaymentRequest, PaymentResponse } from "../types";

const { like, decimal, string: matchString } = MatchersV3;

const provider = new PactV3({
  consumer: "order-service",
  provider: "payment-service",
  dir: path.resolve(__dirname, "../../../../pacts"),
  spec: SpecificationVersion.SPECIFICATION_VERSION_V3,
  logLevel: "warn",
});

const validPaymentRequest: PaymentRequest = {
  orderId: "ORD-001",
  customerId: "CUST-42",
  amount: 89.99,
  currency: "USD",
  paymentMethod: {
    type: "card",
    token: "tok_visa_test",
  },
};

describe("order-service → payment-service contract", () => {
  // ─── POST /payments — create payment ──────────────────────────────────────

  describe("POST /payments", () => {
    it("creates a payment and returns authorized status", async () => {
      await provider
        .addInteraction({
          states: [
            { description: "customer CUST-42 has a valid payment method on file" },
          ],
          uponReceiving: "a request to create a payment for order ORD-001",
          withRequest: {
            method: "POST",
            path: "/payments",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: like({
              orderId: matchString("ORD-001"),
              customerId: matchString("CUST-42"),
              amount: decimal(89.99),
              currency: matchString("USD"),
              paymentMethod: like({
                type: matchString("card"),
                token: matchString("tok_visa_test"),
              }),
            }),
          },
          willRespondWith: {
            status: 201,
            headers: { "Content-Type": "application/json" },
            body: like({
              paymentId: matchString("PAY-001"),
              orderId: matchString("ORD-001"),
              status: matchString("authorized"),
              amount: decimal(89.99),
              currency: matchString("USD"),
              processedAt: matchString("2024-01-15T10:30:00Z"),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new PaymentServiceClient(mockServer.url);
          const payment: PaymentResponse = await client.createPayment(validPaymentRequest);

          expect(payment.paymentId).toBeDefined();
          expect(payment.orderId).toBe("ORD-001");
          expect(payment.status).toBe("authorized");
          expect(payment.amount).toBe(89.99);
          expect(payment.currency).toBe("USD");
          expect(payment.processedAt).toBeDefined();
        });
    });

    it("returns 402 when payment is declined", async () => {
      const declinedRequest: PaymentRequest = {
        ...validPaymentRequest,
        paymentMethod: { type: "card", token: "tok_card_declined" },
      };

      await provider
        .addInteraction({
          states: [{ description: "customer has a declined card on file" }],
          uponReceiving: "a payment request with a declined card",
          withRequest: {
            method: "POST",
            path: "/payments",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: like({
              orderId: matchString("ORD-001"),
              customerId: matchString("CUST-42"),
              amount: decimal(89.99),
              currency: matchString("USD"),
              paymentMethod: like({
                type: matchString("card"),
                token: matchString("tok_card_declined"),
              }),
            }),
          },
          willRespondWith: {
            status: 402,
            headers: { "Content-Type": "application/json" },
            body: like({
              code: matchString("PAYMENT_DECLINED"),
              message: matchString("Payment was declined by the issuer"),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new PaymentServiceClient(mockServer.url);

          await expect(client.createPayment(declinedRequest)).rejects.toMatchObject({
            code: "PAYMENT_DECLINED",
          });
        });
    });

    it("returns 422 when currency is unsupported", async () => {
      const invalidCurrencyRequest: PaymentRequest = {
        ...validPaymentRequest,
        currency: "XYZ",
      };

      await provider
        .addInteraction({
          states: [{ description: "payment service is running normally" }],
          uponReceiving: "a payment request with an unsupported currency",
          withRequest: {
            method: "POST",
            path: "/payments",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: like({
              orderId: matchString("ORD-001"),
              customerId: matchString("CUST-42"),
              amount: decimal(89.99),
              currency: matchString("XYZ"),
              paymentMethod: like({
                type: matchString("card"),
                token: matchString("tok_visa_test"),
              }),
            }),
          },
          willRespondWith: {
            status: 422,
            headers: { "Content-Type": "application/json" },
            body: like({
              code: matchString("UNSUPPORTED_CURRENCY"),
              message: matchString("Currency XYZ is not supported"),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new PaymentServiceClient(mockServer.url);

          await expect(client.createPayment(invalidCurrencyRequest)).rejects.toMatchObject({
            code: "UNSUPPORTED_CURRENCY",
          });
        });
    });
  });

  // ─── GET /payments/:id — retrieve payment ────────────────────────────────

  describe("GET /payments/:id", () => {
    it("returns payment details for an existing payment", async () => {
      await provider
        .addInteraction({
          states: [{ description: "payment PAY-001 exists and is captured" }],
          uponReceiving: "a request to get payment PAY-001",
          withRequest: {
            method: "GET",
            path: "/payments/PAY-001",
            headers: { Accept: "application/json" },
          },
          willRespondWith: {
            status: 200,
            headers: { "Content-Type": "application/json" },
            body: like({
              paymentId: matchString("PAY-001"),
              orderId: matchString("ORD-001"),
              status: matchString("captured"),
              amount: decimal(89.99),
              currency: matchString("USD"),
              processedAt: matchString("2024-01-15T10:30:00Z"),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new PaymentServiceClient(mockServer.url);
          const payment: PaymentResponse = await client.getPaymentStatus("PAY-001");

          expect(payment.paymentId).toBe("PAY-001");
          expect(payment.status).toBe("captured");
        });
    });

    it("returns 404 when payment does not exist", async () => {
      await provider
        .addInteraction({
          states: [{ description: "payment NONEXISTENT does not exist" }],
          uponReceiving: "a request for a payment that does not exist",
          withRequest: {
            method: "GET",
            path: "/payments/NONEXISTENT",
            headers: { Accept: "application/json" },
          },
          willRespondWith: {
            status: 404,
            headers: { "Content-Type": "application/json" },
            body: like({
              code: matchString("PAYMENT_NOT_FOUND"),
              message: matchString("Payment not found"),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new PaymentServiceClient(mockServer.url);

          await expect(client.getPaymentStatus("NONEXISTENT")).rejects.toMatchObject({
            code: "PAYMENT_NOT_FOUND",
          });
        });
    });
  });

  // ─── POST /payments/:id/refund ────────────────────────────────────────────

  describe("POST /payments/:id/refund", () => {
    it("refunds a captured payment successfully", async () => {
      await provider
        .addInteraction({
          states: [{ description: "payment PAY-001 exists and is captured" }],
          uponReceiving: "a refund request for captured payment PAY-001",
          withRequest: {
            method: "POST",
            path: "/payments/PAY-001/refund",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: like({
              reason: matchString("Customer requested cancellation"),
            }),
          },
          willRespondWith: {
            status: 200,
            headers: { "Content-Type": "application/json" },
            body: like({
              paymentId: matchString("PAY-001"),
              orderId: matchString("ORD-001"),
              status: matchString("refunded"),
              amount: decimal(89.99),
              currency: matchString("USD"),
              processedAt: matchString("2024-01-15T11:00:00Z"),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new PaymentServiceClient(mockServer.url);
          const refund: PaymentResponse = await client.refundPayment(
            "PAY-001",
            "Customer requested cancellation"
          );

          expect(refund.paymentId).toBe("PAY-001");
          expect(refund.status).toBe("refunded");
        });
    });

    it("returns 409 when trying to refund an already-refunded payment", async () => {
      await provider
        .addInteraction({
          states: [{ description: "payment PAY-002 is already refunded" }],
          uponReceiving: "a refund request for an already-refunded payment",
          withRequest: {
            method: "POST",
            path: "/payments/PAY-002/refund",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: like({
              reason: matchString("Duplicate refund attempt"),
            }),
          },
          willRespondWith: {
            status: 409,
            headers: { "Content-Type": "application/json" },
            body: like({
              code: matchString("ALREADY_REFUNDED"),
              message: matchString("Payment has already been refunded"),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new PaymentServiceClient(mockServer.url);

          await expect(
            client.refundPayment("PAY-002", "Duplicate refund attempt")
          ).rejects.toMatchObject({ code: "ALREADY_REFUNDED" });
        });
    });
  });
});
