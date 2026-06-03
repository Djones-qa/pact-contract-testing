/**
 * Consumer Contract: order-service → product-service
 *
 * Defines exactly what the order-service expects from product-service.
 * These interactions generate a Pact file that product-service must verify.
 *
 * Provider states are used to set up the expected server-side data context
 * before each interaction is verified against the real provider.
 */

import path from "path";
import { PactV3, MatchersV3, SpecificationVersion } from "@pact-foundation/pact";
import { ProductServiceClient } from "../clients/product-service.client";
import type { Product, ProductSummary } from "../types";

const { like, eachLike, integer, decimal, boolean: matchBoolean, string: matchString } =
  MatchersV3;

const provider = new PactV3({
  consumer: "order-service",
  provider: "product-service",
  dir: path.resolve(__dirname, "../../../../pacts"),
  spec: SpecificationVersion.SPECIFICATION_VERSION_V3,
  logLevel: "warn",
});

describe("order-service → product-service contract", () => {
  // ─── GET /products/:id — product exists ───────────────────────────────────

  describe("GET /products/:id", () => {
    it("returns a product when it exists", async () => {
      await provider
        .addInteraction({
          states: [{ description: "product with id P001 exists and is in stock" }],
          uponReceiving: "a request to get product P001",
          withRequest: {
            method: "GET",
            path: "/products/P001",
            headers: { Accept: "application/json" },
          },
          willRespondWith: {
            status: 200,
            headers: { "Content-Type": "application/json" },
            body: like({
              id: matchString("P001"),
              name: matchString("Wireless Mechanical Keyboard"),
              price: decimal(89.99),
              currency: matchString("USD"),
              inStock: matchBoolean(true),
              stockQuantity: integer(42),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new ProductServiceClient(mockServer.url);
          const product: Product = await client.getProduct("P001");

          expect(product.id).toBe("P001");
          expect(product.name).toBeDefined();
          expect(typeof product.price).toBe("number");
          expect(product.currency).toBe("USD");
          expect(typeof product.inStock).toBe("boolean");
          expect(typeof product.stockQuantity).toBe("number");
        });
    });

    it("returns 404 when product does not exist", async () => {
      await provider
        .addInteraction({
          states: [{ description: "product with id NONEXISTENT does not exist" }],
          uponReceiving: "a request for a product that does not exist",
          withRequest: {
            method: "GET",
            path: "/products/NONEXISTENT",
            headers: { Accept: "application/json" },
          },
          willRespondWith: {
            status: 404,
            headers: { "Content-Type": "application/json" },
            body: like({
              code: matchString("PRODUCT_NOT_FOUND"),
              message: matchString("Product not found"),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new ProductServiceClient(mockServer.url);

          await expect(client.getProduct("NONEXISTENT")).rejects.toMatchObject({
            code: "PRODUCT_NOT_FOUND",
          });
        });
    });

    it("returns product when it is out of stock", async () => {
      await provider
        .addInteraction({
          states: [{ description: "product with id P002 exists but is out of stock" }],
          uponReceiving: "a request to get out-of-stock product P002",
          withRequest: {
            method: "GET",
            path: "/products/P002",
            headers: { Accept: "application/json" },
          },
          willRespondWith: {
            status: 200,
            headers: { "Content-Type": "application/json" },
            body: like({
              id: matchString("P002"),
              name: matchString("Ergonomic Mouse"),
              price: decimal(49.99),
              currency: matchString("USD"),
              inStock: false,
              stockQuantity: integer(0),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new ProductServiceClient(mockServer.url);
          const product: Product = await client.getProduct("P002");

          expect(product.inStock).toBe(false);
          expect(product.stockQuantity).toBe(0);
        });
    });
  });

  // ─── GET /products — list all products ────────────────────────────────────

  describe("GET /products", () => {
    it("returns a list of products", async () => {
      await provider
        .addInteraction({
          states: [{ description: "products exist in the catalog" }],
          uponReceiving: "a request to list all products",
          withRequest: {
            method: "GET",
            path: "/products",
            headers: { Accept: "application/json" },
          },
          willRespondWith: {
            status: 200,
            headers: { "Content-Type": "application/json" },
            body: {
              products: eachLike({
                id: matchString("P001"),
                name: matchString("Wireless Mechanical Keyboard"),
                price: decimal(89.99),
                currency: matchString("USD"),
                inStock: matchBoolean(true),
              }),
            },
          },
        })
        .executeTest(async (mockServer) => {
          const client = new ProductServiceClient(mockServer.url);
          const products: ProductSummary[] = await client.listProducts();

          expect(Array.isArray(products)).toBe(true);
          expect(products.length).toBeGreaterThan(0);

          const first = products[0];
          expect(first).toBeDefined();
          if (first !== undefined) {
            expect(first.id).toBeDefined();
            expect(first.name).toBeDefined();
            expect(typeof first.price).toBe("number");
          }
        });
    });
  });

  // ─── GET /products/:id/stock — stock check ────────────────────────────────

  describe("GET /products/:id/stock", () => {
    it("returns stock status for an in-stock product", async () => {
      await provider
        .addInteraction({
          states: [{ description: "product with id P001 exists and is in stock" }],
          uponReceiving: "a stock check request for in-stock product P001",
          withRequest: {
            method: "GET",
            path: "/products/P001/stock",
            headers: { Accept: "application/json" },
          },
          willRespondWith: {
            status: 200,
            headers: { "Content-Type": "application/json" },
            body: like({
              inStock: true,
              quantity: integer(42),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new ProductServiceClient(mockServer.url);
          const stock = await client.checkStock("P001");

          expect(stock.inStock).toBe(true);
          expect(stock.quantity).toBeGreaterThan(0);
        });
    });

    it("returns out-of-stock status", async () => {
      await provider
        .addInteraction({
          states: [{ description: "product with id P002 exists but is out of stock" }],
          uponReceiving: "a stock check request for out-of-stock product P002",
          withRequest: {
            method: "GET",
            path: "/products/P002/stock",
            headers: { Accept: "application/json" },
          },
          willRespondWith: {
            status: 200,
            headers: { "Content-Type": "application/json" },
            body: like({
              inStock: false,
              quantity: integer(0),
            }),
          },
        })
        .executeTest(async (mockServer) => {
          const client = new ProductServiceClient(mockServer.url);
          const stock = await client.checkStock("P002");

          expect(stock.inStock).toBe(false);
          expect(stock.quantity).toBe(0);
        });
    });
  });
});
