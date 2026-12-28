import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { repoRoot, serverPath, tempHostDir } from "./helpers.js";

const withFoundations = join(repoRoot, "tests", "fixtures", "library-com-fundacao");
const withoutFoundations = join(repoRoot, "tests", "fixtures", "library-sem-fundacao");

async function withClient(
  library: string,
  run: (client: Client) => Promise<void>,
) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverPath],
    cwd: tempHostDir(),
    env: {
      ...process.env,
      DS_COMPONENTS_PATH: library,
    },
  });
  const client = new Client({ name: "ds-mcp-fundacao", version: "0.0.0" });
  await client.connect(transport);
  try {
    await run(client);
  } finally {
    await client.close();
  }
}

function payloadOf(result: {
  structuredContent?: unknown;
  content?: Array<{ type: string; text?: string }>;
}) {
  if (result.structuredContent && typeof result.structuredContent === "object") {
    return result.structuredContent as Record<string, unknown>;
  }
  const text = result.content?.find((item) => item.type === "text")?.text ?? "{}";
  return JSON.parse(text) as Record<string, unknown>;
}

describe("obter_fundacao", () => {
  it("sem a pasta devolve erro e o servidor continua no ar", async () => {
    await withClient(withoutFoundations, async (client) => {
      const missing = await client.callTool({ name: "obter_fundacao", arguments: {} });
      assert.equal(missing.isError, true);
      assert.match(String(payloadOf(missing).erro ?? ""), /catalog\/foundations/);

      const listed = payloadOf(
        await client.callTool({ name: "listar_componentes", arguments: {} }),
      );
      assert.equal(listed.libraryVersion, "0.2.0");
    });
  });

  it("lista assuntos e lê tokens do CSS, não do JSON", async () => {
    await withClient(withFoundations, async (client) => {
      const listed = payloadOf(await client.callTool({ name: "obter_fundacao", arguments: {} }));
      const assuntos = listed.assuntos as Array<{ id: string }>;
      assert.deepEqual(
        assuntos.map((item) => item.id).sort(),
        ["cores", "tipografia"],
      );

      const cores = payloadOf(
        await client.callTool({
          name: "obter_fundacao",
          arguments: { assunto: "cor" },
        }),
      );
      assert.equal(cores.id, "cores");
      assert.equal(cores.marca, "fallback");
      const groups = cores.tokenGroups as Array<{
        tokens: Array<{ name: string; declared: string; resolved: string }>;
      }>;
      const primary = groups[0]?.tokens.find((item) => item.name === "--ds-color-primary");
      const link = groups[0]?.tokens.find((item) => item.name === "--ds-color-link");
      assert.equal(primary?.declared, "#111111");
      assert.equal(primary?.resolved, "#111111");
      assert.equal(link?.declared, "var(--ds-color-primary)");
      assert.equal(link?.resolved, "#111111");
      assert.equal(JSON.stringify(cores).includes("#ffffff"), false);

      const nubank = payloadOf(
        await client.callTool({
          name: "obter_fundacao",
          arguments: { assunto: "cores", marca: "nubank" },
        }),
      );
      const nubankPrimary = (
        nubank.tokenGroups as Array<{
          tokens: Array<{ name: string; resolved: string }>;
        }>
      )[0]?.tokens.find((item) => item.name === "--ds-color-primary");
      assert.equal(nubank.marca, "nubank");
      assert.equal(nubankPrimary?.resolved, "#8d0de3");
    });
  });

  it("assunto ou marca inexistente devolve opções", async () => {
    await withClient(withFoundations, async (client) => {
      const assunto = await client.callTool({
        name: "obter_fundacao",
        arguments: { assunto: "xyz123" },
      });
      assert.equal(assunto.isError, true);
      const assuntoPayload = payloadOf(assunto);
      assert.ok(Array.isArray(assuntoPayload.opcoes));
      assert.ok((assuntoPayload.opcoes as string[]).includes("cores"));

      const marca = await client.callTool({
        name: "obter_fundacao",
        arguments: { assunto: "cores", marca: "inexistente" },
      });
      assert.equal(marca.isError, true);
      const marcaPayload = payloadOf(marca);
      assert.ok((marcaPayload.opcoes as string[]).includes("fallback"));
      assert.ok((marcaPayload.opcoes as string[]).includes("nubank"));
    });
  });
});
