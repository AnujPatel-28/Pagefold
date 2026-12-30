import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildGrokArgs, invokeGrok, parseGrokStdout } from "../server/grok.js";

const mockGrok = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "mock-grok.js");
chmodSync(mockGrok, 0o755);

test("buildGrokArgs never uses a shell string and keeps the prompt in a file", () => {
  const args = buildGrokArgs({
    promptFile: "/tmp/prompt.txt",
    cwd: "/tmp/work",
    schema: { type: "object" },
  });
  assert.equal(args.includes("--prompt-file"), true);
  assert.equal(args.includes("/tmp/prompt.txt"), true);
  assert.equal(args.includes("-p"), false);
  assert.equal(args.some((arg) => arg.includes(";") || arg.includes("&&")), false);
  assert.equal(args.includes("--always-approve"), false);
});

test("parseGrokStdout reads structuredOutput from CLI JSON", () => {
  const payload = parseGrokStdout(
    JSON.stringify({
      text: "{}",
      structuredOutput: { status: "final", html: "<html></html>" },
    }),
  );
  assert.equal(payload.status, "final");
});

test("invokeGrok runs the mock CLI without shell injection", async () => {
  const result = await invokeGrok({
    bin: mockGrok,
    prompt: "BRIEF:\nA quiet studio site.",
    schema: { type: "object" },
    timeoutMs: 10000,
  });
  assert.match(result.html, /Mock prototype/);
  assert.equal(result.decisions[0].briefQuote, "quiet studio");
});
