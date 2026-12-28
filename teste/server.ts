import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { bundleLibraryCss, libraryFile } from "./css.js";

export const TESTE_HOST = "127.0.0.1";
export const TESTE_PORT = 7700;
export const MAX_BODY_BYTES = 32 * 1024;

const ALLOWED_HOSTS = new Set(["127.0.0.1:7700", "localhost:7700"]);
const ALLOWED_ORIGINS = new Set([
  "http://127.0.0.1:7700",
  "http://localhost:7700",
]);

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..");
const pageRoot = join(repoRoot, "teste", "public");
const mcpServerPath = join(repoRoot, "dist", "index.js");
const require = createRequire(import.meta.url);

type Json = Record<string, unknown>;

interface McpSession {
  client: Client;
  transport: StdioClientTransport;
  tools: Array<{
    name: string;
    description?: string;
    inputSchema?: unknown;
  }>;
  libraryVersion: string | null;
}

let session: McpSession | null = null;
let connecting: Promise<McpSession> | null = null;
let unexpectedClose: string | null = null;
const LOST_CONNECTION = "O MCP parou de funcionar. Ligue o MCP novamente para continuar.";

function resolveLibraryRoot(): string {
  const fromEnv = process.env.DS_COMPONENTS_PATH?.trim();
  if (fromEnv) return resolve(fromEnv);
  try {
    const pkg = require.resolve("ds-components/package.json");
    return dirname(pkg);
  } catch {
    throw new Error(
      "Não achei a biblioteca ds-components. Abra o terminal na pasta ds-mcp e rode `npm install` e `npm run build`. Para usar outra cópia, defina DS_COMPONENTS_PATH com o caminho completo da pasta da biblioteca (versão 0.2.0 ou maior, com catalog/) e reinicie a aplicação com `npm run teste`.",
    );
  }
}

function send(
  res: ServerResponse,
  status: number,
  body: string | Buffer,
  type: string,
) {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(body);
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  send(res, status, JSON.stringify(payload), "application/json; charset=utf-8");
}

function hostAllowed(req: IncomingMessage): boolean {
  const host = req.headers.host ?? "";
  return ALLOWED_HOSTS.has(host);
}

function originAllowed(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  return ALLOWED_ORIGINS.has(origin);
}

function readBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolveBody, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Corpo grande demais."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolveBody(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function safeFile(root: string, requestPath: string): string | null {
  let decoded = requestPath;
  try {
    decoded = decodeURIComponent(requestPath);
  } catch {
    return null;
  }
  if (decoded.includes("\0") || decoded.includes("..")) return null;
  const resolved = resolve(root, `.${decoded}`);
  if (resolved !== root && !resolved.startsWith(root + sep)) return null;
  return resolved;
}

function contentType(file: string): string {
  const ext = extname(file);
  if (ext === ".html") return "text/html; charset=utf-8";
  if (ext === ".js") return "text/javascript; charset=utf-8";
  if (ext === ".css") return "text/css; charset=utf-8";
  return "application/octet-stream";
}

function servePage(res: ServerResponse, pathname: string) {
  const relative = pathname === "/" ? "/index.html" : pathname;
  const file = safeFile(pageRoot, relative);
  if (!file) {
    sendJson(res, 400, { erro: "Caminho inválido." });
    return;
  }
  const ext = extname(file);
  if (![".html", ".js", ".css"].includes(ext)) {
    sendJson(res, 404, { erro: "Arquivo não encontrado." });
    return;
  }
  if (!existsSync(file) || !statSync(file).isFile()) {
    sendJson(res, 404, { erro: "Arquivo não encontrado." });
    return;
  }
  send(res, 200, readFileSync(file), contentType(file));
}

function serveLibraryCss(res: ServerResponse, pathname: string) {
  const root = resolveLibraryRoot();
  const file = safeFile(root, pathname);
  if (!file) {
    sendJson(res, 400, { erro: "Caminho inválido." });
    return;
  }
  if (extname(file) !== ".css") {
    sendJson(res, 404, { erro: "Arquivo não encontrado." });
    return;
  }
  if (!existsSync(file) || !statSync(file).isFile()) {
    sendJson(res, 404, { erro: "Arquivo não encontrado." });
    return;
  }
  send(res, 200, readFileSync(file), "text/css; charset=utf-8");
}

function envRecord(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === "string") env[key] = value;
  }
  return env;
}

function connectMcp(): Promise<McpSession> {
  if (session) return Promise.resolve(session);
  if (connecting) return connecting;
  connecting = openMcp().finally(() => {
    connecting = null;
  });
  return connecting;
}

async function openMcp(): Promise<McpSession> {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [mcpServerPath],
    cwd: repoRoot,
    env: envRecord(),
    stderr: "pipe",
  });
  const client = new Client({ name: "ds-mcp-teste", version: "0.2.0" });
  let closed = false;
  let diagnostics = "";
  transport.stderr?.on("data", (chunk: Buffer | string) => {
    const text = String(chunk);
    diagnostics = (diagnostics + text).slice(-8192);
    process.stderr.write(text);
  });
  client.onclose = () => {
    closed = true;
    if (session?.client === client) {
      session = null;
      unexpectedClose = LOST_CONNECTION;
    }
  };
  try {
    await client.connect(transport);
    const listed = await client.listTools();
    const version = client.getServerVersion()?.version ?? null;
    if (closed) throw new Error("O MCP encerrou durante a inicialização.");
    session = {
      client,
      transport,
      tools: listed.tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
      })),
      libraryVersion: version,
    };
    unexpectedClose = null;
    return session;
  } catch (error) {
    await client.close().catch(() => {});
    await transport.close().catch(() => {});
    if (diagnostics.trim()) {
      throw new Error(diagnostics.trim());
    }
    throw error;
  }
}

async function disconnectMcp() {
  if (connecting) await connecting.catch(() => {});
  const current = session;
  session = null;
  unexpectedClose = null;
  if (!current) return;
  try {
    await current.client.close();
  } catch {
    // O processo já pode ter saído.
  }
  try {
    await current.transport.close();
  } catch {
    // O transporte já pode estar fechado.
  }
}

async function handleApi(
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
) {
  if (pathname === "/api/mcp/estado" && req.method === "GET") {
    sendJson(res, 200, {
      ligado: Boolean(session),
      libraryVersion: session?.libraryVersion ?? null,
      ferramentas: session?.tools.map((tool) => tool.name) ?? [],
      detalhesFerramentas: session?.tools ?? [],
      aviso: unexpectedClose,
    });
    return;
  }

  if (pathname === "/api/mcp/ligar" && req.method === "POST") {
    try {
      await readBody(req);
      const current = await connectMcp();
      sendJson(res, 200, {
        ligado: true,
        libraryVersion: current.libraryVersion,
        ferramentas: current.tools,
      });
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (status === 413) {
        sendJson(res, 413, { erro: "Corpo grande demais." });
        return;
      }
      const message = error instanceof Error ? error.message : String(error);
      sendJson(res, 500, { erro: `Não liguei o MCP: ${message}` });
    }
    return;
  }

  if (pathname === "/api/mcp/desligar" && req.method === "POST") {
    await readBody(req).catch(() => Buffer.alloc(0));
    await disconnectMcp();
    sendJson(res, 200, { ligado: false, libraryVersion: null, ferramentas: [] });
    return;
  }

  if (pathname === "/api/mcp/ferramentas" && req.method === "GET") {
    const current = session;
    if (!current) {
      sendJson(res, 409, { erro: unexpectedClose ?? "O MCP está desligado." });
      return;
    }
    const listed = await current.client.listTools();
    current.tools = listed.tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
    }));
    sendJson(res, 200, { ferramentas: current.tools });
    return;
  }

  if (pathname === "/api/mcp/chamar" && req.method === "POST") {
    if (!session) {
      sendJson(res, 409, { erro: "O MCP está desligado." });
      return;
    }
    let parsed: Json;
    try {
      parsed = JSON.parse((await readBody(req)).toString("utf8") || "{}") as Json;
    } catch (error) {
      const status = (error as { status?: number }).status ?? 400;
      sendJson(res, status, {
        erro: status === 413 ? "Corpo grande demais." : "JSON inválido.",
      });
      return;
    }
    const current = session;
    if (!current) {
      sendJson(res, 409, { erro: unexpectedClose ?? "O MCP está desligado." });
      return;
    }
    const name = typeof parsed?.name === "string" ? parsed.name : "";
    const listed = new Set(current.tools.map((tool) => tool.name));
    if (!listed.has(name)) {
      sendJson(res, 400, {
        erro: `A ferramenta "${name}" não está na lista do MCP.`,
      });
      return;
    }
    const args =
      parsed.arguments && typeof parsed.arguments === "object"
        ? (parsed.arguments as Json)
        : {};
    const started = Date.now();
    try {
      const result = await current.client.callTool({ name, arguments: args });
      sendJson(res, 200, {
        tempoMs: Date.now() - started,
        resultado: result,
      });
    } catch (error) {
      const lost = session !== current;
      const message = lost
        ? (unexpectedClose ?? "O MCP está desligado.")
        : error instanceof Error
          ? error.message
          : String(error);
      sendJson(res, lost ? 409 : 500, {
        tempoMs: Date.now() - started,
        erro: message,
      });
    }
    return;
  }

  sendJson(res, 404, { erro: "Rota não encontrada." });
}

export function createTesteServer() {
  return createServer(async (req, res) => {
    try {
      if (!hostAllowed(req)) {
        sendJson(res, 403, { erro: "Host recusado. Use 127.0.0.1:7700 ou localhost:7700." });
        return;
      }
      if (!originAllowed(req)) {
        sendJson(res, 403, { erro: "Origin recusado." });
        return;
      }

      const rawUrl = req.url ?? "/";
      let rawPath = rawUrl.split("?")[0] ?? "/";
      try {
        rawPath = decodeURIComponent(rawPath);
      } catch {
        sendJson(res, 400, { erro: "Caminho inválido." });
        return;
      }
      if (rawPath.includes("..") || rawPath.includes("\0")) {
        sendJson(res, 400, { erro: "Caminho inválido." });
        return;
      }

      const url = new URL(req.url ?? "/", "http://127.0.0.1:7700");
      const pathname = url.pathname;

      if (pathname.startsWith("/api/")) {
        await handleApi(req, res, pathname);
        return;
      }

      if (req.method !== "GET" && req.method !== "HEAD") {
        sendJson(res, 405, { erro: "Método não permitido." });
        return;
      }

      if (pathname === "/ds-completo.css") {
        send(res, 200, bundleLibraryCss(resolveLibraryRoot()), "text/css; charset=utf-8");
        return;
      }

      if (pathname === "/logo.svg") {
        let root = resolveLibraryRoot();
        let logo = join(root, "preview", "logo", "logo-clara.svg");
        // O pacote publicado da biblioteca não inclui a pasta preview.
        if (!existsSync(logo)) {
          root = dirname(require.resolve("ds-components/package.json"));
          logo = join(root, "preview", "logo", "logo-clara.svg");
        }
        send(res, 200, readFileSync(libraryFile(root, logo)), "image/svg+xml");
        return;
      }

      if (pathname === "/ds.css" || pathname.startsWith("/src/")) {
        serveLibraryCss(res, pathname);
        return;
      }

      servePage(res, pathname);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      sendJson(res, 500, { erro: message });
    }
  });
}

export async function startTesteServer(): Promise<ReturnType<typeof createTesteServer>> {
  const server = createTesteServer();
  await new Promise<void>((resolveListen, reject) => {
    server.once("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") {
        reject(
          new Error(
            "A porta 7700 já está ocupada. A aplicação de teste não troca de porta.",
          ),
        );
        return;
      }
      reject(error);
    });
    server.listen(TESTE_PORT, TESTE_HOST, () => resolveListen());
  });
  return server;
}

async function shutdown(server: ReturnType<typeof createTesteServer>) {
  await disconnectMcp();
  await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
}

async function main() {
  try {
    const server = await startTesteServer();
    console.error(`Aplicação de teste em http://127.0.0.1:${TESTE_PORT}`);
    const stop = async () => {
      await shutdown(server);
      process.exit(0);
    };
    process.on("SIGINT", () => {
      void stop();
    });
    process.on("SIGTERM", () => {
      void stop();
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    process.exit(1);
  }
}

const entry = process.argv[1] ? resolve(process.argv[1]) : "";
if (entry === fileURLToPath(import.meta.url)) {
  await main();
}
