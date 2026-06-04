/**
 * Provider Verification: payment-service
 *
 * Starts the real payment-service Express app and verifies it satisfies
 * all interactions in the Pact file published by order-service.
 *
 * Without a broker, the consumer pipeline uploads pacts as an artifact and the
 * provider pipeline downloads them to the /pacts directory before this runs.
 */

import { Verifier } from "@pact-foundation/pact";
import { Server } from "http";
import path from "path";
import fs from "fs";
import { app } from "./app";

const PROVIDER_PORT = 3002;
const USE_BROKER = !!process.env["PACT_BROKER_BASE_URL"];
const LOCAL_PACT = path.resolve(__dirname, "../../../pacts/order-service-payment-service.json");
const HAS_LOCAL_PACT = fs.existsSync(LOCAL_PACT);

const SKIP = !USE_BROKER && !HAS_LOCAL_PACT;

describe("payment-service provider verification", () => {
  if (SKIP) {
    it.skip("no pact source available — set PACT_BROKER_BASE_URL or run consumer tests first", () => {
      // intentionally skipped
    });
    return;
  }

  let server: Server;

  beforeAll((done) => {
    server = app.listen(PROVIDER_PORT, done);
  });

  afterAll((done) => {
    server.close(done);
  });

  it("satisfies all consumer contracts", async () => {
    const verifierOptions = {
      provider: "payment-service",
      providerBaseUrl: `http://localhost:${PROVIDER_PORT}`,
      providerStatesSetupUrl: `http://localhost:${PROVIDER_PORT}/_pact/provider-states`,

      publishVerificationResult: USE_BROKER,
      providerVersion: process.env["PACT_PROVIDER_VERSION"] ?? "local",
      providerVersionBranch: process.env["PACT_PROVIDER_BRANCH"] ?? "local",

      ...(USE_BROKER
        ? {
            pactBrokerUrl: process.env["PACT_BROKER_BASE_URL"] as string,
            pactBrokerToken: process.env["PACT_BROKER_TOKEN"] as string,
            consumerVersionSelectors: [
              { mainBranch: true },
              { deployedOrReleased: true },
            ],
          }
        : {
            pactUrls: [LOCAL_PACT],
          }),

      logLevel: "warn" as const,
    };

    await new Verifier(verifierOptions).verifyProvider();
  });
});
