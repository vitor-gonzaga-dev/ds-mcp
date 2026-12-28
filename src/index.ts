import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { CatalogError, loadCatalog } from "./catalog.js";
import { CATEGORIES, listarComponentes } from "./tools/listar-componentes.js";
import { listarTemas } from "./tools/listar-temas.js";
import { obterComponente } from "./tools/obter-componente.js";
import { obterFundacao } from "./tools/obter-fundacao.js";
import { sugerirComponente } from "./tools/sugerir-componente.js";

function logError(message: string) {
  console.error(message);
}

function jsonResult(payload: unknown, isError = false) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload) }],
    structuredContent: payload as Record<string, unknown>,
    ...(isError ? { isError: true } : {}),
  };
}

function createServer() {
  const catalog = loadCatalog();
  const server = new McpServer({
    name: "ds-components",
    version: catalog.libraryVersion,
  });

  server.registerTool(
    "listar_componentes",
    {
      description:
        "Liste os componentes do catálogo antes de escrever HTML. Use este catálogo para descobrir ids e categorias. Não invente componente nem classe: o HTML e as classes válidas vêm só de obter_componente.",
      inputSchema: z.object({
        categoria: z
          .string()
          .optional()
          .describe(
            `Filtro opcional. Valores aceitos: ${CATEGORIES.join(", ")}.`,
          ),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ categoria }) => {
      try {
        return jsonResult(listarComponentes(catalog, categoria));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return jsonResult(
          {
            libraryVersion: catalog.libraryVersion,
            catalogOrigin: catalog.catalogOrigin,
            erro: message,
          },
          true,
        );
      }
    },
  );

  server.registerTool(
    "obter_componente",
    {
      description:
        "Consulte esta tool antes de escrever HTML. Devolve a documentação, a instalação e o HTML limpo do componente. Em projeto React, converta esse HTML para JSX seguindo o campo frameworkNotes da resposta. Só valem as classes devolvidas aqui; não invente classes, atributos nem propriedades CSS. Se a consulta for de fundação, como tipografia ou cor, use obter_fundacao.",
      inputSchema: z.object({
        nome: z
          .string()
          .describe(
            "Nome, id, sinônimo ou parte do componente, por exemplo botao, janela ou select.",
          ),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ nome }) => {
      const result = obterComponente(catalog, nome);
      return jsonResult(result.payload, result.isError);
    },
  );

  server.registerTool(
    "listar_temas",
    {
      description:
        "Liste o tema de reserva, as quatro marcas e os tokens principais antes de aplicar cores. Use só os tokens e valores devolvidos; não invente variáveis CSS.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => jsonResult(listarTemas(catalog)),
  );

  server.registerTool(
    "obter_fundacao",
    {
      description:
        "Consulte a fundação antes de escolher cor, tipo, espaço, foco, motion ou contraste. Sem assunto, lista os assuntos. Com assunto, devolve diretrizes, tokens com valor declarado e resolvido, classes e exemplos. Os valores vêm do CSS da marca pedida. Não invente tokens.",
      inputSchema: z.object({
        assunto: z
          .string()
          .optional()
          .describe(
            "Assunto da fundação, por exemplo cores, tipografia, espaço, foco, motion ou contraste. Sem este campo, a tool lista os assuntos.",
          ),
        marca: z
          .string()
          .optional()
          .describe(
            "Marca para resolver os tokens. Sem este campo, vale o fallback. Use o id da marca, por exemplo ds, itau ou nubank.",
          ),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ assunto, marca }) => {
      const result = obterFundacao(catalog, assunto, marca);
      return jsonResult(result.payload, result.isError);
    },
  );

  server.registerTool(
    "sugerir_componente",
    {
      description:
        "Sugira até três componentes quando o nome for incerto, mal escrito ou uma frase. Depois chame obter_componente com o id escolhido, antes de escrever HTML. Só valem as classes devolvidas por obter_componente. Se a consulta for de fundação, como tipografia ou cor, use obter_fundacao.",
      inputSchema: z.object({
        consulta: z
          .string()
          .describe(
            "Nome, sinônimo, grafia aproximada ou frase que descreve o componente.",
          ),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ consulta }) => {
      const result = sugerirComponente(catalog, consulta);
      return jsonResult(result.payload, result.isError);
    },
  );

  return server;
}

async function main() {
  try {
    loadCatalog();
    serveStdio(createServer);
  } catch (error) {
    const message =
      error instanceof CatalogError
        ? error.message
        : error instanceof Error
          ? error.message
          : String(error);
    logError(message);
    process.exit(1);
  }
}

await main();
