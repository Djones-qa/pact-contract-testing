/**
 * Provider Verification: payment-service
 *
 * Starts the real payment-service Express app and verifies it satisfies
 * all interactions in the Pact file published by order-service.
 */

import { Verifier } from "@pact-foundation/pact";
import { Server } from "http";
import path from "path";
import { app } from "./app";

const PROVIDER_PORT = 3002;
const USE_BROKER = process.env["PACT_BROKER_BASE_URL"] !== undefined;

describe("payment-service provider verification", () => {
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
      provider: "payment-service",
      providerBaseUrl: `http://localhost:${PROVIDER_PORT}`,
      providerStatesSetupUrl: `http://localhost:${PROVIDER_PORT}/_pact/provider-states`,

      publishVerificationResult: USE_BROKER,
      providerVersion: process.env["PACT_PROVIDER_VERSION"] ?? "local",
      providerVersionBranch: process.env["PACT_PROVIDER_BRANCH"] ?? "local",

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
            pactUrls: [path.join(pactDir, "order-service-payment-service.json")],
          }),

      logLevel: "warn" as const,
    };

    await new Verifier(verifierOptions).verifyProvider();
  });
});
