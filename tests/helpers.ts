import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { resolveLibraryRoot } from "../src/catalog.js";

export const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const serverPath = join(repoRoot, "dist", "index.js");
export const testeServerPath = join(repoRoot, "dist-teste", "server.js");
export const libraryPath = resolveLibraryRoot().root;

export function tempHostDir(): string {
  return mkdtempSync(join(tmpdir(), "ds-mcp-host-"));
}

export function startServer(options: {
  cwd: string;
  env?: NodeJS.ProcessEnv;
}): Promise<{ code: number | null; stderr: string; stdout: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [serverPath], {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stderr = "";
    let stdout = "";
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.on("error", reject);
    child.on("exit", (code) => resolve({ code, stderr, stdout }));
    setTimeout(() => {
      if (child.exitCode === null) child.kill();
    }, 1500);
  });
}
