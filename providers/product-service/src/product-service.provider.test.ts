/**
 * Provider Verification: product-service
 *
 * Starts the real product-service Express app and verifies it satisfies
 * every interaction in the Pact file published by order-service.
 *
 * When running in CI against the Pact Broker, set:
 *   PACT_BROKER_BASE_URL
 *   PACT_BROKER_TOKEN
 *   PACT_PROVIDER_VERSION (git SHA)
 *   PACT_PROVIDER_BRANCH
 */

import { Verifier } from "@pact-foundation/pact";
import { Server } from "http";
import path from "path";
import { app } from "./app";

const PROVIDER_PORT = 3001;
const USE_BROKER = process.env["PACT_BROKER_BASE_URL"] !== undefined;

describe("product-service provider verification", () => {
  let server: Server;

  beforeAll((done) => {
    server = app.listen(PROVIDER_PORT, done);
  });

  afterAll((done) => {
    server.close(done);
  });

  it("satisfies all consumer contracts", async () => {
    const pactDir = path.resolve(__dirname, "../../../pacts");

    const verifierOptions = {
      provider: "product-service",
      providerBaseUrl: `http://localhost:${PROVIDER_PORT}`,

      // Provider state endpoint defined in app.ts
      providerStatesSetupUrl: `http://localhost:${PROVIDER_PORT}/_pact/provider-states`,

      // Publish results back to the broker
      publishVerificationResult: USE_BROKER,
      providerVersion: process.env["PACT_PROVIDER_VERSION"] ?? "local",
      providerVersionBranch: process.env["PACT_PROVIDER_BRANCH"] ?? "local",

      // Source: broker in CI, local pact files during development
      ...(USE_BROKER
        ? {
            pactBrokerUrl: process.env["PACT_BROKER_BASE_URL"],
            pactBrokerToken: process.env["PACT_BROKER_TOKEN"],
            consumerVersionSelectors: [
              { mainBranch: true },
              { deployedOrReleased: true },
            ],
          }
        : {
            pactUrls: [path.join(pactDir, "order-service-product-service.json")],
          }),

      logLevel: "warn" as const,
    };

    await new Verifier(verifierOptions).verifyProvider();
  });
});
