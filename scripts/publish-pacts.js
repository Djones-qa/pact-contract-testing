#!/usr/bin/env node
/**
 * Publish generated Pact files to the Pact Broker.
 *
 * Usage:
 *   node scripts/publish-pacts.js
 *
 * Environment variables:
 *   PACT_BROKER_BASE_URL  — defaults to http://localhost:9292
 *   PACT_BROKER_TOKEN     — optional bearer token for auth
 *   PACT_CONSUMER_VERSION — defaults to git short SHA or "local"
 *   PACT_BRANCH           — defaults to current git branch or "local"
 */

"use strict";

const { Publisher } = require("@pact-foundation/pact");
const path = require("path");
const { execSync } = require("child_process");

function getGitSha() {
  try {
    return execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "local";
  }
}

function getGitBranch() {
  try {
    return execSync("git rev-parse --abbrev-ref HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "local";
  }
}

const brokerUrl = process.env.PACT_BROKER_BASE_URL ?? "http://localhost:9292";
const consumerVersion = process.env.PACT_CONSUMER_VERSION ?? getGitSha();
const branch = process.env.PACT_BRANCH ?? getGitBranch();
const token = process.env.PACT_BROKER_TOKEN;

const pactDir = path.resolve(__dirname, "../pacts");

console.log(`\n📦 Publishing Pacts to ${brokerUrl}`);
console.log(`   Consumer version : ${consumerVersion}`);
console.log(`   Branch           : ${branch}`);
console.log(`   Pact directory   : ${pactDir}\n`);

const publisherOptions = {
  pactFilesOrDirs: [pactDir],
  pactBroker: brokerUrl,
  consumerVersion,
  branch,
  ...(token !== undefined ? { pactBrokerToken: token } : {}),
};

const publisher = new Publisher(publisherOptions);

publisher
  .publishPacts()
  .then(() => {
    console.log("✅ Pacts published successfully\n");
  })
  .catch((err) => {
    console.error("❌ Failed to publish pacts:", err.message);
    process.exit(1);
  });
