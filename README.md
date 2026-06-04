# Pact Contract Testing Suite

[![Consumer Contracts](https://github.com/Djones-qa/pact-contract-testing/actions/workflows/consumer-contracts.yml/badge.svg)](https://github.com/Djones-qa/pact-contract-testing/actions/workflows/consumer-contracts.yml)
[![Provider Verification](https://github.com/Djones-qa/pact-contract-testing/actions/workflows/provider-verification.yml/badge.svg)](https://github.com/Djones-qa/pact-contract-testing/actions/workflows/provider-verification.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Pact](https://img.shields.io/badge/Pact-13.x-E91E8C?logo=pact&logoColor=white)](https://pact.io)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Consumer-driven contract testing for a microservices e-commerce platform using [Pact](https://pact.io). This suite prevents integration failures between services by ensuring each service only changes in ways its consumers have agreed to.

---

## Architecture

```
                        ┌─────────────────────┐
                        │     api-gateway      │
                        │   (consumer)         │
                        └──────────┬──────────┘
                                   │ contract
                                   ▼
┌─────────────────┐     ┌──────────────────────┐     ┌─────────────────────┐
│  product-service│◄────│    order-service      │────►│  payment-service    │
│  (provider)     │     │ (consumer + provider) │     │  (provider)         │
└─────────────────┘     └──────────────────────┘     └─────────────────────┘
         ▲                                                        ▲
         │              ┌──────────────────────┐                 │
         └──────────────│     Pact Broker       │─────────────────┘
                        │  localhost:9292       │
                        │  (contract registry   │
                        │   + verification UI)  │
                        └──────────────────────┘
```

### Service Contracts

| Consumer | Provider | Interactions |
|---|---|---|
| `order-service` | `product-service` | get product, list products, check stock |
| `order-service` | `payment-service` | create payment, get status, refund |
| `api-gateway` | `order-service` | create order, get order, list by customer, cancel |

---

## What Makes This Portfolio-Grade

**Provider States** — Each interaction declares preconditions (`"product P001 exists and is in stock"`, `"payment PAY-002 is already refunded"`) that the provider sets up before verifying. This is what separates real contract testing from basic mock assertions.

**Pact Broker with versioning** — Generated Pact files are published to a self-hosted broker with consumer version and branch tagging. The broker tracks which versions have been verified and by whom.

**`can-i-deploy` CI gate** — Every pipeline checks whether the new version is safe to deploy before the job succeeds. If any consumer's contract hasn't been verified by the provider, the gate blocks the deployment.

**Webhook triggers** — When a consumer publishes a new Pact, the broker fires a `repository_dispatch` webhook that triggers the provider's verification pipeline automatically. No manual coordination needed.

**Strict TypeScript** — All clients, types, and tests are written in TypeScript strict mode. The consumer clients are the exact same code you'd ship — Pact wraps them, not replaces them.

---

## Project Structure

```
pact-contract-testing/
├── consumers/
│   ├── order-service/          # Consumer contracts: order → product, order → payment
│   │   └── src/
│   │       ├── clients/        # Real HTTP clients (ProductServiceClient, PaymentServiceClient)
│   │       ├── pacts/          # Pact consumer tests (*.pact.test.ts)
│   │       └── types.ts        # Shared domain types
│   └── api-gateway/            # Consumer contracts: gateway → order
│       └── src/
│           ├── clients/        # OrderServiceClient
│           └── pacts/          # Pact consumer tests
├── providers/
│   ├── product-service/        # Express app + provider verification test
│   ├── payment-service/        # Express app + provider verification test
│   └── order-service/          # Express app + provider verification test
├── pact-broker/
│   └── docker-compose.yml      # Pact Broker + PostgreSQL
├── scripts/
│   ├── publish-pacts.js        # Publishes generated Pacts to the broker
│   └── can-i-deploy.sh         # CLI helper for manual can-i-deploy checks
├── pacts/                      # Generated Pact files (git-ignored, published to broker)
└── .github/workflows/
    ├── consumer-contracts.yml  # Consumer test pipeline
    └── provider-verification.yml # Provider verification pipeline + can-i-deploy
```

---

## Quick Start

### Prerequisites

- Node.js 18+
- Docker and Docker Compose
- npm 9+

### 1. Install dependencies

```bash
# From project root
npm install --workspaces
```

### 2. Start the Pact Broker

```bash
npm run broker:up
```

The broker UI is available at **http://localhost:9292**. No login required for local development.

### 3. Run consumer tests (generates Pact files)

```bash
# Run all consumer tests
npm run test:consumers

# Or run a specific consumer
npm test --workspace=consumers/order-service
npm test --workspace=consumers/api-gateway
```

Generated Pact files land in `pacts/`:
- `pacts/order-service-product-service.json`
- `pacts/order-service-payment-service.json`
- `pacts/api-gateway-order-service.json`

### 4. Publish Pacts to the broker

```bash
npm run publish:pacts
```

### 5. Run provider verification

```bash
# Verify all providers
npm run test:providers

# Or verify a specific provider
npm test --workspace=providers/product-service
npm test --workspace=providers/payment-service
npm test --workspace=providers/order-service
```

### 6. Check can-i-deploy

```bash
npm run can-i-deploy:order
npm run can-i-deploy:product
npm run can-i-deploy:payment
```

---

## Provider States

Provider states are the key mechanism that makes contract testing reliable. Each consumer interaction declares a state string that the provider must handle to set up the correct data context before verification.

### Examples

| State | Service | What it sets up |
|---|---|---|
| `product with id P001 exists and is in stock` | product-service | P001 in store with `inStock: true, stockQuantity: 42` |
| `product with id P002 exists but is out of stock` | product-service | P002 in store with `inStock: false, stockQuantity: 0` |
| `payment PAY-001 exists and is captured` | payment-service | PAY-001 in store with `status: "captured"` |
| `payment PAY-002 is already refunded` | payment-service | PAY-002 in store with `status: "refunded"` |
| `order ORD-003 exists and has already shipped` | order-service | ORD-003 in store with `status: "shipped"` |
| `customer has a declined card on file` | payment-service | Payment token in the declined set |

Provider state handlers live in `src/app.ts` for each provider, exposed at `POST /_pact/provider-states`. In production services, this endpoint would be behind an environment variable guard or only enabled in test environments.

---

## CI Pipeline

### Consumer pipeline (`consumer-contracts.yml`)

```
push/PR → install → typecheck → consumer tests → upload pacts artifact
                                                        ↓
                                               publish to broker (if configured)
                                                        ↓
                                             can-i-deploy gate (blocks on failure)
```

### Provider pipeline (`provider-verification.yml`)

Triggered by:
1. Push/PR to the provider repository
2. `repository_dispatch` webhook from the Pact Broker when a consumer publishes a new Pact

```
trigger → install → typecheck → provider verification → can-i-deploy gate
```

### Setting up CI secrets

Add these secrets to your GitHub repository settings:

| Secret | Description |
|---|---|
| `PACT_BROKER_BASE_URL` | URL of your Pact Broker (e.g. `https://your-broker.pactflow.io`) |
| `PACT_BROKER_TOKEN` | Read/write API token |

Without these secrets, the pipelines run in local mode — tests execute against the local Pact files with no broker interaction. This is ideal for development and for contributors without broker access.

### Setting up the webhook

In the Pact Broker UI (`http://localhost:9292`), create a webhook:
- **Event:** Contract content changed
- **URL:** `https://api.github.com/repos/Djones-qa/pact-contract-testing/dispatches`
- **Method:** POST
- **Headers:** `Authorization: token <github_pat>`, `Content-Type: application/json`
- **Body:**
  ```json
  { "event_type": "pact-changed" }
  ```

---

## Running Against PactFlow (Managed Broker)

[PactFlow](https://pactflow.io) offers a hosted Pact Broker with a free tier. To use it:

1. Create an account at pactflow.io
2. Generate a read/write API token
3. Set `PACT_BROKER_BASE_URL=https://<your-workspace>.pactflow.io`
4. Set `PACT_BROKER_TOKEN=<your-token>`

No changes to any test code are required.

---

## Key Concepts

**Consumer-driven contracts** — The consumer defines what it needs from the provider, not the other way around. The provider can't change its API in ways that break existing consumers without that consumer first agreeing to the change.

**Pact file** — A JSON file generated by the consumer tests that records every interaction. It is the contract. It gets published to the broker and pulled by the provider for verification.

**Provider verification** — The provider runs the real app and replays every recorded interaction against it. If the real response doesn't match the recorded expectation, the verification fails.

**`can-i-deploy`** — A CLI command that asks the broker: "Has this version of service X been verified against all the consumer versions that are currently deployed?" If no, it exits non-zero and blocks the deployment.

---

## Tech Stack

| Tool | Purpose |
|---|---|
| [Pact](https://pact.io) | Consumer-driven contract testing framework |
| [TypeScript 5.4](https://www.typescriptlang.org/) | Strict mode types across all services |
| [Jest 29](https://jestjs.io/) | Test runner |
| [Express 4](https://expressjs.com/) | Mock provider HTTP servers |
| [Axios](https://axios-http.com/) | Consumer HTTP clients |
| [Pact Broker](https://docs.pact.io/pact_broker) | Self-hosted contract registry |
| [Docker Compose](https://docs.docker.com/compose/) | Local Pact Broker + PostgreSQL |
| [GitHub Actions](https://docs.github.com/en/actions) | CI with can-i-deploy gates |

---

## License

[MIT](LICENSE)

---

## Author

**Darrius Jones**

- GitHub: [@Djones-qa](https://github.com/Djones-qa)
- LinkedIn: [linkedin.com/in/darrius-jones-28226b350](https://linkedin.com/in/darrius-jones-28226b350)
