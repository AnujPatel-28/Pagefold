import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export function loadConfig(env = process.env) {
  const dataDir = env.PAGEFOLD_DATA_DIR || join(root, "data");
  mkdirSync(dataDir, { recursive: true });
  return {
    root,
    dataDir,
    dbPath: env.PAGEFOLD_DB_PATH || join(dataDir, "pagefold.sqlite"),
    host: env.HOST || "0.0.0.0",
    port: Number(env.PORT || 8080),
    demoOnly: env.PAGEFOLD_DEMO_ONLY === "1",
    ownerSecret: env.PAGEFOLD_OWNER_SECRET || "",
    grokBin: env.PAGEFOLD_GROK_BIN || "grok",
    grokTimeoutMs: Number(env.PAGEFOLD_GROK_TIMEOUT_MS || 180000),
    boxGateway: env.PAGEFOLD_BOX_GATEWAY || "",
    boxInbox: env.PAGEFOLD_BOX_INBOX || "Pagefold/Inbox",
    boxApproved: env.PAGEFOLD_BOX_APPROVED || "Pagefold/Approved",
    sessionTtlMs: 1000 * 60 * 60 * 12,
  };
}
