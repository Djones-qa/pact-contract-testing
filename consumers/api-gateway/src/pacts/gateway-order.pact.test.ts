/**
 * Consumer Contract: api-gateway → order-service
 *
 * Defines what the API gateway expects when proxying requests to the order-service.
 * Covers CRUD operations and order lifecycle transitions.
 */

import path from "path";
import { PactV3, MatchersV3, SpecificationVersion } from "@pact-foundation/pact";
import { OrderServiceClient, type Order } from "../clients/order-service.client";

const { like, eachLike, integer, decimal, string: matchString } = MatchersV3;

const provider = new PactV3({
  consumer: "api-gateway",
  provider: "order-service",
  dir: path.resolve(__dirname, "../../../../pacts"),
  spec: SpecificationVersion.SPECIFICATION_VERSION_V3,
  logLevel: "warn",
});

describe("api-gateway → order-service contract", () => {
  // ─── POST /orders — create order ──────────────────────────────────────────

  describe("POST /orders", () => {
    it("creates an order and returns it with pending status", async () => {
      await provider
        .addInteraction({
          states: [
            { description: "customer CUST-42 exists and products P001 and P003 are in stock" },
          ],
          uponReceiving: "a request to create a new order",
          withRequest: {
            method: "POST",
            path: "/orders",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: like({
              customerId: matchString("CUST-42"),
              items: eachLike({
                productId: matchString("P001"),
                quantity: integer(2),
              }),
            }),
          },
          willRespondWith: {
            status: 201,
            headers: { "Content-Type": "application/json" },
            body: like({
              id: matchString("ORD-001"),
              customerId: matchString("CUST-42"),
              items: eachLike({
                productId: matchString("P001"),
                quantity: integer(2),
                unitPrice: decimal(89.99),
              }),
              status: matchString("pending"),
              totalAmount: decimal(179.98),
              currency: matchString("USD"),
              createdAt: matchString("2024-01-15T10:00:00Z"),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new OrderServiceClient(mockServer.url);
          const order: Order = await client.createOrder({
            customerId: "CUST-42",
            items: [{ productId: "P001", quantity: 2 }],
          });

          expect(order.id).toBeDefined();
          expect(order.customerId).toBe("CUST-42");
          expect(order.status).toBe("pending");
          expect(Array.isArray(order.items)).toBe(true);
          expect(order.items.length).toBeGreaterThan(0);
          expect(order.totalAmount).toBeGreaterThan(0);
        });
    });

    it("returns 400 when order items are empty", async () => {
      await provider
        .addInteraction({
          states: [{ description: "order service is running normally" }],
          uponReceiving: "a create order request with no items",
          withRequest: {
            method: "POST",
            path: "/orders",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: like({
              customerId: matchString("CUST-42"),
              items: [],
            }),
          },
          willRespondWith: {
            status: 400,
            headers: { "Content-Type": "application/json" },
            body: like({
              code: matchString("INVALID_ORDER"),
              message: matchString("Order must contain at least one item"),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new OrderServiceClient(mockServer.url);

          await expect(
            client.createOrder({ customerId: "CUST-42", items: [] })
          ).rejects.toMatchObject({ code: "INVALID_ORDER" });
        });
    });
  });

  // ─── GET /orders/:id ───────────────────────────────────────────────────────

  describe("GET /orders/:id", () => {
    it("returns an existing order", async () => {
      await provider
        .addInteraction({
          states: [{ description: "order ORD-001 exists for customer CUST-42" }],
          uponReceiving: "a request to get order ORD-001",
          withRequest: {
            method: "GET",
            path: "/orders/ORD-001",
            headers: { Accept: "application/json" },
          },
          willRespondWith: {
            status: 200,
            headers: { "Content-Type": "application/json" },
            body: like({
              id: matchString("ORD-001"),
              customerId: matchString("CUST-42"),
              items: eachLike({
                productId: matchString("P001"),
                quantity: integer(2),
                unitPrice: decimal(89.99),
              }),
              status: matchString("confirmed"),
              totalAmount: decimal(179.98),
              currency: matchString("USD"),
              createdAt: matchString("2024-01-15T10:00:00Z"),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new OrderServiceClient(mockServer.url);
          const order: Order = await client.getOrder("ORD-001");

          expect(order.id).toBe("ORD-001");
          expect(order.customerId).toBe("CUST-42");
          expect(["pending", "confirmed", "processing", "shipped", "delivered"]).toContain(
            order.status
          );
        });
    });

    it("returns 404 for a non-existent order", async () => {
      await provider
        .addInteraction({
          states: [{ description: "order NONEXISTENT does not exist" }],
          uponReceiving: "a request for an order that does not exist",
          withRequest: {
            method: "GET",
            path: "/orders/NONEXISTENT",
            headers: { Accept: "application/json" },
          },
          willRespondWith: {
            status: 404,
            headers: { "Content-Type": "application/json" },
            body: like({
              code: matchString("ORDER_NOT_FOUND"),
              message: matchString("Order not found"),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new OrderServiceClient(mockServer.url);

          await expect(client.getOrder("NONEXISTENT")).rejects.toMatchObject({
            code: "ORDER_NOT_FOUND",
          });
        });
    });
  });

  // ─── GET /orders?customerId=:id ───────────────────────────────────────────

  describe("GET /orders (by customer)", () => {
    it("returns all orders for a customer", async () => {
      await provider
        .addInteraction({
          states: [{ description: "customer CUST-42 has existing orders" }],
          uponReceiving: "a request to list orders for customer CUST-42",
          withRequest: {
            method: "GET",
            path: "/orders",
            query: { customerId: "CUST-42" },
            headers: { Accept: "application/json" },
          },
          willRespondWith: {
            status: 200,
            headers: { "Content-Type": "application/json" },
            body: {
              orders: eachLike({
                id: matchString("ORD-001"),
                customerId: matchString("CUST-42"),
                status: matchString("confirmed"),
                totalAmount: decimal(179.98),
                currency: matchString("USD"),
                createdAt: matchString("2024-01-15T10:00:00Z"),
              }),
            },
          },
        })
        .executeTest(async (mockServer) => {
          const client = new OrderServiceClient(mockServer.url);
          const orders: Order[] = await client.listOrdersByCustomer("CUST-42");

          expect(Array.isArray(orders)).toBe(true);
          expect(orders.length).toBeGreaterThan(0);
          orders.forEach((order) => {
            expect(order.customerId).toBe("CUST-42");
          });
        });
    });
  });

  // ─── POST /orders/:id/cancel ───────────────────────────────────────────────

  describe("POST /orders/:id/cancel", () => {
    it("cancels a pending order", async () => {
      await provider
        .addInteraction({
          states: [{ description: "order ORD-002 exists and is in pending status" }],
          uponReceiving: "a cancel request for pending order ORD-002",
          withRequest: {
            method: "POST",
            path: "/orders/ORD-002/cancel",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
          },
          willRespondWith: {
            status: 200,
            headers: { "Content-Type": "application/json" },
            body: like({
              id: matchString("ORD-002"),
              status: matchString("cancelled"),
              customerId: matchString("CUST-42"),
              totalAmount: decimal(89.99),
              currency: matchString("USD"),
              createdAt: matchString("2024-01-15T09:00:00Z"),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new OrderServiceClient(mockServer.url);
          const order: Order = await client.cancelOrder("ORD-002");

          expect(order.id).toBe("ORD-002");
          expect(order.status).toBe("cancelled");
        });
    });

    it("returns 409 when cancelling a shipped order", async () => {
      await provider
        .addInteraction({
          states: [{ description: "order ORD-003 exists and has already shipped" }],
          uponReceiving: "a cancel request for a shipped order ORD-003",
          withRequest: {
            method: "POST",
            path: "/orders/ORD-003/cancel",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
          },
          willRespondWith: {
            status: 409,
            headers: { "Content-Type": "application/json" },
            body: like({
              code: matchString("ORDER_CANNOT_BE_CANCELLED"),
              message: matchString("Shipped orders cannot be cancelled"),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new OrderServiceClient(mockServer.url);

          await expect(client.cancelOrder("ORD-003")).rejects.toMatchObject({
            code: "ORDER_CANNOT_BE_CANCELLED",
          });
        });
    });
  });
});
