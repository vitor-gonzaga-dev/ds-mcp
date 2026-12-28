import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { repoRoot, startServer, tempHostDir } from "./helpers.js";

const fixture = join(repoRoot, "tests", "fixtures", "v0.1.0");

describe("biblioteca sem catálogo", () => {
  it("recusa a v0.1.0 e cita a versão mínima 0.2.0", async () => {
    const result = await startServer({
      cwd: tempHostDir(),
      env: { DS_COMPONENTS_PATH: fixture },
    });
    assert.equal(result.code, 1);
    assert.match(result.stderr, /0\.1\.0/);
    assert.match(result.stderr, /0\.2\.0/);
    assert.equal(result.stdout, "");
  });
});

describe("biblioteca não encontrada", () => {
  it("explica como corrigir um DS_COMPONENTS_PATH inexistente", async () => {
    const cwd = tempHostDir();
    try {
      const missing = join(cwd, "biblioteca-ausente");
      const result = await startServer({ cwd, env: { DS_COMPONENTS_PATH: missing } });
      assert.equal(result.code, 1);
      assert.ok(result.stderr.includes(missing));
      assert.match(result.stderr, /DS_COMPONENTS_PATH/);
      assert.match(result.stderr, /npm install/);
      assert.match(result.stderr, /npm run build/);
      assert.equal(result.stdout, "");
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("explica como instalar a biblioteca quando ela está ausente", () => {
    const temp = tempHostDir();
    try {
      const project = join(temp, "ds-mcp");
      cpSync(join(repoRoot, "dist"), join(project, "dist"), { recursive: true });
      writeFileSync(join(project, "package.json"), '{"type":"module"}');
      const env = { ...process.env };
      delete env.DS_COMPONENTS_PATH;
      const moduleUrl = pathToFileURL(join(project, "dist", "catalog.js")).href;
      const result = spawnSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `const { loadCatalog } = await import(${JSON.stringify(moduleUrl)});
           try { loadCatalog(); } catch (error) { console.error(error.message); process.exitCode = 1; }`,
        ],
        { cwd: temp, env, encoding: "utf8" },
      );
      assert.equal(result.status, 1);
      assert.match(result.stderr, /Não achei a biblioteca ds-components/);
      assert.match(result.stderr, /npm install/);
      assert.match(result.stderr, /npm run build/);
      assert.match(result.stderr, /DS_COMPONENTS_PATH/);
      assert.equal(result.stdout, "");
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });
});
