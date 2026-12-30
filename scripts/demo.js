import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

async function run(command, args) {
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", cwd: root, shell: false });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(" ")} exited ${code}`));
    });
  });
}

if (!existsSync(join(root, "dist", "index.html"))) {
  await run("npm", ["run", "build"]);
}

const child = spawn(process.execPath, ["server/index.js"], {
  stdio: "inherit",
  cwd: root,
  env: { ...process.env, PAGEFOLD_DEMO_ONLY: "1" },
});

child.on("exit", (code) => process.exit(code ?? 0));
