#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { DEFAULT_VOUCH_URL, createVouchClient } from "./index.js";
import { createVouchMcpServer } from "./mcp.js";

const { VOUCH_BASE_URL, HEDERA_ACCOUNT_ID, HEDERA_PRIVATE_KEY } = process.env;

const client = createVouchClient({
  baseUrl: VOUCH_BASE_URL ?? DEFAULT_VOUCH_URL,
  accountId: HEDERA_ACCOUNT_ID,
  privateKey: HEDERA_PRIVATE_KEY,
});

await createVouchMcpServer(client).connect(new StdioServerTransport());
