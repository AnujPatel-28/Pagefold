import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DISALLOWED_TOOLS = [
  "run_terminal_cmd",
  "read_file",
  "search_replace",
  "grep",
  "list_dir",
  "web_search",
  "web_fetch",
  "Agent",
].join(",");

export const GENERATE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["status", "title", "html", "decisions", "steps"],
  properties: {
    status: { type: "string", enum: ["final"] },
    title: { type: "string" },
    html: { type: "string" },
    steps: { type: "array", items: { type: "string" } },
    decisions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["decision", "briefQuote"],
        properties: {
          decision: { type: "string" },
          briefQuote: { type: "string" },
        },
      },
    },
  },
};

export const REVISE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["status", "title", "html", "decisions", "steps", "comments"],
  properties: {
    ...GENERATE_SCHEMA.properties,
    comments: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["comment", "status", "note"],
        properties: {
          comment: { type: "string" },
          status: { type: "string", enum: ["addressed", "needs_clarification"] },
          note: { type: "string" },
        },
      },
    },
  },
};

export function buildGrokArgs({ promptFile, cwd, schema }) {
  const args = [
    "--no-auto-update",
    "--prompt-file",
    promptFile,
    "--output-format",
    "json",
    "--cwd",
    cwd,
    "--max-turns",
    "2",
    "--disallowed-tools",
    DISALLOWED_TOOLS,
    "--disable-web-search",
    "--no-memory",
    "--no-subagents",
    "--permission-mode",
    "default",
  ];
  if (schema) {
    args.push("--json-schema", JSON.stringify(schema));
  }
  return args;
}

export function parseGrokStdout(stdout) {
  const trimmed = String(stdout || "").trim();
  if (!trimmed) {
    throw new Error("Grok returned empty output");
  }
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    const lastLine = trimmed.split("\n").filter(Boolean).at(-1);
    parsed = JSON.parse(lastLine);
  }
  if (parsed?.type === "error") {
    throw new Error(parsed.message || "Grok CLI error");
  }
  if (parsed?.structuredOutput && typeof parsed.structuredOutput === "object") {
    return parsed.structuredOutput;
  }
  const text = parsed?.text ?? parsed?.result ?? "";
  return extractJsonObject(text);
}

export function extractJsonObject(text) {
  const raw = String(text || "").trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Grok did not return JSON");
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

function runProcess(bin, args, { cwd, timeoutMs, env }) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      cwd,
      env,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`Grok timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

export async function invokeGrok({
  bin,
  prompt,
  schema,
  timeoutMs,
  env = process.env,
}) {
  const workDir = mkdtempSync(join(tmpdir(), "pagefold-grok-"));
  const promptFile = join(workDir, "prompt.txt");
  writeFileSync(promptFile, prompt, "utf8");
  const childEnv = { ...env };
  delete childEnv.XAI_API_KEY_FROM_CALLER;

  try {
    let args = buildGrokArgs({ promptFile, cwd: workDir, schema });
    let result = await runProcess(bin, args, { cwd: workDir, timeoutMs, env: childEnv });
    const unknownSchema =
      result.code !== 0 &&
      /unknown (option|flag)|json-schema/i.test(`${result.stderr}\n${result.stdout}`);
    if (unknownSchema && schema) {
      args = buildGrokArgs({ promptFile, cwd: workDir, schema: null });
      result = await runProcess(bin, args, { cwd: workDir, timeoutMs, env: childEnv });
    }
    if (!result.stdout.trim() && result.code !== 0) {
      const hint = /login|auth|unauthor/i.test(result.stderr)
        ? " Sign in on the Sprite with `grok login --device-auth`."
        : "";
      throw new Error(`Grok CLI failed (${result.code}).${hint} ${result.stderr.trim()}`.trim());
    }
    return parseGrokStdout(result.stdout);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

export async function grokAvailable(bin) {
  try {
    const result = await runProcess(bin, ["version"], {
      cwd: tmpdir(),
      timeoutMs: 8000,
      env: process.env,
    });
    return result.code === 0;
  } catch {
    return false;
  }
}
