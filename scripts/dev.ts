import { spawn } from "node:child_process";
import { loadRootEnv } from "./load-env.js";

loadRootEnv();

const filterArg = process.platform === "win32" ? '"./apps/*"' : "./apps/*";
const child = spawn("pnpm", ["--filter", filterArg, "--parallel", "--stream", "dev"], {
  cwd: process.cwd(),
  env: process.env,
  stdio: "inherit",
  shell: process.platform === "win32"
});

const forwardSignal = (signal: NodeJS.Signals) => {
  if (!child.killed) {
    child.kill(signal);
  }
};

process.on("SIGINT", () => forwardSignal("SIGINT"));
process.on("SIGTERM", () => forwardSignal("SIGTERM"));

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
