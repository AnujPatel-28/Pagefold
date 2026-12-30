import { spawn } from "node:child_process";

const server = spawn(process.execPath, ["server/index.js"], {
  stdio: "inherit",
  env: { ...process.env, PAGEFOLD_DEV: "1" },
});

const vite = spawn("npx", ["vite"], {
  stdio: "inherit",
  env: process.env,
});

function shutdown() {
  server.kill("SIGTERM");
  vite.kill("SIGTERM");
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

server.on("exit", (code) => {
  vite.kill("SIGTERM");
  process.exit(code ?? 0);
});
