import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { request } from "node:http";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { libraryPath, repoRoot, tempHostDir, testeServerPath } from "./helpers.js";

function httpCall(options: {
  path: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        hostname: "127.0.0.1",
        port: 7700,
        path: options.path,
        method: options.method ?? "GET",
        headers: {
          Host: "127.0.0.1:7700",
          ...(options.headers ?? {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(chunk as Buffer));
        res.on("end", () => {
          resolve({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.on("error", reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

async function waitForServer(child: ChildProcess) {
  const started = Date.now();
  while (Date.now() - started < 8000) {
    try {
      const result = await httpCall({ path: "/api/mcp/estado" });
      if (result.status === 200) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("A aplicação de teste não subiu na porta 7700.");
}

describe("servidor da aplicação de teste", () => {
  let child: ChildProcess | undefined;
  let tempDir: string;
  let pidFile: string;

  before(async () => {
    tempDir = tempHostDir();
    pidFile = join(tempDir, "pids");
    const preload = join(repoRoot, "tests", "fixtures", "registrar-processos.cjs");
    child = spawn(process.execPath, [testeServerPath], {
      cwd: repoRoot,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        DS_COMPONENTS_PATH: libraryPath,
        DS_TESTE_PIDS: pidFile,
        NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --require=${JSON.stringify(preload)}`.trim(),
      },
    });
    let stderr = "";
    child.stderr?.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("exit", (code) => {
      if (code && code !== 0 && !stderr.includes("Aplicação de teste")) {
        stderr += `\nexit ${code}`;
      }
    });
    try {
      await waitForServer(child);
    } catch (error) {
      throw new Error(`${(error as Error).message} ${stderr}`.trim());
    }
  });

  after(async () => {
    if (child && child.exitCode === null) {
      child.kill("SIGTERM");
      await new Promise((resolve) => child?.once("exit", resolve));
    }
    if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  });

  it("abre a página e o CSS da biblioteca", async () => {
    const page = await httpCall({ path: "/" });
    assert.equal(page.status, 200);
    assert.match(page.body, /data-brand="ds"/);

    const css = await httpCall({ path: "/ds.css" });
    assert.equal(css.status, 200);
    assert.match(css.body, /@import/);
  });

  it("recusa Host inválido", async () => {
    const result = await httpCall({
      path: "/",
      headers: { Host: "example.com:7700" },
    });
    assert.equal(result.status, 403);
    assert.match(result.body, /Host recusado/);
  });

  it("recusa caminho com ..", async () => {
    const result = await httpCall({ path: "/../package.json" });
    assert.equal(result.status, 400);
    assert.match(result.body, /Caminho inválido/);
  });

  it("recusa ferramenta desconhecida depois de listar o MCP", async () => {
    const ligar = await httpCall({
      path: "/api/mcp/ligar",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(ligar.status, 200);

    const unknown = await httpCall({
      path: "/api/mcp/chamar",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "apagar_tudo", arguments: {} }),
    });
    assert.equal(unknown.status, 400);
    assert.match(unknown.body, /não está na lista do MCP/);

    const real = await httpCall({
      path: "/api/mcp/chamar",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "obter_componente",
        arguments: { nome: "botao" },
      }),
    });
    assert.equal(real.status, 200);
    assert.match(real.body, /"id":"button"/);

    await httpCall({
      path: "/api/mcp/desligar",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
  });

  it("entrega o CSS completo da biblioteca em uma rota própria", async () => {
    const css = await httpCall({ path: "/ds-completo.css" });
    assert.equal(css.status, 200);
    assert.doesNotMatch(css.body, /@import\b/i);
    assert.ok(css.body.includes(".ds-button"));
    assert.ok(css.body.includes('[data-brand="ds"]'));
  });

  it("serve a logo da biblioteca em uma rota fixa", async () => {
    const logo = await httpCall({ path: "/logo.svg" });
    assert.equal(logo.status, 200);
    assert.equal(
      logo.body,
      readFileSync(join(libraryPath, "preview", "logo", "logo-clara.svg"), "utf8"),
    );
    const page = await httpCall({ path: "/" });
    assert.match(page.body, /<img[^>]+src="\/logo\.svg"/);
    assert.match(page.body, /<iframe[^>]*sandbox=""/s);

    const other = await httpCall({ path: "/preview/logo/logo-escura.svg" });
    assert.equal(other.status, 404);
  });

  it("marca o MCP como desligado quando o processo cai e permite ligar de novo", async () => {
    const post = (path: string, body = "{}") =>
      httpCall({
        path,
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
    const state = async () =>
      JSON.parse((await httpCall({ path: "/api/mcp/estado" })).body) as {
        ligado: boolean;
        aviso: string | null;
        ferramentas: string[];
      };

    try {
      assert.equal((await post("/api/mcp/ligar")).status, 200);
      assert.equal((await state()).ligado, true);

      assert.ok(existsSync(pidFile));
      const pids = readFileSync(pidFile, "utf8").trim().split(/\s+/).map(Number);
      const pid = pids[pids.length - 1];
      assert.ok(pid);
      process.kill(pid, "SIGKILL");

      const started = Date.now();
      let current = await state();
      while (current.ligado && Date.now() - started < 5000) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        current = await state();
      }
      assert.equal(current.ligado, false);
      assert.deepEqual(current.ferramentas, []);
      assert.match(current.aviso ?? "", /Ligue o MCP novamente/);

      const call = await post(
        "/api/mcp/chamar",
        JSON.stringify({ name: "listar_temas", arguments: {} }),
      );
      assert.equal(call.status, 409);

      assert.equal((await post("/api/mcp/ligar")).status, 200);
      const restored = await state();
      assert.equal(restored.ligado, true);
      assert.equal(restored.aviso, null);

      const themes = await post(
        "/api/mcp/chamar",
        JSON.stringify({ name: "listar_temas", arguments: {} }),
      );
      assert.equal(themes.status, 200);

      assert.equal((await post("/api/mcp/desligar")).status, 200);
      const stopped = await state();
      assert.equal(stopped.ligado, false);
      assert.equal(stopped.aviso, null);
    } finally {
      await post("/api/mcp/desligar");
    }
  });
});
