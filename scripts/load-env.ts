import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT_DIR = process.cwd();

function parseEnvContent(content: string): Record<string, string> {
  const parsed: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith("#")) {
      continue;
    }
    const separatorIndex = line.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }
    const key = line.slice(0, separatorIndex).trim();
    let value = line.slice(separatorIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    parsed[key] = value;
  }
  return parsed;
}

/**
 * Loads root `.env` (or falls back to `.env.example`) into `process.env`
 * without overriding variables already set in the host shell.
 */
export function loadRootEnv(): void {
  const envPath = path.resolve(ROOT_DIR, ".env");
  const examplePath = path.resolve(ROOT_DIR, ".env.example");

  let targetPath: string | null = null;
  if (fs.existsSync(envPath)) {
    targetPath = envPath;
  } else if (fs.existsSync(examplePath)) {
    targetPath = examplePath;
    console.warn(
      "[env] Fichier .env introuvable — chargement des valeurs par défaut depuis .env.example."
    );
  }

  if (!targetPath) {
    return;
  }

  const values = parseEnvContent(fs.readFileSync(targetPath, "utf-8"));
  for (const [key, value] of Object.entries(values)) {
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export function runCommand(
  command: string,
  args: string[],
  options: { silent?: boolean } = {}
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: ROOT_DIR,
      env: process.env,
      stdio: options.silent ? "pipe" : "inherit",
      shell: process.platform === "win32"
    });

    child.on("error", (error) => {
      reject(error);
    });

    child.on("exit", (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(
        new Error(
          `Command "${command} ${args.join(" ")}" failed with ${
            signal ? `signal ${signal}` : `exit code ${String(code)}`
          }`
        )
      );
    });
  });
}
