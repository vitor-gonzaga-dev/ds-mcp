import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { libraryPath, repoRoot, serverPath, tempHostDir } from "./helpers.js";

const fixture = join(repoRoot, "tests", "fixtures", "library-piloto");

async function withClient(
  run: (client: Client) => Promise<void>,
  env: NodeJS.ProcessEnv = {},
) {
  const cwd = tempHostDir();
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverPath],
    cwd,
    env: {
      ...process.env,
      DS_COMPONENTS_PATH: fixture,
      ...env,
    },
  });
  const client = new Client({ name: "ds-mcp-test", version: "0.0.0" });
  await client.connect(transport);
  try {
    await run(client);
  } finally {
    await client.close();
  }
}

function payloadOf(result: { structuredContent?: unknown; content?: Array<{ type: string; text?: string }> }) {
  if (result.structuredContent && typeof result.structuredContent === "object") {
    return result.structuredContent as Record<string, unknown>;
  }
  const text = result.content?.find((item) => item.type === "text")?.text ?? "{}";
  return JSON.parse(text) as Record<string, unknown>;
}

describe("MCP com catálogo fixo", () => {
  it("sobe fora de ds-mcp e responde às tools", async () => {
    await withClient(async (client) => {
      const tools = await client.listTools();
      assert.ok(tools.tools.some((tool) => tool.name === "obter_fundacao"));

      const listed = payloadOf(await client.callTool({ name: "listar_componentes", arguments: {} }));
      assert.equal(listed.libraryVersion, "0.2.0");
      assert.equal(listed.catalogOrigin, "env");
      assert.ok(Array.isArray(listed.items));

      const button = payloadOf(
        await client.callTool({ name: "obter_componente", arguments: { nome: "botao" } }),
      );
      assert.equal(button.id, "button");
      assert.equal(button.resolvidoPor, "nome");

      const themes = payloadOf(await client.callTool({ name: "listar_temas", arguments: {} }));
      assert.ok(themes.fallback);
      assert.ok(Array.isArray(themes.brands));

      const suggested = payloadOf(
        await client.callTool({ name: "sugerir_componente", arguments: { consulta: "janela" } }),
      );
      assert.equal((suggested.items as Array<{ id: string }>)[0]?.id, "modal");

      const foundation = await client.callTool({ name: "obter_fundacao", arguments: {} });
      const foundationPayload = payloadOf(foundation);
      if (foundation.isError) {
        assert.match(String(foundationPayload.erro ?? ""), /catalog\/foundations/);
      } else {
        assert.ok(Array.isArray(foundationPayload.assuntos));
      }
    });
  });

  it("tipografia e cor apontam para obter_fundacao", async () => {
    await withClient(async (client) => {
      for (const consulta of ["tipografia", "cor"]) {
        const obtained = await client.callTool({
          name: "obter_componente",
          arguments: { nome: consulta },
        });
        assert.equal(obtained.isError, true);
        const obtainedPayload = payloadOf(obtained);
        assert.equal(obtainedPayload.tool, "obter_fundacao");
        assert.equal(obtainedPayload.id, undefined);

        const suggested = await client.callTool({
          name: "sugerir_componente",
          arguments: { consulta },
        });
        assert.equal(suggested.isError, true);
        const suggestedPayload = payloadOf(suggested);
        assert.equal(suggestedPayload.tool, "obter_fundacao");
      }
    });
  });

  it("select abre a parte certa com HTML limpo", async () => {
    await withClient(async (client) => {
      const result = payloadOf(
        await client.callTool({ name: "obter_componente", arguments: { nome: "select" } }),
      );
      assert.equal(result.id, "input");
      assert.equal(result.parte, "select");
      assert.equal(result.resolvidoPor, "parte");
      const examples = result.examples as Array<{ id: string; html: string }>;
      assert.equal(examples[0]?.id, "select");
      assert.match(examples[0]?.html ?? "", /ds-select/);
      assert.equal((examples[0]?.html ?? "").includes("field-stack"), false);
      const parts = result.parts as Array<{ id: string; html?: string }>;
      const selectPart = parts.find((part) => part.id === "select");
      assert.equal(selectPart?.html, examples[0]?.html);
    });
  });

  it("o HTML de botao não traz button-row", async () => {
    await withClient(async (client) => {
      const result = payloadOf(
        await client.callTool({ name: "obter_componente", arguments: { nome: "botao" } }),
      );
      const examples = result.examples as Array<{ html: string }>;
      assert.equal(examples.some((item) => item.html.includes("button-row")), false);
      assert.match(examples[0]?.html ?? "", /ds-button/);
    });
  });

  it("casos de sugestão que cabem no piloto", async () => {
    await withClient(async (client) => {
      const cases: Array<[string, string | null]> = [
        ["botao", "button"],
        ["Botão", "button"],
        ["janela", "modal"],
        ["modau", "modal"],
        ["botaum", "button"],
        ["selct", "input"],
        ["potao", "button"],
        ["zelect", "input"],
        ["btn", "button"],
        ["xyz123", null],
      ];
      for (const [consulta, expected] of cases) {
        const result = payloadOf(
          await client.callTool({ name: "sugerir_componente", arguments: { consulta } }),
        );
        const first = (result.items as Array<{ id: string }>)[0]?.id ?? null;
        assert.equal(first, expected, consulta);
      }

      const empty = await client.callTool({
        name: "sugerir_componente",
        arguments: { consulta: "   " },
      });
      assert.equal(empty.isError, true);
    });
  });

  it("obter_componente recusa nome absurdo e texto vazio", async () => {
    await withClient(async (client) => {
      const missing = await client.callTool({
        name: "obter_componente",
        arguments: { nome: "xyz123" },
      });
      assert.equal(missing.isError, true);
      const missingPayload = payloadOf(missing);
      assert.equal(missingPayload.id, undefined);

      const empty = await client.callTool({
        name: "obter_componente",
        arguments: { nome: "" },
      });
      assert.equal(empty.isError, true);
    });
  });

  it("frameworkNotes em modal e o HTML do catálogo permanece igual", async () => {
    const catalogModal = JSON.parse(
      readFileSync(join(fixture, "catalog", "components", "modal.json"), "utf8"),
    ) as { examples: Array<{ id: string; html: string }> };

    await withClient(async (client) => {
      const result = payloadOf(
        await client.callTool({ name: "obter_componente", arguments: { nome: "modal" } }),
      );
      const notes = result.frameworkNotes as { react: string; todos: string };
      assert.ok(notes?.react);
      assert.ok(notes?.todos);
      assert.match(notes.react, /command/);
      assert.match(notes.react, /commandfor/);
      assert.match(notes.react, /show-modal/);

      const examples = result.examples as Array<{ id: string; html: string }>;
      for (const catalogExample of catalogModal.examples) {
        const returned = examples.find((item) => item.id === catalogExample.id);
        assert.equal(returned?.html, catalogExample.html, catalogExample.id);
      }
    });
  });

  it("obter_fundacao com exemplos traz frameworkNotes", async () => {
    const foundationFixture = join(repoRoot, "tests", "fixtures", "library-com-fundacao");
    await withClient(
      async (client) => {
        const result = payloadOf(
          await client.callTool({
            name: "obter_fundacao",
            arguments: { assunto: "tipografia" },
          }),
        );
        assert.ok((result.examples as unknown[]).length > 0);
        const notes = result.frameworkNotes as { react: string; todos: string };
        assert.ok(notes?.react);
        assert.match(notes.react, /commandfor/);
      },
      { DS_COMPONENTS_PATH: foundationFixture },
    );
  });

  it("textarea resolve a parte de input", async () => {
    await withClient(async (client) => {
      const result = payloadOf(
        await client.callTool({ name: "obter_componente", arguments: { nome: "textarea" } }),
      );
      assert.equal(result.id, "input");
      assert.equal(result.parte, "textarea");
    });
  });

  it("categoria desconhecida não inventa lista", async () => {
    await withClient(async (client) => {
      const result = await client.callTool({
        name: "listar_componentes",
        arguments: { categoria: "inexistente" },
      });
      assert.equal(result.isError, true);
    });
  });

  it("lê a versão 0.2.1 da biblioteca resolvida", () => {
    const pkg = JSON.parse(readFileSync(join(libraryPath, "package.json"), "utf8")) as {
      version: string;
    };
    assert.equal(pkg.version, "0.2.1");
  });
});

describe("MCP com o catálogo real", () => {
  it("lista e devolve todos os componentes registrados", async () => {
    await withClient(
      async (client) => {
        const listed = payloadOf(
          await client.callTool({ name: "listar_componentes", arguments: {} }),
        );
        const pkg = JSON.parse(readFileSync(join(libraryPath, "package.json"), "utf8")) as {
          version: string;
        };
        assert.equal(listed.libraryVersion, pkg.version);
        assert.equal(listed.catalogOrigin, "env");
        assert.ok(Array.isArray(listed.items));
        const items = listed.items as Array<{
          id: string;
          name: string;
          shortDescription: string;
          category: string;
        }>;
        assert.ok(items.length > 0);
        assert.equal(new Set(items.map((item) => item.id)).size, items.length);

        for (const item of items) {
          assert.ok(item.id && item.name, item.id);
          assert.equal(typeof item.category, "string", item.id);
          const response = await client.callTool({
            name: "obter_componente",
            arguments: { nome: item.id },
          });
          assert.notEqual(response.isError, true, item.id);
          const result = payloadOf(response);
          assert.equal(result.libraryVersion, pkg.version);

          if (result.ambiguo === true) {
            const options = result.opcoes as Array<{ id: string }>;
            assert.ok(options.some((option) => option.id === item.id), item.id);
            continue;
          }
          // Uma fundação ou outro registro pode compartilhar o nome consultado.
          if (result.id !== item.id) {
            assert.ok(
              typeof result.id === "string" && items.some((other) => other.id === result.id),
              item.id,
            );
          }
          assert.ok(Array.isArray(result.examples), item.id);
          for (const example of result.examples as Array<{ html: string }>) {
            assert.equal(typeof example.html, "string", item.id);
            for (const match of example.html.matchAll(/\bclass="([^"]*)"/g)) {
              for (const name of (match[1] ?? "").split(/\s+/).filter(Boolean)) {
                assert.ok(name.startsWith("ds-"), `${item.id}: ${name}`);
              }
            }
          }
          assert.ok(Array.isArray(result.classes), item.id);
          assert.ok(result.install, item.id);

          const suggested = payloadOf(
            await client.callTool({
              name: "sugerir_componente",
              arguments: { consulta: item.id },
            }),
          );
          assert.ok(Array.isArray(suggested.items), item.id);
          for (const suggestion of suggested.items as Array<{ id: string; confianca: number }>) {
            assert.ok(items.some((other) => other.id === suggestion.id), suggestion.id);
            assert.ok(suggestion.confianca >= 0 && suggestion.confianca <= 1);
          }
        }

        const themes = payloadOf(await client.callTool({ name: "listar_temas", arguments: {} }));
        assert.ok(themes.fallback);
        for (const brand of themes.brands as Array<{ id: string; name: string }>) {
          assert.ok(brand.id && brand.name);
        }

        const foundation = await client.callTool({ name: "obter_fundacao", arguments: {} });
        const foundationPayload = payloadOf(foundation);
        if (foundation.isError) {
          assert.match(String(foundationPayload.erro ?? ""), /catalog\/foundations/);
        } else {
          assert.ok(Array.isArray(foundationPayload.assuntos));
        }

        const empty = await client.callTool({
          name: "sugerir_componente",
          arguments: { consulta: "   " },
        });
        assert.equal(empty.isError, true);
      },
      { DS_COMPONENTS_PATH: libraryPath },
    );
  });
});
